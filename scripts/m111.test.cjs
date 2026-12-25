'use strict';

const test = require('node:test'),
  assert = require('node:assert/strict'),
  path = require('node:path');
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { Turn } = require(path.join(ext, 'jcode/turn.cjs'));

test('Native Jcode resolves custom provider credentials via local IPC bridge without VILAO_API_KEY', async t => {
  const fs = require('node:fs');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'agents-bridge-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const { serveBridge, queryBridge, descriptorName } = require(path.join(ext, 'jcode/agents-bridge.cjs'));
  const runtime = require(path.join(ext, 'jcode/runtime.cjs'));
  const { createProvider } = require(path.join(ext, 'jcode/agents-provider.cjs'));
  const secretKey = 'sk-bridge-secret-value-12345';
  const savedEnv = process.env.VILAO_API_KEY;
  delete process.env.VILAO_API_KEY;
  t.after(() => {
    if (savedEnv === undefined) delete process.env.VILAO_API_KEY;
    else process.env.VILAO_API_KEY = savedEnv;
  });
  const profiles = {
    all: () => [{ id: 'custom-1', name: 'Private Gateway', base: 'https://gateway.example.test/v1', models: ['my-coder-1'] }],
    credential: async (p) => (p.id === 'custom-1' ? secretKey : undefined),
  };
  const bridge = serveBridge({ storageDir: root, profiles });
  t.after(() => bridge.dispose());
  await bridge.ready;

  // Never persist credentials in descriptor metadata.
  const rawDescriptor = fs.readFileSync(path.join(root, descriptorName), 'utf8');
  assert.ok(!rawDescriptor.includes(secretKey));

  // Reject tampered tokens.
  const info = JSON.parse(rawDescriptor);
  const badPath = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'agents-bridge-bad-'));
  t.after(() => fs.rmSync(badPath, { recursive: true, force: true }));
  fs.writeFileSync(path.join(badPath, descriptorName), JSON.stringify({ ...info, token: '0'.repeat(48) }));
  assert.equal(await queryBridge(badPath, 'resolve', { modelId: 'custom-1::my-coder-1' }), null);

  let observedModels;
  let usedRoute;
  t.mock.method(runtime, 'stateDirectory', () => root);
  t.mock.method(runtime, 'open', async (opts) => {
    usedRoute = { base: opts.profile.base, model: opts.model, key: opts.key };
    return {
      id: 'session_bridge',
      async send(_prompt, _images, emit) {
        emit({ type: 'text_replace', text: 'via-bridge' });
        return new Turn().summary([]);
      },
      async close() {},
    };
  });
  const events = [];
  const provider = createProvider({
    Emitter: class { fire(e) { events.push(e); } dispose() {} },
    observableValue: (_, value) => ({ value, set(next) { observedModels = next; this.value = next; } }),
    resolveAgentChatContext: context => ({ owner: { get: () => context } }),
    userDataPath: root,
  });
  t.after(() => provider.dispose());
  await provider.chats.createChat('c1', 's1', {});
  assert.ok(observedModels.some(m => m.id === 'custom-1::my-coder-1'));
  await provider.chats.changeModel('c1', { id: 'custom-1::my-coder-1' }, 's1');
  await provider.chats.sendMessage('c1', 'hi', [], [], 't1', null, 'local', 's1');
  assert.deepEqual(usedRoute, { base: 'https://gateway.example.test/v1', model: 'my-coder-1', key: secretKey });
  assert.equal(events[0].action.part.content, 'via-bridge');
  bridge.dispose();
  assert.ok(!fs.existsSync(path.join(root, descriptorName)));
});

