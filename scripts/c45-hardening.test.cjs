'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { setTimeout: sleep } = require('node:timers/promises');

const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { Client } = require(path.join(ext, 'brain/client.cjs'));
const { History } = require(path.join(ext, 'snapshot-store.cjs'));
const { serveBridge } = require(path.join(ext, 'jcode/agents-bridge.cjs'));
const { createProvider } = require(path.join(ext, 'jcode/agents-provider.cjs'));
const { providers, VILAO } = require(path.join(ext, 'jcode/providers.cjs'));
const runtime = require(path.join(ext, 'jcode/runtime.cjs'));

// Valid 1x1 PNG (67 bytes) for WIC validation tests.
const VALID_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

function makeEmitter() {
  return class {
    constructor() {
      this.ls = new Set();
    }
    get event() {
      return (fn) => {
        this.ls.add(fn);
        return { dispose: () => this.ls.delete(fn) };
      };
    }
    fire(v) {
      for (const fn of [...this.ls]) fn(v);
    }
    dispose() {
      this.ls.clear();
    }
  };
}

function makeUri(fsPath) {
  return {
    scheme: 'file',
    authority: '',
    fsPath,
    path: '/' + fsPath.replaceAll('\\', '/').replace(/^\/+/, ''),
    toString: () => 'file:///' + fsPath.replaceAll('\\', '/').replace(/^\/+/, ''),
  };
}

function initGit(dir, files) {
  fs.mkdirSync(dir, { recursive: true });
  for (const [rel, body] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, rel), body);
  }
  cp.execFileSync('git', ['init', '-q', '--template=', '-b', 'main'], { cwd: dir, windowsHide: true });
  cp.execFileSync('git', ['add', '--', '.'], { cwd: dir, windowsHide: true });
  cp.execFileSync(
    'git',
    ['-c', 'user.name=T', '-c', 'user.email=t@e.i', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init'],
    { cwd: dir, windowsHide: true },
  );
}

async function until(fn, timeoutMs = 4000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (fn()) return;
    await sleep(25);
  }
  assert.fail('Condition timed out');
}

test('c-45 Brain Client and Snapshot History evict idle workers and transparently resume from SQLite', async (t) => {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'c45-mem-')));
  const repo = path.join(root, 'repo');
  const brainStorage = path.join(root, 'brain-store');
  const snapStorage = path.join(root, 'snap-store');
  initGit(repo, { 'engine.js': 'function computeOrbitVelocity(r) {\n  return r * 2;\n}\n' });
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 4 }));

  // 1. Brain Client idle worker eviction & transparent reopen on query (without re-scan).
  const client = new Client({ root: repo, storage: brainStorage, trusted: true, exclude: [], idleMs: 120 });
  t.after(() => client.dispose());
  assert.equal(client.worker, null, 'Brain Client should spawn lazily on first call');

  const scanRes = await client.call('scan', {});
  assert.ok(scanRes.stats.files >= 1);
  assert.ok(client.worker, 'Worker should be alive right after scan');

  await until(() => client.worker === null, 3000);
  assert.equal(client.closed, false, 'Idle eviction must not mark client closed');

  const queryRes = await client.call('query', { name: 'find_symbol', params: { query: 'computeOrbitVelocity' } });
  assert.ok(
    queryRes.items.some((i) => i.name === 'computeOrbitVelocity'),
    'Respawned Brain worker must reopen SQLite and return indexed symbol without re-scan',
  );
  assert.ok(client.worker, 'Worker should respawn on demand');
  await until(() => client.worker === null, 3000);

  // 2. Snapshot History resumeKey preserves capture & get across worker restarts.
  const h1 = new History({ root: repo, storage: snapStorage, exclude: [] });
  const initial = h1.scan();
  assert.equal(initial.rows.length, 0);
  const key = initial.key;
  h1.close();

  // Simulate edit while worker was evicted, then respawn with resumeKey.
  fs.writeFileSync(path.join(repo, 'engine.js'), 'function computeOrbitVelocity(r) {\n  return r * 3;\n}\n');
  const h2 = new History({ root: repo, storage: snapStorage, exclude: [], resumeKey: key });
  const afterEdit = h2.scan();
  assert.equal(afterEdit.rows.length, 1, 'Respawned snapshot worker with resumeKey must capture edit');
  const batch = afterEdit.rows[0].batch;
  h2.close();

  // Querying get() on a fresh worker before scan() must open SQLite and return the batch.
  const h3 = new History({ root: repo, storage: snapStorage, exclude: [], resumeKey: key });
  const diffRows = h3.get({ key, batch, file: 'engine.js' });
  assert.equal(diffRows.length, 1);
  assert.match(diffRows[0].old, /r \* 2/);
  assert.match(diffRows[0].current, /r \* 3/);
  h3.close();
});

