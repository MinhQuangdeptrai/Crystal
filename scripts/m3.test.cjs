'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { once } = require('node:events');
const { spawn, execFileSync } = require('node:child_process');
const { createInterface } = require('node:readline');
const dir = path.join(
  process.env.CRYSTAL_TEST_EXTENSION || path.resolve(__dirname, '../extensions/crystal-foundation'),
  'brain',
);
const { Client } = require(dir + '/client.cjs');
const { configure } = require(dir + '/configure.cjs');
const { descriptor, connect, agents } = require(dir + '/integration.cjs');
const { input, contextText, prefix } = require(dir + '/agent.cjs');
const { randomUUID } = require('node:crypto');
const node = process.env.ELECTRON_RUN_AS_NODE
  ? path.join(process.env.ProgramFiles, 'nodejs/node.exe')
  : process.execPath;
function setup(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'crystal-agent-'));
  const root = path.join(home, 'fixture'),
    storage = path.join(home, 'data');
  fs.mkdirSync(root);
  fs.mkdirSync(storage);
  const file = path.join(root, 'invoice.ts');
  fs.writeFileSync(file, 'export const invoice = 0');
  execFileSync('git', ['-C', root, 'init', '-q', '--template=', '-b', 'main']);
  const options = { root, storage, trusted: true };
  const connections = [],
    events = [];
  let client,
    active = true;
  const grant = (agent, enable = true) =>
    configure({ ...options, agent, node, enable, feedback: true, fallback: true });
  const close = async () => {
    for (const c of connections.splice(0)) c.dispose();
    if (client) await client.dispose();
  };
  t.after(async () => {
    await close();
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 4 });
  });
  const run = async (embedded) => {
    client = new Client(options);
    const state = await client.call('scan');
    for (const agent of agents) {
      const c = await connect({
        ...options,
        agent,
        client,
        embedded,
        active: () => active,
        observe: (e) => events.push(e),
      });
      if (c) connections.push(c);
    }
    return state;
  };
  const write = (args) => client.call('write', args);
  const call = async (
    agent,
    prompt = 'Implement the invoice label',
    cwd = root,
    conversationId = randomUUID(),
  ) => {
    const data =
      agent === 'claude'
        ? { cwd, hook_event_name: 'UserPromptSubmit', prompt }
        : {
            cwd,
            hookEventName: 'PreInvocation',
            workspacePaths: [root],
            conversationId,
            lastUserInput: prompt,
          };
    const proc = spawn(node, [path.join(dir, 'agent.cjs'), 'hook', descriptor(storage, root, agent)], {
      cwd,
      windowsHide: true,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '' },
    });
    const exit = once(proc, 'exit');
    proc.stdin.end(JSON.stringify(data));
    let result = '';
    for await (const chunk of proc.stdout) result += chunk;
    assert.equal((await exit)[0], 0);
    return JSON.parse(result);
  };
  return {
    home,
    root,
    storage,
    grant,
    call,
    run,
    close,
    events,
    write,
    file,
    stop: () => {
      active = false;
    },
    get client() {
      return client;
    },
  };
}
test('native adapter contracts, no unrelated prompt logging, bounded verified data, restart, changed evidence', async (t) => {
  const s = setup(t);
  agents.forEach((a) => s.grant(a));
  await s.run();
  const hooks = JSON.parse(fs.readFileSync(path.join(s.root, '.agents/hooks.json')));
  assert.equal(hooks.crystal_brain.PreInvocation[0].type, 'command');
  if (process.platform === 'win32') {
    const proc = spawn('cmd.exe', ['/d', '/c', hooks.crystal_brain.PreInvocation[0].command], {
      cwd: s.root,
      windowsVerbatimArguments: true,
      windowsHide: true,
    });
    const done = once(proc, 'exit');
    proc.stdin.end(
      JSON.stringify({
        hookEventName: 'PreInvocation',
        lastUserInput: 'invoice',
        cwd: s.root,
        workspacePaths: [s.root],
      }),
    );
    let output = '';
    for await (const chunk of proc.stdout) output += chunk;
    assert.equal((await done)[0], 0);
    assert.ok(JSON.parse(output).injectSteps.length);
  }
  const marker = randomUUID();
  const create = {
    action: 'create',
    kind: 'decision',
    paths: ['invoice.ts'],
    body: 'Invoice tag ' + marker,
  };
  const state = await s.write(create);
  const id = state.notes[0].id;
  for (const a of agents) assert.ok(!JSON.stringify(await s.call(a)).includes(marker));
  const reviewed = await s.write({ action: 'verify', id });
  assert.equal(reviewed.meta.updated, state.meta.updated);
  const claude = await s.call('claude', 'Invoice label ONLY_LOCAL_PROMPT');
  assert.deepEqual(Object.keys(claude), ['hookSpecificOutput']);
  assert.deepEqual(Object.keys(claude.hookSpecificOutput).sort(), ['additionalContext', 'hookEventName']);
  assert.equal(claude.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
  assert.ok(claude.hookSpecificOutput.additionalContext.includes(marker));
  const agy = await s.call('antigravity', undefined, s.root, 'same');
  assert.ok(agy.injectSteps[0].systemMessage.systemMessage.includes(marker));
  assert.deepEqual(await s.call('antigravity', undefined, s.root, 'same'), {});
  assert.equal(new Set(s.events.map((e) => e.event.scope)).size, 1);
  assert.ok(s.events.every((e) => e.event.bytes <= 4096));
  for (const a of agents) {
    assert.deepEqual(await s.call(a, 'invoice', s.home), {});
    assert.deepEqual(await s.call(a, 'Invoice password="testsecret"'), {});
  }
  const log = fs.readFileSync(path.join(s.storage, 'brain-events.jsonl'), 'utf8');
  assert.ok(!log.includes(marker) && !log.includes('ONLY_LOCAL_PROMPT') && !log.includes(s.root));
  await s.close();
  assert.equal((await s.run()).meta.parsed, 0);
  const next = randomUUID();
  await s.write({ ...create, id, action: 'update', body: 'Invoice tag ' + next });
  const changed = await s.write({ action: 'verify', id });
  assert.equal(changed.meta.parsed, 0);
  const updated = (await s.call('claude', 'Invoice label ONLY_LOCAL_PROMPT')).hookSpecificOutput;
  const manual = await s.client.call('deliver', { query: 'Invoice label ONLY_LOCAL_PROMPT' });
  assert.equal(updated.hookEventName, 'UserPromptSubmit');
  assert.equal(updated.additionalContext, contextText(manual.result));
  assert.equal(
    JSON.parse(updated.additionalContext.slice(prefix.length)).items[0].verified,
    'Invoice tag ' + next,
  );
  assert.ok(!updated.additionalContext.includes(marker));
  assert.ok(Buffer.byteLength(updated.additionalContext) <= 4096);
  assert.ok(JSON.stringify(await s.call('antigravity', undefined, s.root, 'repeat')).includes(next));
  await s.write({ ...create, id, action: 'update', body: 'Invoice tag changed ' + next });
  await s.write({ action: 'verify', id });
  assert.ok(
    JSON.stringify(await s.call('antigravity', undefined, s.root, 'repeat')).includes('changed ' + next),
  );
  for (const a of agents) {
    const out = JSON.stringify(await s.call(a));
    assert.ok(out.includes(next) && !out.includes(marker));
  }
  fs.writeFileSync(s.file, 'export const invoice = 1');
  assert.ok(!JSON.stringify(await s.call('claude')).includes(next));
  assert.ok(s.events.at(-1).event.excluded > 0);
  const stale = await s.client.call('scan', { paths: ['invoice.ts'] });
  assert.equal(stale.stats.stale, 1);
  assert.ok(!JSON.stringify(await s.call('antigravity')).includes(next));
  assert.equal(s.events.at(-1).event.stale, 1);
  s.stop();
  assert.deepEqual(await s.call('claude'), {});
});
test('opt-in embedded MCP stdio for both agents, real library inventory and unverified fixes', async (t) => {
  const s = setup(t);
  const firmware = require(path.join(dir, '../firmware.cjs'));
  fs.writeFileSync(path.join(s.root, 'fixture.ino'), 'void setup(){}\nvoid loop(){}\n');
  for (const agent of agents)
    configure({ root: s.root, storage: s.storage, node, agent, enable: true, mcpOnly: true, embedded: true });
  await s.run(async (root, agent, name) => {
    assert.equal(root, s.root);
    if (name === 'installed_libraries') return firmware.libraries();
    if (name === 'propose_firmware_fix') return { path: 'fixture.ino' };
    throw Error('Denied');
  });
  for (const agent of agents) {
    const proc = spawn(node, [path.join(dir, 'agent.cjs'), 'mcp', descriptor(s.storage, s.root, agent)], {
      cwd: s.root,
      windowsHide: true,
    });
    const exit = once(proc, 'exit');
    const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
    let id = 0;
    async function rpc(method, params = {}) {
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, id: ++id, params }) + '\n');
      return JSON.parse((await lines.next()).value);
    }
    try {
      await rpc('initialize');
      assert.equal((await rpc('tools/list')).result.tools.length, 8);
      const call = (name, args = {}) => rpc('tools/call', { name, arguments: args });
      assert.ok((await call('upload')).error);
      assert.ok((await call('shared_serial')).result.isError);
      assert.ok(Array.isArray(JSON.parse((await call('installed_libraries')).result.content[0].text)));
      const proposal = await call('propose_firmware_fix', { proposal: 'Review loop timing for ' + agent });
      assert.equal(JSON.parse(proposal.result.content[0].text).reviewRequired, true);
      assert.ok(
        (await s.client.call('panel')).notes.some((n) => n.kind === 'firmware' && n.status !== 'verified'),
      );
    } finally {
      proc.stdin.end();
      await exit;
    }
  }
});
test('real stdio proposal is never trusted without review, unsupported mutations rejected', async (t) => {
  const s = setup(t);
  s.grant('antigravity');
  await s.run();
  const proc = spawn(
    node,
    [path.join(dir, 'agent.cjs'), 'mcp', descriptor(s.storage, s.root, 'antigravity')],
    { cwd: s.root, windowsHide: true },
  );
  const exit = once(proc, 'exit');
  const stream = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
  let id = 0;
  const request = async (method, params = {}) => {
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n');
    return JSON.parse((await stream.next()).value);
  };
  try {
    await request('initialize');
    assert.equal((await request('tools/list')).result.tools.length, 2);
    const call = (name, args) => request('tools/call', { name, arguments: args });
    assert.ok((await call('verify', {})).error);
    const args = { kind: 'test', body: 'Invoice tests passed for ZETA', paths: ['invoice.ts'] };
    assert.ok((await call('propose_knowledge', { ...args, action: 'verify' })).error);
    assert.equal(
      JSON.parse((await call('propose_knowledge', args)).result.content[0].text).status,
      'proposal',
    );
    const read = async () => JSON.stringify(await call('build_task_context', { query: 'invoice' }));
    assert.ok(!(await read()).includes('ZETA'));
    const pending = (await s.client.call('panel')).notes[0];
    assert.equal(pending.origin, 'agent');
    await s.write({ action: 'verify', id: pending.id });
    assert.ok((await read()).includes('ZETA'));
    s.grant('antigravity', false);
    assert.ok((await call('build_task_context', { query: 'invoice' })).result.isError);
  } finally {
    proc.stdin.end();
    await s.close();
    await exit;
  }
});
test('MCP only registers one read-only tool without hook or rule changes', async (t) => {
  const s = setup(t);
  const settings = path.join(s.root, '.claude/settings.local.json');
  const existing = path.join(s.root, '.mcp.json');
  fs.mkdirSync(path.dirname(settings));
  fs.writeFileSync(settings, 'unrelated content');
  const original = { mcpServers: { existing: { command: 'preserved' } } };
  fs.writeFileSync(existing, JSON.stringify(original));
  const options = { root: s.root, storage: s.storage, agent: 'claude', node, mcpOnly: true };
  configure({ ...options, enable: true });
  await s.run();
  const d = descriptor(s.storage, s.root, 'claude');
  assert.equal(JSON.parse(fs.readFileSync(d + '.live')).hook, undefined);
  assert.ok(!fs.existsSync(path.join(s.root, '.claude/rules')));
  const proc = spawn(node, [path.join(dir, 'agent.cjs'), 'mcp', d], { cwd: s.root, windowsHide: true });
  const exit = once(proc, 'exit');
  const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
  try {
    for (const [id, method] of [
      [1, 'initialize'],
      [2, 'tools/list'],
    ]) {
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params: {} }) + '\n');
      const response = JSON.parse((await lines.next()).value);
      if (id === 2)
        assert.deepEqual(
          response.result.tools.map((t) => t.name),
          ['build_task_context'],
        );
    }
  } finally {
    proc.stdin.end();
    await s.close();
    await exit;
  }
  configure({ ...options, enable: false });
  assert.equal(fs.readFileSync(settings, 'utf8'), 'unrelated content');
  assert.deepEqual(JSON.parse(fs.readFileSync(existing)), original);
});
test('explicit configuration, native names, vendor merge and path boundaries', async (t) => {
  const s = setup(t);
  const old = { mcpServers: { original: { command: 'unchanged' } } };
  const p = path.join(s.root, '.mcp.json');
  fs.writeFileSync(p, JSON.stringify(old));
  assert.deepEqual(await s.call('claude'), {});
  s.grant('claude');
  assert.throws(() => s.grant('claude'));
  const settings = JSON.parse(fs.readFileSync(path.join(s.root, '.claude/settings.local.json')));
  assert.ok(settings.hooks.UserPromptSubmit[0].hooks[0].command.includes('agent.cjs'));
  s.grant('claude', false);
  assert.deepEqual(JSON.parse(fs.readFileSync(p)), old);
  assert.ok(!fs.existsSync(descriptor(s.storage, s.root, 'claude')));
  fs.symlinkSync(s.storage, path.join(s.root, '.agents'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => s.grant('antigravity'));
  assert.equal(
    input(
      'antigravity',
      { hookEventName: 'PreInvocation', lastUserInput: 'x', workspacePaths: [s.home], cwd: s.root },
      s.root,
    ),
    undefined,
  );
});
test('preserve preexisting GEMINI rules and fail closed across branch switch', async (t) => {
  const s = setup(t);
  const existing = path.join(s.root, 'GEMINI.md');
  fs.writeFileSync(existing, 'Existing project rules');
  s.grant('antigravity');
  const managed = path.join(s.root, '.agents/rules/crystal-brain.md');
  assert.match(fs.readFileSync(managed, 'utf8'), /^---\ntrigger: always_on/);
  await s.run();
  const marker = randomUUID();
  const note = await s.write({
    action: 'create',
    kind: 'issue',
    paths: ['invoice.ts'],
    body: 'Invoice ' + marker,
  });
  await s.write({ action: 'verify', id: note.notes[0].id });
  assert.ok(JSON.stringify(await s.call('antigravity')).includes(marker));
  execFileSync('git', ['-C', s.root, 'symbolic-ref', 'HEAD', 'refs/heads/other']);
  assert.deepEqual(await s.call('antigravity'), {});
  await s.client.call('scan');
  assert.ok(!JSON.stringify(await s.call('antigravity')).includes(marker));
  s.grant('antigravity', false);
  assert.ok(!fs.existsSync(managed));
  assert.equal(fs.readFileSync(existing, 'utf8'), 'Existing project rules');
});

test('modular rule collisions and user edits survive grant and revocation', (t) => {
  const s = setup(t);
  const existing = path.join(s.root, 'GEMINI.md');
  const managed = path.join(s.root, '.agents/rules/crystal-brain.md');
  const bytes = Buffer.from('\uFEFF# Local rules\r\nKeep existing instructions.\r\n');
  fs.writeFileSync(existing, bytes);
  fs.mkdirSync(path.dirname(managed), { recursive: true });
  fs.writeFileSync(managed, 'user rule');
  assert.throws(() => s.grant('antigravity'), /Existing Crystal rule/);
  assert.equal(fs.readFileSync(managed, 'utf8'), 'user rule');
  assert.ok(!fs.existsSync(path.join(s.root, '.agents/hooks.json')));
  fs.unlinkSync(managed);
  s.grant('antigravity');
  fs.appendFileSync(managed, 'User amendment');
  s.grant('antigravity', false);
  assert.ok(fs.readFileSync(managed, 'utf8').endsWith('User amendment'));
  assert.deepEqual(fs.readFileSync(existing), bytes);
});

test('manual preview needs no grants and rechecks evidence before copying', async (t) => {
  const s = setup(t);
  await s.run();
  const state = await s.write({
    action: 'create',
    kind: 'decision',
    paths: ['invoice.ts'],
    body: 'Invoice uses ALPHA',
  });
  await s.write({ action: 'verify', id: state.notes[0].id });
  const preview = async () => contextText((await s.client.call('deliver', { query: 'invoice' })).result);
  const before = await preview();
  assert.ok(before.includes('ALPHA'));
  assert.equal(await preview(), before);
  fs.writeFileSync(s.file, 'export const invoice = 1');
  assert.equal(await preview(), undefined);
  assert.equal(contextText({ items: [{ verified: '字'.repeat(1600) }] }), undefined);
  assert.deepEqual(s.events, []);
});

test('Inspector historical counts agree with the archived blinded receipts', () => {
  const report = require('../evidence/m3/reliability.json');
  const summary = require(dir + '/m3-results.json');
  for (const agent of agents) {
    const trial = summary[agent];
    const rows = report.records.filter((r) => r.agent === agent && ['first', 'rotation'].includes(r.stage));
    assert.equal(rows.length, trial.trials);
    assert.equal(new Set(rows.map((r) => r.launcherPid)).size, 2);
    for (const row of rows) {
      assert.equal(row.fresh, true);
      assert.equal(row.declarations, 1);
      assert.ok(row.events.some((e) => e.mode === trial.mode && e.status === 'retrieved' && e.count > 0));
      if (trial.mode === 'hook') {
        assert.equal(row.stdout.exit, 0);
        assert.ok(row.stdout.flushed && row.stdout.eventValid && row.stdout.currentValue);
        assert.ok(row.stdout.offsetMs < row.elapsedMs);
      }
      assert.equal(row.verifiedUse, row.answer === 'exact' && row.answerHasCurrentValue);
    }
    assert.equal(rows.filter((r) => r.verifiedUse).length, trial.exact);
  }
});
