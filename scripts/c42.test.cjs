'use strict';
// Derived from independent41 boundary, history, context and paired Git probes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process');
const sleep = require('node:timers/promises').setTimeout;
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { serveBridge } = require(path.join(ext, 'jcode/agents-bridge.cjs'));
const { foundationStorageDir, createWorkspaceManager } = require(path.join(ext, 'jcode/agents-workspace.cjs'));
const { createProvider } = require(path.join(ext, 'jcode/agents-provider.cjs'));
const runtime = require(path.join(ext, 'jcode/runtime.cjs'));
const { History } = require(path.join(ext, 'snapshot-store.cjs'));
const uri = (fsPath) => ({
  fsPath,
  scheme: 'file',
  toString: () => require('node:url').pathToFileURL(fsPath).href,
});
const info = () => ({ active: true, trusted: true, dirtyFiles: [], exclude: [] });
const model = 'deepseek-v4.1-flash';
const profiles = {
  all: () => [{ id: 'vilao-env', base: 'https://offline.invalid/v1', models: [model] }],
  credential: async () => 'fixture-key-only',
};
class E {
  event = (fn) => (this.fn = fn);
  fire(e) {
    this.fn?.(e);
  }
  dispose() {}
}
const options = (userDataPath) => ({
  userDataPath,
  Emitter: E,
  isFolderTrusted: () => true,
  observableValue: (_, v) => ({ get: () => v, set: (x) => (v = x) }),
  resolveAgentChatContext: (c) => ({ owner: { get: () => c } }),
});
function fixture(t, opts = {}) {
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cr42-'));
  const user = path.join(root, 'profile'),
    storageDir = foundationStorageDir(user);
  const p = createProvider({ ...options(user), ...opts });
  const events = [],
    bridges = [];
  p.onDidChatProgress((e) => events.push(e));
  t.after(async () => {
    await p.shutdown();
    p.dispose();
    bridges.forEach((b) => b.dispose());
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 4 });
  });
  async function project(id) {
    const dir = path.join(root, id);
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'note.txt'), 'only-' + id);
    for (const args of [
      ['init', '-q'],
      ['add', '.'],
      [
        '-c',
        'user.name=Fixture',
        '-c',
        'user.email=a@invalid',
        '-c',
        'commit.gpgsign=false',
        'commit',
        '-qm',
        'init',
      ],
    ])
      cp.execFileSync('git', args, { cwd: dir, windowsHide: true });
    const state = info();
    const bridge = serveBridge({
      storageDir,
      profiles,
      getWorkspaceInfo: (r) => (r === dir ? state : { active: false }),
    });
    bridges.push(bridge);
    await bridge.ready;
    await p.chats.createChat(id, 's' + id, { workingDirectories: [uri(dir)] });
    return { dir, state, bridge };
  }
  const send = (id, text = 'hello', attachments = []) =>
    p.chats.sendMessage(id, text, [], attachments, require('node:crypto').randomUUID(), null, 'local', 's' + id);
  const pending = () => events.filter((e) => e.kind === 'pending_confirmation');
  return { p, project, events, pending, send, storageDir, user, root };
}
async function until(test) {
  for (let n = 0; n < 500; n++) {
    if (test()) return;
    await sleep(10);
  }
  assert.fail('deadline elapsed');
}
function stub(t, run) {
  let opens = 0,
    closes = 0;
  t.mock.method(runtime, 'open', async (opts) => ({
    id: 'session_' + ++opens,
    async close() {
      closes++;
    },
    async send(text, imgs, emit) {
      const msg = await run(opts, text);
      emit({ type: 'text_delta', text: msg || 'done' });
      return 'Complete';
    },
  }));
  return () => ({ opens, closes });
}
test(
  'C1 H4 identical sdk-1 in overlapping sessions, 16 decision pairs plus late duplicate and opposite answers',
  { timeout: 90000 },
  async (t) => {
    const { p, project, send, events, pending } = fixture(t, { approvalTimeoutMs: 1600 });
    const results = new Map();
    stub(t, async ({ tools }, text) => {
      assert(!tools.some((x) => /firmware|serial|browser|board|sketch/.test(x.name)));
      const result = await tools
        .find((x) => x.name === 'read_file')
        .execute({ path: 'note.txt' }, { callId: 'sdk-1', signal: new AbortController().signal });
      results.set(text, result);
    });
    await project('A');
    await project('B');
    const ids = new Set();
    const outcomes = ['granted', 'denied', 'cancelled', 'expired'];
    for (const a of outcomes)
      for (const b of outcomes) {
        events.length = 0;
        results.clear();
        const sends = [send('A', 'A'), send('B', 'B')];
        await until(() => pending().length === 2);
        const requests = pending().map((e) => [e.chat, e.state.toolCallId]);
        for (const [id, key] of requests) {
          assert(!ids.has(key));
          assert.notEqual(key, 'sdk-1');
          ids.add(key);
          const decision = id === 'A' ? a : b;
          if (decision === 'cancelled') await p.chats.abort(id, 's' + id);
          else if (decision !== 'expired') p.respondToPermissionRequest(key, decision === 'granted');
          if (decision !== 'expired') p.respondToPermissionRequest(key, decision !== 'granted');
        }
        await Promise.all(sends);
        await until(() => results.size === 2);
        for (const [id, key] of requests) {
          p.respondToPermissionRequest(key, true);
          const expected = id === 'A' ? a : b;
          const result = results.get(id);
          const win = expected === 'granted';
          if (win) assert.match(result, new RegExp('only-' + id));
          else assert.ok(result.error);
          const turn = (await p.chats.getMessages(id, 's' + id)).at(-1);
          assert.equal(turn.state, win ? 'complete' : expected === 'cancelled' ? 'cancelled' : 'error');
          const tool = turn.responseParts.find((r) => r.toolCall)?.toolCall;
          assert.equal(tool.toolCallId, key);
          assert.deepEqual(tool._meta.audit, win ? ['requested', 'granted', 'executed'] : ['requested', expected]);
          assert.equal(tool.confirmed, win ? 'user-action' : undefined);
          assert.equal(
            events.filter((e) => e.action?.type === 'chat/turnComplete' && e.resource === id).length,
            Number(win),
          );
        }
      }
    assert.equal(ids.size, 32);
  },
);
test('H1 two editor windows, dirty files, effective excludes, ambiguous and stale state', async (t) => {
  const { user, project, storageDir } = fixture(t);
  const a = await project('A'),
    file = path.join(a.dir, 'note.txt');
  a.state.dirtyFiles = [file];
  a.state.exclude = ['note.txt'];
  const m = createWorkspaceManager(options(user)),
    h = m.bindSession({ directory: uri(a.dir) });
  t.after(() => m.shutdown());
  const check = async () => {
    await h.refreshInfo();
    assert(h.isTrusted());
    assert(h.dirty(file));
    assert.deepEqual(h.exclude(), ['note.txt']);
  };
  await check();
  const b = await project('B');
  await check();
  b.bridge.dispose();
  await check();
  const clone = serveBridge({ storageDir, profiles, getWorkspaceInfo: info });
  await clone.ready;
  try {
    await assert.rejects(h.refreshInfo());
    assert(!h.isTrusted());
  } finally {
    clone.dispose();
  }
  await check();
  delete a.state.exclude;
  await assert.rejects(h.refreshInfo());
  assert(!h.isTrusted());
  a.state.exclude = ['note.txt'];
  await check();
  a.bridge.dispose();
  await assert.rejects(h.refreshInfo());
  assert(!h.isTrusted());
});
test('H1 granted read revalidates changed editor state before disclosure', async (t) => {
  const { p, project, send, pending, events } = fixture(t);
  const a = await project('A');
  let result;
  stub(t, async ({ tools }) => {
    result = await tools.find((x) => x.name === 'read_file').execute({ path: 'note.txt' }, { callId: 'sdk-1' });
  });
  for (const field of ['dirtyFiles', 'exclude', 'trusted']) {
    events.length = 0;
    Object.assign(a.state, info());
    const done = send('A');
    await until(() => pending().length === 1);
    a.state[field] =
      field === 'trusted' ? false : field === 'exclude' ? ['note.txt'] : [path.join(a.dir, 'note.txt')];
    p.respondToPermissionRequest(pending()[0].state.toolCallId, true);
    await done.catch((e) => {
      if (field !== 'trusted' || !/trust/i.test(e.message)) throw e;
    });
    assert(result.error);
    assert(!result.output);
    assert.deepEqual(events.find((e) => e.action?.type === 'chat/toolCallComplete').action.result._meta.audit, [
      'requested',
      'granted',
      'failed',
    ]);
  }
});
test('H2 M2 M4 reject unsafe complete payload, reserve before await, report persistence failure', async (t) => {
  const { p, project, send, user, root } = fixture(t);
  const counts = stub(t, async () => 'password=FAKE_AUDIT_42');
  await project('A');
  for (const text of ['password=FAKE_AUDIT_42', 'fixture-key-only', 'z'.repeat(24000)])
    await assert.rejects(send('A', 'hi', [{ type: 'simple', modelRepresentation: text }]));
  const unknown = path.join(root, 'outside.png');
  await assert.rejects(send('A', 'hi', [{ type: 'resource', uri: uri(unknown) }]), /Unsafe attachment/);
  assert.equal(counts().opens, 0);
  const [a, b] = await Promise.allSettled([send('A'), send('A')]);
  assert.equal(a.status, 'fulfilled');
  assert.equal(b.status, 'rejected');
  assert.equal(counts().opens, 1);
  const sessions = path.join(user, 'crystal-agents-jcode/sessions');
  const file = path.join(sessions, fs.readdirSync(sessions)[0]);
  await p.chats.changeModel('A', { id: model }, 'sA');
  assert(!fs.readFileSync(file, 'utf8').includes('FAKE_AUDIT_42'));
  fs.renameSync(sessions, sessions + '.saved');
  fs.writeFileSync(sessions, 'blocked');
  await assert.rejects(send('A'), /persistence failed/);
});
test('M1 all eight snapshot databases closed on disposal and idle engines released', async (t) => {
  const { p, project, send } = fixture(t, { idleMs: 60 });
  const counts = stub(t, async () => {});
  const seen = new Set(),
    scan = History.prototype.scan;
  t.mock.method(History.prototype, 'scan', function (...a) {
    seen.add(this);
    return scan.apply(this, a);
  });
  for (let i = 0; i < 8; i++) {
    const id = 'R' + i;
    const { bridge } = await project(id);
    await send(id);
    if (i === 0) {
      await until(() => counts().closes === 1);
      assert.equal((await p.chats.getMessages(id, 's' + id)).length, 1);
    }
    await p.chats.disposeChat(id, 's' + id);
    bridge.dispose();
    assert.equal(seen.size, i + 1);
    assert([...seen].every((h) => !h.db?.isOpen));
  }
  assert.deepEqual(counts(), { opens: 8, closes: 8 });
});
test('M4 process termination preserves atomic session and rejects replaced project identity', async (t) => {
  const { root, user, p, project } = fixture(t);
  const { dir } = await project('A');
  const code = [options.toString(), E.toString(), uri.toString()];
  const script =
    "const path=require('node:path'),ext=process.argv[1],model='deepseek-v4.1-flash';const E=" +
    code[1] +
    ';const uri=' +
    code[2] +
    ';const options=' +
    code[0] +
    ';' +
    "const p=require(path.join(ext,'jcode/agents-provider.cjs')).createProvider(options(process.argv[2]));" +
    "require(path.join(ext,'jcode/runtime.cjs')).open=async()=>({id:'session_test',send:async(a,b,emit)=>{emit({type:'text_delta',text:'durable'});return 'Complete'}});" +
    "(async()=>{await p.chats.createChat('z','sz',{workingDirectories:[uri(process.argv[3])]});await p.chats.sendMessage('z','remember',[],[],'one',null,'local','sz');setInterval(()=>{},1000);process.send('saved')})()";
  const worker = cp.spawn(process.execPath, ['-e', script, ext, user, dir], {
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });
  const once = require('node:events').once;
  const exited = once(worker, 'exit');
  try {
    assert.equal((await Promise.race([once(worker, 'message'), exited]))[0], 'saved');
  } finally {
    assert(worker.kill());
    const [code, signal] = await exited;
    assert(signal || code !== 0);
  }
  const stored = path.join(user, 'crystal-agents-jcode/sessions');
  const backing = JSON.parse(fs.readFileSync(path.join(stored, fs.readdirSync(stored)[0])));
  await assert.rejects(p.materializeChat('other', 'other', JSON.stringify({ uid: backing.uid })), /owner/);
  await p.materializeChat('z', 'sz');
  assert.equal((await p.chats.getMessages('z', 'sz'))[0].responseParts[0].content, 'durable');
  await p.chats.releaseChat('z', 'sz');
  fs.renameSync(dir, path.join(root, 'old'));
  fs.mkdirSync(dir);
  await assert.rejects(p.materializeChat('z', 'sz'), /identity/);
});

