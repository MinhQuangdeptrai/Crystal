'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  cp = require('node:child_process');
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { History } = require(path.join(ext, 'snapshot-store.cjs'));
const { restore } = require(path.join(ext, 'snapshot-restore.cjs'));
const { hostTools } = require(path.join(ext, 'jcode/tools.cjs'));
function fixture(t) {
  const storage = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'crystal-m11-')));
  const root = path.join(storage, 'source');
  fs.mkdirSync(root);
  const file = (n) => path.join(root, n);
  cp.execFileSync('git', ['init', '--quiet', '--template='], { cwd: root });
  fs.writeFileSync(file('.gitignore'), 'ignored.py\nhidden/\n');
  const h = new History({ root, storage, exclude: ['excluded'] });
  t.after(() => {
    h.close();
    fs.rmSync(storage, { recursive: true, force: true, maxRetries: 6 });
  });
  const changes = [];
  const checkpoint = async () => h.scan();
  checkpoint.commit = async (rows, live) => {
    const { key } = h.scan();
    assert(live());
    const batch = h.apply({ key, rows, dirty: [] });
    h.scan();
    return batch;
  };
  const state = { allow: true, dirty: false, valid: true };
  const tools = hostTools({
    root,
    storage,
    valid: () => state.valid,
    dirty: () => state.dirty,
    exclude: () => h.exclude,
    approve: async (action) => {
      state.last = action;
      state.race?.();
      return state.allow;
    },
    checkpoint,
    key: 'test-credential',
    changed: (r) => changes.push(r),
  });
  const call = (n, args, signal = new AbortController().signal) =>
    tools.find((x) => x.name === n).execute(args, { signal });
  const ok = async (...args) => {
    const result = await call(...args);
    assert.equal(result.error, undefined, args[0] + ' ' + result.error);
    return result;
  };
  const undo = () => {
    const { batch } = changes.at(-1);
    restore(root, h.get({ key: h.id.key, batch }), () => false, h.exclude);
    while (changes.at(-1)?.batch === batch) changes.pop();
    h.scan();
  };
  return { file, storage, changes, call, ok, state, undo };
}
test('M11 guarded project lifecycle, search, large exact edits and M9 rollback of every mutation', async (t) => {
  const { file, ok, undo, changes, call } = fixture(t);
  await ok('create_directory', { path: 'app' });
  const p = { path: 'app/core.py' };
  await ok('create_file', { ...p, text: 'initial' });
  await ok('write_file', { ...p, text: 'x'.repeat(17000) + '\nold\nline' });
  assert.deepEqual(JSON.parse(await ok('workspace_files', { query: 'CORE' })).files, [p.path]);
  assert.equal(JSON.parse(await ok('search_files', { query: 'old' })).matches[0].line, 2);
  await ok('move_file', { ...p, destination: 'stock.py' });
  assert.equal(changes.at(-1).batch, changes.at(-2).batch);
  await ok('delete_file', { path: 'stock.py' });
  assert(!fs.existsSync(file('stock.py')));
  undo();
  assert(fs.existsSync(file('stock.py')));
  undo();
  assert(!fs.existsSync(file('stock.py')));
  undo();
  assert.equal(fs.readFileSync(file(p.path), 'utf8'), 'initial');
  undo();
  undo();
  assert(!fs.existsSync(file('app')));
  const original = 'y'.repeat(1000000) + '\nold\nline';
  fs.writeFileSync(file('large.txt'), original);
  assert.equal(
    JSON.parse(await ok('read_file', { path: 'large.txt', offset: 1000001, length: 3 })).text,
    'old',
  );
  assert((await call('edit_file', { path: 'large.txt', edits: [{ oldText: 'y', newText: 'z' }] })).error);
  await ok('edit_file', { path: 'large.txt', edits: [{ oldText: 'old\nline', newText: 'new\nlines' }] });
  assert(fs.readFileSync(file('large.txt'), 'utf8').endsWith('new\nlines'));
  undo();
  assert.equal(fs.readFileSync(file('large.txt'), 'utf8'), original);
});
test('M11 D rejects traversal, junctions, protected contents, ignored paths, dirty editors, denied deletion and stale writes', async (t) => {
  const { file, storage, call, state, changes } = fixture(t);
  fs.symlinkSync(storage, file('link'), 'junction');
  for (const name of [
    '../outside.py',
    'link/out.py',
    'hidden/x.py',
    'ignored.py',
    'secret.py',
    'excluded/a.py',
    '.git/config.py',
    'nul.py',
    'x.py:stream',
  ])
    assert((await call('create_file', { path: name, text: 'test' })).error, name);
  fs.writeFileSync(file('main.py'), 'api_key = "fixture_only"');
  assert((await call('read_file', { path: 'main.py' })).error);
  fs.writeFileSync(file('main.py'), 'first');
  state.dirty = true;
  const a = { path: 'main.py', text: 'second' };
  assert((await call('write_file', a)).error);
  state.dirty = false;
  state.allow = false;
  assert((await call('delete_file', { path: a.path })).error);
  assert.equal(state.last, 'Delete file');
  assert.equal(fs.readFileSync(file(a.path), 'utf8'), 'first');
  state.allow = true;
  state.race = () => fs.writeFileSync(file('main.py'), 'external');
  assert((await call('write_file', a)).error);
  assert.equal(fs.readFileSync(file(a.path), 'utf8'), 'external');
  assert.equal(changes.length, 0);
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
async function until(check) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await wait(80);
  }
  assert.fail('condition not reached');
}
test('M11 PowerShell reports errors, stops its descendant on cancellation and scrubs secrets', async (t) => {
  const { file, ok, call } = fixture(t);
  assert.match(await ok('powershell', { command: 'Write-Output 42' }), /Exit 0\s+42/);
  assert.match((await call('powershell', { command: 'Write-Output Oops; exit 7' })).error, /Exit 7\s+Oops/);
  const ctrl = new AbortController();
  const pending = call(
    'powershell',
    {
      command: "[IO.File]::WriteAllText((Join-Path $PWD 'child.pid'),[string]$PID); Start-Sleep -Seconds 20",
    },
    ctrl.signal,
  );
  await until(() => fs.existsSync(file('child.pid')) && fs.statSync(file('child.pid')).size);
  const pid = Number(fs.readFileSync(file('child.pid'), 'utf8'));
  assert(pid > 0 && alive(pid));
  ctrl.abort();
  assert.match((await pending).error, /Cancelled/);
  await until(() => !alive(pid));
  assert((await call('powershell', { command: "Write-Output ('test-'+'credential')" })).error);
});
const rt = require(path.join(ext, 'jcode/runtime.cjs'));
const runtimeDir = process.env.CRYSTAL_TEST_EXTENSION
  ? path.join(ext, 'jcode/runtime')
  : path.resolve('.crystal-local/jcode-lab/runtime');