test('c-45 Native Agents runs 4 concurrent mixed-model sessions, rejects 5th, cancels independently, and recovers from 429/timeout/network errors', async (t) => {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'c45-agents-')));
  const userData = path.join(root, 'user');
  const storageDir = path.join(userData, 'User', 'globalStorage', 'crystal.crystal-foundation');
  fs.mkdirSync(storageDir, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 4 }));

  const models = [
    'deepseek-v4.1-flash',
    'zai-org/glm-5.3-flash',
    'claude-haiku-5-5',
    'deepseek-v4.1-flash-1214',
  ];
  const dirs = {};
  for (let i = 1; i <= 5; i++) {
    dirs['W' + i] = path.join(root, 'ws' + i);
    initGit(dirs['W' + i], { 'main.py': `VALUE = ${i}\n` });
  }

  const allProfiles = [
    {
      id: 'vilao-test',
      name: 'Vilao Test',
      base: VILAO,
      models,
      discoveredModels: models,
      verifiedModels: ['deepseek-v4.1-flash'],
      visionVerifiedModels: ['claude-haiku-5-5'],
      manualModels: [],
    },
  ];
  const bridge = serveBridge({
    storageDir,
    scanSnapshot: async () => ({ handled: true }),
    getWorkspaceInfo: (r) =>
      Object.values(dirs).some((d) => d.toLowerCase() === r.toLowerCase())
        ? { active: true, trusted: true, dirtyFiles: [], exclude: [], windowId: 'win-c45' }
        : { active: false },
    profiles: {
      all: () => allProfiles,
      credential: async () => 'sk-c45-test-only-999999',
      pricing: () => undefined,
      version: () => 1,
      fetchModels: async () => ({ ok: true, count: models.length, models }),
      markVerified: async () => true,
    },
  });
  t.after(() => bridge.dispose());
  await bridge.ready;

  const gates = new Map();
  let peakActive = 0;
  let curActive = 0;
  let injectedError = null;
  let openCalls = 0;
  let closeCalls = 0;

  t.mock.method(runtime, 'open', async ({ model }) => {
    openCalls++;
    const tag = model;
    return {
      id: 'session_' + openCalls,
      send: async (prompt, _images, emit) => {
        if (injectedError) {
          const err = injectedError;
          injectedError = null;
          throw err;
        }
        curActive++;
        peakActive = Math.max(peakActive, curActive);
        const gate = Promise.withResolvers();
        gates.set(prompt, gate);
        try {
          await gate.promise;
          emit({ type: 'text_delta', text: `ok:${tag}:${prompt}` });
          return 'Complete';
        } finally {
          curActive--;
        }
      },
      close: async () => {
        closeCalls++;
      },
      cancel: async () => {},
    };
  });

  const Emitter = makeEmitter();
  const provider = createProvider({
    Emitter,
    observableValue: (_n, init) => ({
      v: init,
      get() {
        return this.v;
      },
      set(next) {
        this.v = next;
      },
    }),
    resolveAgentChatContext: (s, c) => ({ owner: { get: () => s || c } }),
    userDataPath: userData,
    URI: { file: makeUri, parse: (s) => (typeof s === 'string' && s.startsWith('file:') ? makeUri(s) : { toString: () => String(s) }) },
    isFolderTrusted: () => true,
    idleMs: 60000,
  });

  // Create 5 sessions across 5 isolated workspaces with mixed models.
  for (let i = 1; i <= 5; i++) {
    const modelName = models[(i - 1) % models.length];
    await provider.chats.createChat('chat' + i, 'sess' + i, {
      workingDirectories: [makeUri(dirs['W' + i])],
      model: { id: 'vilao-test::' + modelName },
    });
  }
  t.after(async () => {
    for (let i = 1; i <= 5; i++) await provider.chats.disposeChat('chat' + i, 'sess' + i).catch(() => {});
  });

  // Launch 4 concurrent turns simultaneously.
  const t1 = provider.chats.sendMessage('chat1', 'task1', [], [], 'turn1', null, 'local', 'sess1');
  const t2 = provider.chats.sendMessage('chat2', 'task2', [], [], 'turn2', null, 'local', 'sess2');
  const t3 = provider.chats.sendMessage('chat3', 'task3', [], [], 'turn3', null, 'local', 'sess3');
  const t4 = provider.chats.sendMessage('chat4', 'task4', [], [], 'turn4', null, 'local', 'sess4');
  await until(() => gates.size === 4);
  assert.equal(peakActive, 4, 'All 4 concurrent turns must be genuinely active at once');

  // 5th concurrent turn must be cleanly rejected without spawning a 5th engine.
  await assert.rejects(
    provider.chats.sendMessage('chat5', 'task5', [], [], 'turn5', null, 'local', 'sess5'),
    /Too many active Jcode turns/,
  );

  // Independently cancel chat2 while chat1, chat3, chat4 continue and complete cleanly.
  const abort2 = provider.chats.abort('chat2', 'sess2');
  gates.get('task2').resolve();
  await abort2;
  await t2;

  gates.get('task1').resolve();
  gates.get('task3').resolve();
  gates.get('task4').resolve();
  await Promise.all([t1, t3, t4]);

  const m1 = await provider.chats.getMessages('chat1', 'sess1');
  const m2 = await provider.chats.getMessages('chat2', 'sess2');
  const m3 = await provider.chats.getMessages('chat3', 'sess3');
  const m4 = await provider.chats.getMessages('chat4', 'sess4');
  assert.equal(m1[0].responseParts[0].content, 'ok:deepseek-v4.1-flash:task1');
  assert.equal(m2[0].state, 'cancelled');
  assert.equal(m3[0].responseParts[0].content, 'ok:claude-haiku-5-5:task3');
  assert.equal(m4[0].responseParts[0].content, 'ok:deepseek-v4.1-flash-1214:task4');

  // Error recovery: HTTP 429, timeout, network disconnect -> clean recovery on next turn.
  for (const [err, pattern] of [
    [Error('HTTP 429 Too Many Requests'), /rate limit/i],
    [Error('Request timed out'), /timed out/i],
    [Error('ECONNRESET socket disconnected'), /Connection interrupted/i],
  ]) {
    injectedError = err;
    await assert.rejects(
      provider.chats.sendMessage('chat1', 'fail-probe', [], [], 'turn-err-' + err.message, null, 'local', 'sess1'),
      pattern,
    );
  }
  // Recovery turn after errors must succeed cleanly.
  const recover = provider.chats.sendMessage('chat1', 'recover-ok', [], [], 'turn-recover', null, 'local', 'sess1');
  await until(() => gates.has('recover-ok'));
  gates.get('recover-ok').resolve();
  await recover;
  const m1After = await provider.chats.getMessages('chat1', 'sess1');
  assert.equal(m1After.at(-1).responseParts[0].content, 'ok:deepseek-v4.1-flash:recover-ok');

  for (let i = 1; i <= 5; i++) await provider.chats.disposeChat('chat' + i, 'sess' + i);
  assert.equal(openCalls, closeCalls, 'Every opened engine must be closed on disposal');
});