test('M1 M2 late abort during route lookup, non-settling transport and session limits', async (t) => {
  const { p, project, send, storageDir } = fixture(t);
  const { bridge, dir } = await project('A');
  bridge.dispose();
  const route = Promise.withResolvers();
  let waiting = false,
    started = false;
  const b = serveBridge({
    storageDir,
    getWorkspaceInfo: (r) => (r === dir ? info() : { active: false }),
    profiles: {
      ...profiles,
      credential: () => {
        waiting = true;
        return route.promise;
      },
    },
  });
  t.after(() => b.dispose());
  await b.ready;
  const counts = stub(t, async () => {
    started = true;
    return new Promise(() => {});
  });
  const first = send('A');
  await until(() => waiting);
  await p.chats.abort('A', 'sA');
  route.resolve('test-only');
  await first;
  assert.equal(counts().opens, 0);
  const second = send('A');
  await until(() => started);
  await p.chats.abort('A', 'sA');
  await Promise.race([second, sleep(2000, null, { ref: false }).then(() => assert.fail('Unsettled abort'))]);
  assert.equal(counts().closes, 1);
  for (let i = 0; i < 63; i++) await p.chats.createChat('c' + i, 's' + i, {});
  await assert.rejects(p.chats.createChat('extra', 'extra', {}), /inactive/);
  await p.chats.releaseChat('c0', 's0');
  await p.chats.createChat('extra', 'extra', {});
});
test('H3 live GUI scripts contain no click-through trust or generic permission action', () => {
  for (const name of [
    'c41-native-agents-gui',
    'c41-native-agents-gui-resume',
    'live-gui-verify',
    'live-gui-verify-resume',
    'm11-desktop',
    'm111-desktop',
    'jcode-desktop',
  ]) {
    const text = fs.readFileSync(path.join(__dirname, name + '.cjs'), 'utf8');
    assert.doesNotMatch(text, /Yes, I trust|click\(.*Allow once|Allow once.*\.click\(|await btn\.click\(/i, name);
    if (name.includes('gui')) assert.match(text, /--supervised-live/);
  }
});