function runtimeOptions(storage, name, base = 'https://example.invalid/v1') {
  return {
    dir: runtimeDir,
    home: path.join(storage, name),
    key: 'fixture-only',
    model: 'deepseek-v4.1-flash',
    profile: { base },
    tools: [],
    valid: () => true,
  };
}
test('M11 E concurrent SDK sessions, cross-process exclusion, crash cleanup and recovery', async (t) => {
  const { storage } = fixture(t);
  let requests = 0;
  const server = require('node:http').createServer((req, res) => {
    req.resume();
    if (req.method === 'POST') requests++;
    res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '1' });
    res.end('{"error":{"message":"Too many requests","code":429}}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const one = runtimeOptions(storage, 'session1', 'http://127.0.0.1:' + server.address().port + '/v1'),
    two = runtimeOptions(storage, 'session2');
  const owner = cp.fork(path.resolve('scripts/m11-owner.cjs'), [], {
    env: { ...rt.environment(storage, storage), CRYSTAL_EXT: ext },
    silent: true,
  });
  try {
    owner.send({ ...one, valid: undefined });
    const { id, pids, outcome } = await new Promise((resolve, reject) => {
      owner.once('message', resolve);
      owner.once('exit', () => reject(Error('early exit')));
    });
    assert.equal(pids.length, 2);
    assert.equal(requests, 1);
    assert.match(outcome, /Cooldown/);
    assert(pids.every(alive));
    await assert.rejects(rt.open({ ...one, id }), /already open/);
    const other = await rt.open(two);
    try {
      assert.notEqual(other.id, id);
      owner.kill();
      await until(() => pids.every((pid) => !alive(pid)));
      const resumed = await rt.open({ ...one, id });
      try {
        assert.equal(resumed.id, id);
        assert(resumed.history.some((r) => r.role === 'user'));
      } finally {
        await resumed.close();
      }
    } finally {
      await other.close();
    }
  } finally {
    if (owner.exitCode === null && !owner.killed) owner.kill();
  }
});
test('M11 bounded rate gate and non-reflective transport errors', () => {
  for (const [i, n] of [5, 10, 20, 40, 60, 60].entries())
    assert.equal(rt.cooldown('test', Error('429'), i * 61000), n);
  assert.equal(rt.cooldown('test', undefined, 400000), 0);
  assert.match(rt.failure(Error('429')), /rate limit/);
  assert.match(rt.failure(Error('timeout')), /timed out/);
  assert.match(rt.failure(Error('ECONNRESET')), /interrupted/);
});
test('M11 interrupted transport drops a single POST, restores persisted history without replay', async (t) => {
  const { storage } = fixture(t);
  let count = 0;
  const server = require('node:http').createServer((req, res) => {
    if (req.method === 'POST') count++;
    req.socket.destroy();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const opts = runtimeOptions(storage, 'dropped', 'http://127.0.0.1:' + server.address().port + '/v1');
  const session = await rt.open(opts);
  try {
    await assert.rejects(session.send('Transport loss probe', [], () => {}));
  } finally {
    await session.close();
  }
  assert.equal(count, 1);
  const resumed = await rt.open({ ...opts, id: session.id });
  try {
    assert(resumed.history.some((r) => r.role === 'user' && r.content.includes('Transport loss')));
    assert.equal(count, 1);
  } finally {
    await resumed.close();
  }
});
test('M11 inert Markdown, code tokens, estimate, revision controls and draft-only retry', async (t) => {
  const b = await require('../.crystal-local/m1-code-oss/node_modules/playwright').chromium.launch();
  t.after(() => b.close());
  const p = await b.newPage();
  await p.evaluate(() => {
    window.sent = [];
    window.acquireVsCodeApi = () => ({ postMessage: (m) => window.sent.push(m) });
  });
  await p.setContent(
    fs.readFileSync(path.join(ext, 'jcode/chat.html'), 'utf8').replaceAll('%nonce%', 'YWJjZGVmZ2g='),
  );
  await p.evaluate(() => {
    const fence = String.fromCharCode(96).repeat(3);
    for (const m of [
      { type: 'user', text: 'test' },
      { type: 'text_delta', text: '# Review\n**ok**\n' + fence + 'python\ndef x():' },
      { type: 'text_delta', text: '\n    return 42\n' + fence + '\n<img src=x>' },
      { type: 'token_usage', input: 1000, output: 2000, rates: [1, 2] },
      { type: 'changed', row: { file: 'app.py', kind: 'Added', batch: 'one' } },
    ])
      window.postMessage(m);
  });
  assert.equal(await p.locator('h3').innerText(), 'Review');
  assert.equal(await p.locator('pre .literal').innerText(), '42');
  assert.equal(await p.locator('img').count(), 0);
  assert.match(await p.locator('#usage').innerText(), /0\.00500/);
  await p.click('#retry');
  assert.equal(await p.inputValue('#draft'), 'test');
  await p.getByText('Diff', { exact: true }).click();
  assert.deepEqual(await p.evaluate(() => window.sent.map((r) => r.action)), ['ready', 'diff']);
});
test('M11 interrupted snapshot replacement restores only matching, missing session files and preserves journals', (t) => {
  const storage = rt.stateDirectory('m11-recovery-test', require('node:crypto').randomUUID());
  fs.mkdirSync(path.dirname(storage), { recursive: true });
  fs.mkdirSync(storage);
  const dir = path.join(storage, 'sessions');
  fs.mkdirSync(dir);
  t.after(() => {
    for (const f of [dest, backup, journal]) if (fs.existsSync(f)) fs.unlinkSync(f);
    fs.rmdirSync(dir);
    fs.rmdirSync(storage);
  });
  const id = 'session_recovery_1',
    model = 'test-model';
  const dest = path.join(dir, id + '.json'),
    backup = path.join(dir, id + '.bak'),
    journal = path.join(dir, id + '.journal.jsonl');
  const data = JSON.stringify({
    id,
    model,
    provider_key: 'openai-compatible',
    working_dir: path.join(storage, 'work'),
    messages: [],
  });
  fs.writeFileSync(backup, data);
  fs.writeFileSync(journal, '{}\n');
  assert.throws(() => rt.recoverSnapshot(storage, id, 'different'));
  assert(!fs.existsSync(dest));
  assert(!rt.recoverSnapshot(storage, '../' + id, model));
  assert(rt.recoverSnapshot(storage, id, model));
  assert.equal(fs.readFileSync(dest, 'utf8'), data);
  assert.equal(fs.readFileSync(backup, 'utf8'), data);
  assert.equal(fs.readFileSync(journal, 'utf8'), '{}\n');
  fs.writeFileSync(dest, 'newer');
  assert(!rt.recoverSnapshot(storage, id, model));
  assert.equal(fs.readFileSync(dest, 'utf8'), 'newer');
});