test('c-45 Vision pipeline rejects unsupported MIME, >4 MiB oversized, corrupted PNG, and >4 images while accepting multi-image PNGs', async (t) => {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'c45-vision-')));
  const userData = path.join(root, 'user');
  const wsDir = path.join(root, 'ws');
  const storageDir = path.join(userData, 'User', 'globalStorage', 'crystal.crystal-foundation');
  fs.mkdirSync(storageDir, { recursive: true });
  initGit(wsDir, { 'README.md': '# vision test\n' });
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 4 }));

  const bridge = serveBridge({
    storageDir,
    scanSnapshot: async () => ({ handled: true }),
    getWorkspaceInfo: () => ({ active: true, trusted: true, dirtyFiles: [], exclude: [], windowId: 'win-vis' }),
    profiles: {
      all: () => [
        {
          id: 'vilao-vis',
          name: 'Vilao Vision',
          base: VILAO,
          models: ['claude-haiku-5-5', 'deepseek-v4.1-flash'],
          discoveredModels: ['claude-haiku-5-5', 'deepseek-v4.1-flash'],
          verifiedModels: ['claude-haiku-5-5'],
          visionVerifiedModels: ['claude-haiku-5-5'],
          manualModels: [],
        },
      ],
      credential: async () => 'sk-c45-vis-key-999999',
      pricing: () => undefined,
      version: () => 1,
      fetchModels: async () => ({ ok: true, count: 2, models: ['claude-haiku-5-5', 'deepseek-v4.1-flash'] }),
      markVerified: async () => true,
    },
  });
  t.after(() => bridge.dispose());
  await bridge.ready;

  let receivedImages = [];
  t.mock.method(runtime, 'open', async () => ({
    id: 'session_vis',
    send: async (_prompt, images, emit) => {
      receivedImages = images;
      emit({ type: 'text_delta', text: 'images:' + images.length });
      return 'Complete';
    },
    close: async () => {},
    cancel: async () => {},
  }));

  const Emitter = makeEmitter();
  const provider = createProvider({
    Emitter,
    observableValue: (_n, init) => ({ v: init, get() { return this.v; }, set(x) { this.v = x; } }),
    resolveAgentChatContext: (s, c) => ({ owner: { get: () => s || c } }),
    userDataPath: userData,
    URI: { file: makeUri, parse: (s) => ({ toString: () => String(s) }) },
    isFolderTrusted: () => true,
  });

  await provider.chats.createChat('vis1', 'svis1', {
    workingDirectories: [makeUri(wsDir)],
    model: { id: 'vilao-vis::claude-haiku-5-5' },
  });
  t.after(() => provider.chats.disposeChat('vis1', 'svis1').catch(() => {}));

  // 1. Unsupported MIME (image/gif)
  await assert.rejects(
    provider.chats.sendMessage(
      'vis1',
      'check gif',
      [],
      [{ type: 'embeddedResource', contentType: 'image/gif', data: VALID_PNG_B64 }],
      't-gif',
      null,
      'local',
      'svis1',
    ),
    /Only PNG, JPEG or WebP/,
  );

  // 2. Oversized (> 4 MiB)
  const oversized = Buffer.alloc(4 * 1024 * 1024 + 64, 0x41).toString('base64');
  await assert.rejects(
    provider.chats.sendMessage(
      'vis1',
      'check big',
      [],
      [{ type: 'embeddedResource', contentType: 'image/png', data: oversized }],
      't-big',
      null,
      'local',
      'svis1',
    ),
    /exceed the limit|Invalid image size/i,
  );

  // 3. Corrupted PNG (valid PNG magic header + truncated/garbage payload)
  const corruptPng = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    Buffer.from('NOT_A_VALID_PNG_CHUNK_DATA_1234567890'),
  ]).toString('base64');
  await assert.rejects(
    provider.chats.sendMessage(
      'vis1',
      'check corrupt',
      [],
      [{ type: 'embeddedResource', contentType: 'image/png', data: corruptPng }],
      't-corrupt',
      null,
      'local',
      'svis1',
    ),
    /Invalid or unsupported image/,
  );

  // 4. Five images rejected (max 4)
  const five = Array.from({ length: 5 }, () => ({
    type: 'embeddedResource',
    contentType: 'image/png',
    data: VALID_PNG_B64,
  }));
  await assert.rejects(
    provider.chats.sendMessage('vis1', 'check five', [], five, 't-five', null, 'local', 'svis1'),
    /exceed the limit/i,
  );

  // 5. Two valid PNG images succeed and are re-encoded cleanly through WIC.
  const two = [
    { type: 'embeddedResource', contentType: 'image/png', data: VALID_PNG_B64 },
    { type: 'embeddedResource', contentType: 'image/png', data: VALID_PNG_B64 },
  ];
  await provider.chats.sendMessage('vis1', 'check two', [], two, 't-two', null, 'local', 'svis1');
  assert.equal(receivedImages.length, 2);
  assert.equal(receivedImages[0][0], 'image/png');
  assert.equal(receivedImages[1][0], 'image/png');

  await provider.chats.disposeChat('vis1', 'svis1');
});