test('Native Jcode accepts plain text only and emits one completed turn in the owning chat', async t => {
  const fs = require('node:fs');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'agents-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const runtime = require(path.join(ext, 'jcode/runtime.cjs'));
  const { createProvider } = require(path.join(ext, 'jcode/agents-provider.cjs'));
  const events = [];
  const provider = createProvider({
    Emitter: class { fire(e) { events.push(e); } dispose() {} },
    observableValue: (_, value) => value,
    resolveAgentChatContext: context => ({ owner: { get: () => context } }),
    userDataPath: root,
  });
  const chats = provider.chats;
  await chats.createChat('chat', 'session', {});
  await assert.rejects(chats.createChat('other', 'session', {}));
  await assert.rejects(chats.createChat('remote', 'remote', { workingDirectories: [{ scheme: 'https' }] }));
  const send = attachments => chats.sendMessage('chat', 'hello', [], attachments, 'turn', null, 'local', 'session');
  const saved = process.env.VILAO_API_KEY;
  t.after(() => {
    if (saved === undefined) delete process.env.VILAO_API_KEY;
    else process.env.VILAO_API_KEY = saved;
  });
  delete process.env.VILAO_API_KEY;
  await assert.rejects(send([]), /Configure VILAO/);
  process.env.VILAO_API_KEY = 'offline-only';
  t.mock.method(runtime, 'stateDirectory', () => root);
  const open = t.mock.method(runtime, 'open', async ({ tools }) => {
    assert.deepEqual(tools, []);
    return {
      async send(prompt, images, emit) {
        assert.equal(prompt, 'hello');
        assert.deepEqual(images, []);
        emit({ type: 'reasoning_delta', text: 'omit' });
        emit({ type: 'text_delta', text: 'test' });
        emit({ type: 'text_replace', text: 'done' });
        return new Turn().summary([]);
      },
      async close() {},
    };
  });
  await assert.rejects(send([{}]));
  assert.equal(open.mock.callCount(), 0);
  await send([]);
  assert.deepEqual(events.map(e => e.action.type), ['chat/responsePart', 'chat/turnComplete']);
  assert.equal(events[0].action.part.content, 'done');
  assert.ok(events.every(e => e.resource === 'chat' && e.action.turnId === 'turn'));
  assert.equal((await chats.getMessages('chat', 'session')).length, 1);
  await chats.disposeChat('chat', 'session');
  assert.deepEqual(await chats.getMessages('chat', 'session'), []);
  provider.dispose();
});

test('Jcode project binding expires on trust loss, folder switch and replacement', t => {
  const fs = require('node:fs');
  const { captureProject } = require(path.join(ext, 'jcode', 'project.cjs'));
  const { hash } = require(path.join(ext, 'brain', 'scope.cjs'));
  const temporary = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'crystal-jcode-binding-'));
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  const first = path.join(temporary, 'first');
  const other = path.join(temporary, 'other');
  fs.mkdirSync(first);
  fs.mkdirSync(other);
  let folder = first;
  const binding = captureProject(() => folder);
  const stat = fs.statSync(first, { bigint: true });
  assert.equal(binding.storageKey, hash(JSON.stringify([binding.root, String(stat.dev), String(stat.ino)])));
  assert.equal(binding.isCurrent(), true);
  folder = other;
  assert.equal(binding.isCurrent(), false);
  folder = undefined;
  assert.equal(binding.isCurrent(), false);
  folder = first;
  fs.renameSync(first, path.join(temporary, 'old'));
  fs.mkdirSync(first);
  assert.equal(binding.isCurrent(), false);
});

const bad = { error: 'Exit 1\nfailed' },
  good = 'Exit 0\nOK';
const run = (t, command, result) => t.finish(t.begin('powershell', { command }), result);
test('M11.1 only a later verified success for the exact failed command resolves it', () => {
  const t = new Turn();
  run(t, 'test A', bad);
  run(t, 'test B', good);
  assert.equal(t.summary([bad]), 'Completed with tool errors');
  run(t, 'test A', good);
  assert.equal(t.summary([bad]), 'Complete · retry passed');
  run(t, 'test A', bad);
  assert.equal(t.summary([bad, bad]), 'Completed with tool errors');
  assert.equal(new Turn().summary([]), 'Complete');
});
test('M11.1 unresolved, overlapping, uncorrelated and denied operations remain visible', () => {
  const t = new Turn(),
    overlap = t.begin('powershell', { command: 'test A' });
  run(t, 'test A', bad);
  t.finish(overlap, good);
  assert.equal(t.summary([bad]), 'Completed with tool errors');
  run(t, 'test A', good);
  assert.equal(t.summary([bad, bad]), 'Completed with tool errors');
  run(t, 'test A', { error: 'Denied' });
  run(t, 'test A', good);
  assert.equal(t.summary([bad, bad]), 'Completed with tool errors');
});
test('M11.1 attach requires both identity fields and never runs a turn on an incomplete channel', async () => {
  const { attach } = require(path.join(ext, 'jcode/runtime.cjs'));
  const client = (working_dir, session_id = 'saved') => ({
    attachSession: async () => ({ session_id, working_dir }),
  });
  await attach(client('work'), 'saved', 'work');
  await assert.rejects(attach(client(undefined), 'saved', 'work'), /attachment interrupted/);
  await assert.rejects(attach(client('elsewhere'), 'saved', 'work'), /identity mismatch/);
  await assert.rejects(attach(client('work', 'other'), 'saved', 'work'), /identity mismatch/);
  for (const [message, pattern] of [['permission denied', /permission denied/], ['closed', /interrupted/]]) {
    const failed = { attachSession: async () => { throw Error(message); } };
    await assert.rejects(attach(failed, 'saved', 'work'), pattern);
  }
});
