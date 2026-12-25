'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const { createInterface } = require('node:readline');
const dir = path.join(process.env.CRYSTAL_TEST_EXTENSION || path.resolve(__dirname,'../extensions/crystal-foundation'), 'brain');
const { Brain } = require(dir + '/store.cjs');
const { query, notes } = require(dir + '/query.cjs');
const { serve } = require(dir + '/mcp.cjs');
const { Client } = require(dir + '/client.cjs');
function fixture(t, repo = true) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'crystal-test-'));
  const root = path.join(home, 'project'),
    storage = path.join(home, 'store');
  fs.mkdirSync(root);
  const write = (p, text) => {
    const full = path.join(root, p);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, text);
  };
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-C',
        root,
        '-c',
        'user.name=Fixture',
        '-c',
        'user.email=test@example.invalid',
        '-c',
        'commit.gpgsign=false',
        '-c',
        'core.autocrlf=false',
        ...args,
      ],
      { windowsHide: true, encoding: 'utf8' },
    );
  const options = { root, storage, trusted: true };
  const brains = [];
  const open = (opts = {}) => {
    const b = new Brain({ ...options, ...opts });
    brains.push(b);
    return b;
  };
  t.after(() => {
    for (const b of brains) b.close();
    // Embedded Node on Windows cannot unlink read-only loose Git objects.
    const objects = path.join(root, '.git', 'objects');
    if (process.platform === 'win32' && fs.existsSync(objects)) {
      for (const e of fs.readdirSync(objects, { recursive: true, withFileTypes: true })) {
        if (e.isFile()) fs.chmodSync(path.join(e.parentPath, e.name), 0o600);
      }
    }
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 4 });
  });
  if (repo) git('init', '--quiet', '--template=', '-b', 'main');
  write('src/billing.ts', 'export function chargeInvoice(){return 3}');
  write('src/main.ts', 'import {chargeInvoice} from "./billing";\nchargeInvoice()');
  write('docs/rules.md', '# Handling refunds');
  write('tests/pay.py', 'def check_refund():\n    pass');
  write('game.gd', 'class_name Trial\nfunc ledger():\n    pass');
  write('package.json', '{"main":"src/main.ts"}');
  return { root, storage, home, write, git, open, options };
}
test('cold, warm, offline reconciliation, bounded single edit and rename', (t) => {
  const { root, write, open } = fixture(t);
  for (let i = 0; i < 110; i++) write('src/item' + i + '.ts', 'export const page' + i + '=' + i);
  const b = open();
  assert.equal(b.scan().parsed, 116);
  b.close();
  const next = open();
  assert.equal(next.scan().read, 0);
  write('src/item42.ts', 'export const otherName=42');
  const edit = next.scan({ paths: ['src/item42.ts'] });
  assert.deepEqual([edit.inspected, edit.read, edit.parsed], [1, 1, 1]);
  assert.equal(query(next, 'find_symbol', { query: 'page42' }).items.length, 0);
  next.close();
  fs.renameSync(path.join(root, 'src/billing.ts'), path.join(root, 'src/invoice.ts'));
  fs.unlinkSync(path.join(root, 'game.gd'));
  write('src/offline.ts', 'export class NewOffline{}');
  const after = open();
  const change = after.scan();
  assert.equal(change.parsed, 2);
  assert.equal(change.removed, 2);
  assert.equal(query(after, 'find_symbol', { query: 'chargeInvoice' }).items[0].path, 'src/invoice.ts');
  assert.equal(query(after, 'get_related_files', { path: 'src/invoice.ts' }).items.length, 0);
  assert.equal(after.scan({ force: true }).parsed, 116);
  after.clear();
  assert.throws(() => query(after, 'get_project_overview'));
  assert.equal(after.scan().parsed, 116);
});
test('symbol provenance, resolved imports, overview and size bounds', (t) => {
  const { open } = fixture(t);
  const b = open();
  b.scan();
  assert.equal(query(b, 'find_symbol', { query: 'ledger' }).items[0].line, 2);
  assert.equal(query(b, 'find_symbol', { query: 'check_refund' }).items[0].path, 'tests/pay.py');
  assert.equal(query(b, 'get_related_files', { path: 'src/billing.ts' }).items[0].path, 'src/main.ts');
  assert.ok(query(b, 'get_project_overview').items.some((i) => i.target === 'src/main.ts'));
  assert.ok(
    query(b, 'get_module_context', { module: 'src' }).items.some((i) => i.path === 'src/billing.ts'),
  );
  assert.equal(query(b, 'search_project', { query: 'chargeInvoice' }).items[0].path, 'src/billing.ts');
  for (const budget of [512, 768, 1024, 4000]) {
    const out = query(b, 'build_task_context', { query: 'chargeInvoice', budget });
    assert.ok(out.untrusted && out.items.length && Buffer.byteLength(JSON.stringify(out)) <= budget);
  }
  assert.throws(() => query(b, 'search_project', { query: 'x', budget: 100000 }));
});
test('notes persist, require review, expire and retain provenance', (t) => {
  const { write, open } = fixture(t);
  const b = open();
  b.scan();
  const create = {
    action: 'create',
    kind: 'decision',
    body: 'Prefer cents for invoice rounding',
    origin: 'agent',
    paths: ['src/billing.ts'],
  };
  const id = b.write(create);
  assert.equal(query(b, 'get_technical_decisions').items.length, 0);
  b.write({ action: 'verify', id });
  b.close();
  const c = open();
  c.scan();
  assert.equal(query(c, 'get_technical_decisions').items[0].sources[0].hash.length, 64);
  assert.ok(query(c, 'build_task_context', { query: 'rounding' }).items.some((i) => i.id === id));
  c.write({ ...create, id, action: 'update', body: 'Review rounding policy' });
  assert.equal(notes(c.db)[0].status, 'proposal');
  c.write({ action: 'verify', id });
  write('src/billing.ts', 'export const updated=3');
  assert.throws(() => c.write({ action: 'verify', id }));
  assert.equal(c.scan().invalidated, 1);
  assert.equal(notes(c.db)[0].status, 'stale');
  assert.throws(() => c.write({ action: 'verify', id }));
  c.write({ action: 'delete', id });
  assert.equal(notes(c.db).length, 0);
  for (const kind of ['task', 'issue', 'resolution', 'test', 'completed', 'convention', 'architecture']) {
    const key = c.write({ ...create, kind });
    c.write({ action: 'verify', id: key });
  }
  assert.equal(query(c, 'get_task_history').items.length, 5);
});
test('Git branches, detached HEAD, worktrees, independent roots', (t) => {
  const { git, open, home } = fixture(t);
  git('add', '.');
  git('commit', '-qm', 'fixture');
  const b = open();
  b.scan();
  const first = b.id.key;
  const id = b.write({ action: 'create', kind: 'task', body: 'Main only', paths: ['src/main.ts'] });
  b.write({ action: 'verify', id });
  git('switch', '-qc', 'other');
  assert.throws(() => query(b, 'get_task_history'));
  b.scan();
  assert.equal(notes(b.db).length, 0);
  assert.notEqual(b.id.key, first);
  const other = path.join(home, 'sibling');
  git('worktree', 'add', '--quiet', '--detach', other);
  const sibling = open({ root: other });
  sibling.scan();
  assert.equal(notes(sibling.db).length, 0);
  git('switch', '--quiet', '--detach');
  b.scan();
  assert.notEqual(b.id.key, sibling.id.key);
  assert.equal(notes(b.db).length, 0);
  git('switch', '-q', 'main');
  assert.equal(b.scan().read, 0);
  assert.equal(notes(b.db).length, 1);
});
test('ignore, sensitive values, configured patterns, traversal and links', (t) => {
  const { write, open, git, root, home, storage } = fixture(t);
  assert.throws(() => open({ trusted: false }));
  const canary = 'CANARY_7oQ5hg26';
  write('ignored.ts', canary);
  git('add', 'ignored.ts');
  write('.gitignore', 'ignored.ts\njunk/\n');
  write('junk/one.ts', canary);
  write('credentials.json', canary);
  write('.env.test', canary);
  write('lib/sealed.ts', canary);
  write('keys.txt', '-----BEGIN PRIVATE KEY-----\n' + canary);
  write('info.ts', 'const apiKey = "' + canary + '"');
  const outside = path.join(home, 'outside');
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'leak.ts'), canary);
  fs.symlinkSync(outside, path.join(root, 'link'), process.platform === 'win32' ? 'junction' : 'dir');
  fs.linkSync(path.join(outside, 'leak.ts'), path.join(root, 'hard.ts'));
  const b = open({ exclude: ['lib/**'] });
  b.scan();
  assert.equal(query(b, 'get_knowledge_status').items[0].files, 6);
  assert.throws(() => query(b, 'get_related_files', { path: '../outside/leak.ts' }));
  assert.throws(() => b.write({ action: 'create', kind: 'task', body: 'oops', paths: ['link/leak.ts'] }));
  assert.equal(query(b, 'search_project', { query: canary }).items.length, 0);
  b.close();
  for (const name of fs.readdirSync(storage))
    assert.ok(!fs.readFileSync(path.join(storage, name)).includes(canary));
});
test('plain folder ignore rules and branch-independent workspace identity', (t) => {
  const { open, write } = fixture(t, false);
  write('.gitignore', 'sub/\n');
  write('sub/item.ts', 'const ignored=true');
  const b = open();
  assert.equal(b.scan().parsed, 6);
  assert.equal(b.scan().read, 0);
});
test('concurrent workers with separate SQLite connections and forced interruption', async (t) => {
  const { options, open } = fixture(t);
  const a = new Client(options),
    b = new Client(options);
  try {
    const scans = await Promise.all([a.call('scan'), b.call('scan')]);
    assert.equal(
      scans.reduce((total, p) => total + p.meta.parsed, 0),
      6,
    );
    await Promise.all(
      [a, b].map((c, i) =>
        c.call('write', { action: 'create', kind: 'test', paths: ['src/main.ts'], body: 'Run ' + i }),
      ),
    );
  } finally {
    await Promise.all([a.dispose(), b.dispose()]);
  }
  const c = open();
  c.scan();
  const file = c.file;
  c.close();
  // Interrupt an actual uncommitted write to both the index and reviewed memory tables.
  const child = spawn(
    process.execPath,
    [
      '-e',
      'const db=new(require("node:sqlite").DatabaseSync)(process.argv[1]);db.exec("BEGIN IMMEDIATE; DELETE FROM files; DELETE FROM memory");console.log("ready");setInterval(()=>{},1000)',
      file,
    ],
    { windowsHide: true },
  );
  await once(child.stdout, 'data');
  const exited = once(child, 'exit');
  child.kill('SIGKILL');
  await exited;
  const after = open();
  assert.equal(after.scan().read, 0);
  assert.equal(notes(after.db).length, 2);
  assert.equal(after.db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
});
test('two real stdio clients share read-only results through the scoped pipe', async (t) => {
  const { options } = fixture(t);
  const c = new Client(options);
  await c.call('scan');
  const key = randomBytes(24).toString('hex');
  const service = serve(key, (name, params) => c.call('query', { name, params }));
  await once(service.server, 'listening');
  const children = [];
  function client() {
    const proc = spawn(process.execPath, [path.join(dir, 'mcp.cjs'), key], { windowsHide: true });
    children.push(proc);
    const stream = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
    let id = 0;
    return async (method, params = {}) => {
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n');
      const result = JSON.parse((await stream.next()).value);
      assert.equal(result.id, id);
      return result;
    };
  }
  try {
    const tests = await Promise.all(
      [client(), client()].map(async (call) => {
        assert.ok((await call('initialize', { protocolVersion: '2025-06-18' })).result.capabilities.tools);
        const tools = (await call('tools/list')).result.tools;
        assert.equal(tools.length, 9);
        const results = [];
        for (const tool of tools) {
          const args = {};
          for (const field of tool.inputSchema.required)
            args[field] = { query: 'chargeInvoice', module: 'src', path: 'src/billing.ts' }[field];
          const reply = await call('tools/call', { name: tool.name, arguments: args });
          assert.ok(!reply.result.isError);
          const output = JSON.parse(reply.result.content[0].text);
          assert.ok(output.asOf && output.untrusted);
          results.push(output);
        }
        assert.ok((await call('tools/call', { name: 'write', arguments: {} })).error);
        assert.ok(
          (await call('tools/call', { name: 'search_project', arguments: { root: '../', query: 'x' } }))
            .error,
        );
        return results;
      }),
    );
    assert.deepEqual(tests[0], tests[1]);
  } finally {
    const exits = children.map((p) => once(p, 'exit'));
    service.dispose();
    await c.dispose();
    await Promise.all(exits);
  }
});

test('sensitive replacement removes previously resolved links and content', (t) => {
  const { write, open, root } = fixture(t);
  const b = open();
  b.scan();
  write('src/billing.ts', 'const password = "placeholderCanary"');
  b.scan({ paths: ['src/billing.ts'] });
  assert.equal(query(b, 'get_related_files', { path: 'src/main.ts' }).items.length, 1); // package.json only
  assert.equal(query(b, 'find_symbol', { query: 'chargeInvoice' }).items.length, 0);
  const id = b.write({ action: 'create', kind: 'test', body: 'Entry test', paths: ['src/main.ts'] });
  b.write({ action: 'verify', id });
  const second = open({ exclude: ['src/**'] });
  second.scan();
  assert.throws(() => query(b, 'get_task_history'));
  assert.equal(notes(second.db).length, 0);
  assert.equal(query(second, 'get_related_files', { path: 'package.json' }).items.length, 0);
  assert.ok(fs.existsSync(path.join(root, 'src/main.ts')));
});
test('bounded work, byte budgets, resource counters and a busy reader', (t) => {
  const { open, write } = fixture(t);
  write('overlimit.ts', 'x'.repeat(524289));
  const b = open();
  const counters = b.scan();
  assert.equal(counters.parsed, 6);
  assert.ok(counters.skipped >= 1);
  const q = 'project invoice public';
  const start = process.resourceUsage().maxRSS;
  for (let i = 0; i < 60; i++)
    assert.ok(
      Buffer.byteLength(JSON.stringify(query(b, 'build_task_context', { query: q, budget: 1024 }))) <= 1024,
    );
  const growth = process.resourceUsage().maxRSS - start;
  assert.ok(growth < 131072);
  assert.ok(fs.statSync(b.file).size < 524288);
  assert.equal(b.scan().read, 0);
});