test('c-45 Main/Side Chat idle engine release reattaches without duplicating history and cleans up repeated panel open/close', async (t) => {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'c45-chat-')));
  const wsDir = path.join(root, 'ws');
  const storageDir = path.join(root, 'storage');
  const globalStorageDir = path.join(root, 'global');
  initGit(wsDir, { 'hello.txt': 'hi\n' });
  fs.mkdirSync(storageDir, { recursive: true });
  fs.mkdirSync(globalStorageDir, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 4 }));

  let opens = 0,
    closes = 0;
  const histories = [];
  t.mock.method(runtime, 'open', async ({ id }) => {
    opens++;
    const sessionId = id || 'session_chat_' + opens;
    return {
      id: sessionId,
      history: [...histories],
      send: async (text, _images, emit) => {
        histories.push({ role: 'user', content: text });
        const reply = 'reply:' + text;
        histories.push({ role: 'assistant', content: reply });
        emit({ type: 'text_delta', text: reply });
        return 'Complete';
      },
      close: async () => {
        closes++;
      },
      cancel: async () => {},
    };
  });

  // Load chat.cjs with a minimal mock vscode module.
  const Module = require('node:module');
  const createdPanels = [];
  const fakeVscode = {
    ViewColumn: { Active: 1, Beside: 2 },
    env: { remoteName: undefined },
    commands: {
      registerCommand: () => ({ dispose() {} }),
      executeCommand: async () => {},
    },
    workspace: {
      isTrusted: true,
      workspaceFolders: [{ uri: makeUri(wsDir) }],
      textDocuments: [],
      getConfiguration: () => ({ get: (_k, d) => d }),
      onDidChangeWorkspaceFolders: () => ({ dispose() {} }),
    },
    window: {
      showWarningMessage: async () => undefined,
      showInformationMessage: async () => undefined,
      showInputBox: async () => undefined,
      showQuickPick: async () => undefined,
      createWebviewPanel: (_id, title, column) => {
        const posted = [];
        let onMsg, onView, onDisp;
        const panel = {
          title,
          column,
          visible: true,
          active: true,
          posted,
          webview: {
            html: '',
            postMessage: (m) => {
              posted.push(m);
              return Promise.resolve(true);
            },
            onDidReceiveMessage: (fn) => {
              onMsg = fn;
              return { dispose() { onMsg = undefined; } };
            },
          },
          onDidChangeViewState: (fn) => {
            onView = fn;
            return { dispose() { onView = undefined; } };
          },
          onDidDispose: (fn) => {
            onDisp = fn;
            return { dispose() { onDisp = undefined; } };
          },
          dispose: () => {
            onDisp?.();
          },
          emitMessage: (m) => onMsg?.(m),
          emitViewState: (visible, active) => {
            panel.visible = visible;
            panel.active = active;
            onView?.({ webviewPanel: panel });
          },
        };
        createdPanels.push(panel);
        return panel;
      },
    },
  };

  const origLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'vscode') return fakeVscode;
    return origLoad.apply(this, arguments);
  };
  const chatModPath = path.join(ext, 'jcode/chat.cjs');
  delete require.cache[require.resolve(chatModPath)];
  let chatApi;
  try {
    const gState = new Map([
      [
        'crystal.jcode.profiles.v1',
        [{ id: 'vilao-c45', name: 'Vilao', base: VILAO, models: ['deepseek-v4.1-flash'] }],
      ],
    ]);
    const wState = new Map();
    const secrets = new Map([['crystal.provider.vilao-c45', 'sk-c45-chat-key-999999']]);
    const context = {
      subscriptions: [],
      storageUri: makeUri(storageDir),
      globalStorageUri: makeUri(globalStorageDir),
      globalState: {
        get: (k, d) => (gState.has(k) ? structuredClone(gState.get(k)) : d),
        update: async (k, v) => gState.set(k, structuredClone(v)),
        keys: () => [...gState.keys()],
      },
      workspaceState: {
        get: (k, d) => (wState.has(k) ? structuredClone(wState.get(k)) : d),
        update: async (k, v) => wState.set(k, structuredClone(v)),
      },
      secrets: {
        get: async (k) => secrets.get(k),
        store: async (k, v) => secrets.set(k, v),
        delete: async (k) => secrets.delete(k),
      },
    };
    const { install } = require(chatModPath);
    chatApi = install(context, { queryJcode: async () => ({ items: [] }) }, undefined, async () => {}, {
      idleMs: 120,
    });
  } finally {
    Module._load = origLoad;
  }
  t.after(() => chatApi.close());

  // Open Main Chat and send Turn 1.
  await chatApi.chat('', fakeVscode.ViewColumn.Active);
  const mainPanel = createdPanels[0];
  await mainPanel.emitMessage({ action: 'ready' });
  await mainPanel.emitMessage({
    action: 'send',
    text: 'first turn',
    provider: 'vilao-c45',
    model: 'deepseek-v4.1-flash',
  });
  assert.equal(opens, 1);
  assert.equal(closes, 0);

  // Trigger focus/viewState toggle while visible -> idle timer MUST still release engine!
  mainPanel.emitViewState(true, true);
  await until(() => closes === 1, 3000);

  // Send Turn 2 after idle release -> engine reattaches transparently WITHOUT emitting duplicate history!
  const beforeCount = mainPanel.posted.length;
  await mainPanel.emitMessage({
    action: 'send',
    text: 'second turn',
    provider: 'vilao-c45',
    model: 'deepseek-v4.1-flash',
  });
  assert.equal(opens, 2, 'Engine must respawn transparently on follow-up turn');
  const newMsgs = mainPanel.posted.slice(beforeCount);
  assert.equal(
    newMsgs.filter((m) => m.type === 'history').length,
    0,
    'Idle engine reattachment must NOT re-emit duplicate history to chat.html',
  );
  assert.ok(
    newMsgs.some((m) => m.type === 'text_delta' && m.text === 'reply:second turn'),
    'Follow-up turn after idle timeout must stream reply cleanly',
  );

  // Visible split-pane panel (visible=true, active=false) must accept send; hidden panel must block send.
  await chatApi.chat('', fakeVscode.ViewColumn.Beside);
  const sidePanel = createdPanels.at(-1);
  await sidePanel.emitMessage({ action: 'ready' });
  sidePanel.emitViewState(false, false);
  await sidePanel.emitMessage({
    action: 'send',
    text: 'blocked hidden turn',
    provider: 'vilao-c45',
    model: 'deepseek-v4.1-flash',
  });
  assert.equal(opens, 2, 'Hidden panel must not dispatch send');
  sidePanel.emitViewState(true, false);
  await sidePanel.emitMessage({
    action: 'send',
    text: 'split-pane visible turn',
    provider: 'vilao-c45',
    model: 'deepseek-v4.1-flash',
  });
  assert.equal(opens, 3, 'Visible split-pane panel must accept send even before focus flips active');
  sidePanel.dispose();

  // Repeated open/close of 5 chat panels (alternating Main & Side Chat) must dispose cleanly.
  for (let i = 0; i < 5; i++) {
    await chatApi.chat('', i % 2 === 0 ? fakeVscode.ViewColumn.Active : fakeVscode.ViewColumn.Beside);
    const p = createdPanels.at(-1);
    await p.emitMessage({ action: 'ready' });
    await p.emitMessage({
      action: 'send',
      text: 'cycle ' + i,
      provider: 'vilao-c45',
      model: 'deepseek-v4.1-flash',
    });
    p.dispose();
  }
  mainPanel.dispose();
  await chatApi.close();
  assert.equal(opens, closes, 'Every opened chat engine must close across repeated open/close cycles');
});
