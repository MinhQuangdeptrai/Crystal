'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');

const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { providers, VILAO } = require(path.join(ext, 'jcode/providers.cjs'));
const { serveBridge, queryBridge, supportsVision } = require(path.join(ext, 'jcode/agents-bridge.cjs'));
const { createProvider } = require(path.join(ext, 'jcode/agents-provider.cjs'));
const runtime = require(path.join(ext, 'jcode/runtime.cjs'));

function makeContext(initialGlobal = {}, initialSecrets = {}) {
  const g = new Map(Object.entries(initialGlobal));
  const s = new Map(Object.entries(initialSecrets));
  return {
    globalState: {
      get: (k, d) => (g.has(k) ? structuredClone(g.get(k)) : d),
      update: async (k, v) => {
        if (v === undefined) g.delete(k);
        else g.set(k, structuredClone(v));
      },
      keys: () => [...g.keys()],
    },
    secrets: {
      get: async (k) => s.get(k),
      store: async (k, v) => { s.set(k, v); },
      delete: async (k) => { s.delete(k); },
    },
  };
}

function makeWindow() {
  return {
    showInformationMessage: async () => undefined,
    showWarningMessage: async () => undefined,
    showInputBox: async () => undefined,
    showQuickPick: async () => undefined,
  };
}

function makeEmitter() {
  return class {
    constructor() { this.ls = new Set(); }
    get event() { return (fn) => { this.ls.add(fn); return { dispose: () => this.ls.delete(fn) }; }; }
    fire(v) { for (const fn of [...this.ls]) fn(v); }
    dispose() { this.ls.clear(); }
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

test('c-44 unified provider deduplicates concurrent fetchModels and syncs catalog + markVerified across bridge', async (t) => {
  const userData = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'c44-uni-')));
  const storageDir = path.join(userData, 'User', 'globalStorage', 'crystal.crystal-foundation');
  fs.mkdirSync(storageDir, { recursive: true });
  t.after(() => fs.rmSync(userData, { recursive: true, force: true, maxRetries: 4 }));

  let httpCalls = 0;
  const ctx = makeContext(
    {
      'crystal.jcode.profiles.v1': [
        { id: 'vilao-saved', name: 'Vilao Saved', base: VILAO, models: [] },
      ],
    },
    { 'crystal.provider.vilao-saved': 'sk-c44-shared-secret-999999' },
  );
  const reg = providers(ctx, makeWindow(), {
    fetchImpl: async () => {
      httpCalls++;
      await new Promise((r) => setTimeout(r, 40));
      const text = JSON.stringify({
        data: [
          { id: 'deepseek-v4.1-flash' },
          { id: 'zai-org/glm-5.3-flash' },
          { id: 'claude-haiku-5-5' },
        ],
      });
      return {
        ok: true,
        status: 200,
        text: async () => text,
        body: { cancel: async () => {}, async *[Symbol.asyncIterator]() { yield Buffer.from(text); } },
      };
    },
  });

  let changeEvents = 0;
  const sub = reg.onChange(() => { changeEvents++; });
  t.after(() => sub.dispose());

  // Three concurrent fetchModels calls must deduplicate into ONE HTTP request.
  const [a, b, c] = await Promise.all([
    reg.fetchModels('vilao-saved'),
    reg.fetchModels('vilao-saved'),
    reg.fetchModels('vilao-saved'),
  ]);
  assert.equal(httpCalls, 1);
  assert.equal(a.ok && b.ok && c.ok, true);
  assert.equal(changeEvents, 1);

  const bridge = serveBridge({ storageDir, profiles: reg });
  t.after(() => bridge.dispose());
  await bridge.ready;

  // Bridge catalog reflects discovered models & conservative vision flags.
  const cat = await queryBridge(userData, 'catalog');
  assert.ok(cat.version >= 1);
  const glm = cat.models.find((m) => m.model === 'zai-org/glm-5.3-flash');
  const haiku = cat.models.find((m) => m.model === 'claude-haiku-5-5');
  assert.ok(glm && glm.discovered === true && glm.verified === false && glm.supportsVision === false);
  assert.ok(haiku && haiku.discovered === true && haiku.supportsVision === true);

  // Resolve returns profileId + key from single SecretStorage store.
  const resolved = await queryBridge(userData, 'resolve', { modelId: 'vilao-saved::zai-org/glm-5.3-flash' });
  assert.equal(resolved.profileId, 'vilao-saved');
  assert.equal(resolved.model, 'zai-org/glm-5.3-flash');
  assert.equal(resolved.key, 'sk-c44-shared-secret-999999');

  // Native Agents markVerified syncs back to shared registry and bumps version.
  const mv = await queryBridge(userData, 'markVerified', {
    profileId: 'vilao-saved',
    model: 'zai-org/glm-5.3-flash',
  });
  assert.equal(mv.ok, true);
  assert.equal(mv.changed, true);
  const p = reg.all().find((x) => x.id === 'vilao-saved');
  assert.ok(p.verifiedModels.includes('zai-org/glm-5.3-flash'));
  assert.ok(!p.verifiedModels.includes('deepseek-v4.1-flash'));

  // Bridge fetchModels works cleanly without duplicating requests.
  const bf = await queryBridge(userData, 'fetchModels', { profileId: 'vilao-saved' });
  assert.equal(bf.ok, true);
  assert.equal(httpCalls, 2);

  // Native Agents resolveChatConfig syncs newly added models into provider.models observable.
  await reg.addManualModel('vilao-saved', 'synced-after-boot');
  let latestModels = [];
  const pSync = createProvider({
    Emitter: makeEmitter(),
    observableValue: (_, value) => ({
      value,
      get() { return this.value; },
      set(v) { this.value = v; latestModels = v; },
    }),
    resolveAgentChatContext: (c) => ({ owner: { get: () => c } }),
    userDataPath: userData,
  });
  t.after(() => pSync.dispose());
  await pSync.resolveChatConfig({});
  assert.ok(latestModels.some((m) => m.id === 'vilao-saved::synced-after-boot'));
});

test('c-44 Native Agents enforces concurrency cap, blocks recursive spawning, and isolates two independent models', async (t) => {
  // Anti-recursion guard in runtime.open().
  const savedDepth = process.env.CRYSTAL_AGENT_DEPTH;
  process.env.CRYSTAL_AGENT_DEPTH = '2';
  try {
    await assert.rejects(
      runtime.open({ home: os.tmpdir(), profile: { base: VILAO }, model: 'deepseek-v4.1-flash', key: 'sk-test-123456', tools: [], valid: () => true }),
      /Recursive Jcode agent spawning blocked/i,
    );
  } finally {
    if (savedDepth === undefined) delete process.env.CRYSTAL_AGENT_DEPTH;
    else process.env.CRYSTAL_AGENT_DEPTH = savedDepth;
  }

  const userData = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'c44-agents-')));
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'c44-ws-')));
  const dirA = path.join(root, 'A');
  const dirB = path.join(root, 'B');
  initGit(dirA, { 'a.txt': 'alpha\n' });
  initGit(dirB, { 'b.txt': 'beta\n' });
  const storageDir = path.join(userData, 'User', 'globalStorage', 'crystal.crystal-foundation');
  fs.mkdirSync(storageDir, { recursive: true });
  t.after(() => {
    fs.rmSync(userData, { recursive: true, force: true, maxRetries: 4 });
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 4 });
  });

  const ctx = makeContext(
    {
      'crystal.jcode.profiles.v1': [
        { id: 'v', name: 'Vilao', base: VILAO, models: ['deepseek-v4.1-flash', 'zai-org/glm-5.3-flash'] },
      ],
    },
    { 'crystal.provider.v': 'sk-c44-multi-key-123456' },
  );
  const reg = providers(ctx, makeWindow());
  const bridgeA = serveBridge({
    storageDir,
    profiles: reg,
    getWorkspaceInfo: (r) =>
      r === dirA ? { active: true, trusted: true, dirtyFiles: [], exclude: [] } : { active: false },
    scanSnapshot: () => ({ handled: true }),
  });
  const bridgeB = serveBridge({
    storageDir,
    profiles: reg,
    getWorkspaceInfo: (r) =>
      r === dirB ? { active: true, trusted: true, dirtyFiles: [], exclude: [] } : { active: false },
    scanSnapshot: () => ({ handled: true }),
  });
  t.after(() => {
    bridgeA.dispose();
    bridgeB.dispose();
  });
  await Promise.all([bridgeA.ready, bridgeB.ready]);

  const gates = [];
  const openedModels = [];
  const origOpen = runtime.open;
  t.after(() => {
    gates.forEach((g) => g.resolve());
    runtime.open = origOpen;
  });
  runtime.open = async (opts) => {
    openedModels.push(opts.model);
    return {
      id: 'session_c44_' + openedModels.length,
      history: [],
      async send(prompt, _images, onEvent) {
        const d = Promise.withResolvers();
        gates.push(d);
        await d.promise;
        onEvent({ type: 'text_delta', messageId: 'm1', text: 'OK:' + opts.model });
        return 'Complete';
      },
      async cancel() {},
      async close() {},
    };
  };

  const provider = createProvider({
    maxConcurrentTurns: 2,
    Emitter: makeEmitter(),
    observableValue: (_, value) => ({ value, get() { return this.value; }, set(v) { this.value = v; } }),
    resolveAgentChatContext: (c) => ({ owner: { get: () => c } }),
    userDataPath: userData,
    isFolderTrusted: () => true,
  });
  t.after(async () => {
    gates.forEach((g) => g.resolve());
    await provider.shutdown().catch(() => {});
    provider.dispose();
  });

  await provider.chats.createChat('cA', 'sA', { workingDirectories: [makeUri(dirA)], model: { id: 'v::deepseek-v4.1-flash' } });
  await provider.chats.createChat('cB', 'sB', { workingDirectories: [makeUri(dirB)], model: { id: 'v::zai-org/glm-5.3-flash' } });
  await provider.chats.createChat('cC', 'sC', {});

  const pA = provider.chats.sendMessage('cA', 'run A', [], [], 'tA', null, 'local', 'sA');
  const pB = provider.chats.sendMessage('cB', 'run B', [], [], 'tB', null, 'local', 'sB');

  try {
    // Wait until both turns are active.
    for (let i = 0; i < 120 && gates.length < 2; i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(gates.length, 2);

    // Third concurrent turn must be blocked by MAX_CONCURRENT_TURNS.
    await assert.rejects(
      provider.chats.sendMessage('cC', 'run C', [], [], 'tC', null, 'local', 'sC'),
      /Too many active Jcode turns/i,
    );
  } finally {
    gates.forEach((g) => g.resolve());
  }
  await Promise.all([pA, pB]);
  assert.deepEqual(new Set(openedModels), new Set(['deepseek-v4.1-flash', 'zai-org/glm-5.3-flash']));
  // Wait briefly for async markVerified bridge call to settle.
  for (let i = 0; i < 30; i++) {
    const v = reg.all().find((x) => x.id === 'v')?.verifiedModels || [];
    if (v.includes('deepseek-v4.1-flash') && v.includes('zai-org/glm-5.3-flash')) break;
    await new Promise((r) => setTimeout(r, 30));
  }
  const verified = reg.all().find((x) => x.id === 'v').verifiedModels;
  assert.ok(verified.includes('deepseek-v4.1-flash'));
  assert.ok(verified.includes('zai-org/glm-5.3-flash'));
});

test('c-44 vision pipeline never labels unconfirmed models vision-capable and gates chat.html #attach', async (t) => {
  // Unconfirmed models stay non-vision even if raw metadata sets supports_vision: true.
  assert.equal(supportsVision('deepseek-v4.1-flash', { supports_vision: true }), false);
  assert.equal(supportsVision('zai-org/glm-5.3-flash', { supports_vision: true }), false);
  assert.equal(supportsVision('claude-haiku-5-5'), true);
  assert.equal(supportsVision('custom-vision-id', { visionVerifiedModels: ['custom-vision-id'] }), true);

  const browser = await require('./playwright-support.cjs').chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.evaluate(() => {
    window.sent = [];
    window.acquireVsCodeApi = () => ({ postMessage: (m) => window.sent.push(m) });
  });
  await page.setContent(
    fs.readFileSync(path.join(ext, 'jcode/chat.html'), 'utf8').replaceAll('%nonce%', 'YWJjZGVmZ2g='),
  );
  await page.evaluate(() =>
    window.postMessage({
      type: 'choices',
      options: [
        {
          id: 'vilao-env',
          name: 'Vilao · environment',
          models: ['deepseek-v4.1-flash', 'claude-haiku-5-5'],
          visionModels: ['claude-haiku-5-5'],
          discoveredModels: ['deepseek-v4.1-flash', 'claude-haiku-5-5'],
          verifiedModels: [],
          manualModels: [],
        },
      ],
      rows: [],
      root: 'proj',
    }),
  );
  // deepseek-v4.1-flash selected -> Image button disabled.
  assert.equal(await page.locator('#model').inputValue(), 'deepseek-v4.1-flash');
  assert.equal(await page.locator('#attach').isDisabled(), true);

  // Switch to confirmed vision model claude-haiku-5-5 -> Image button enabled.
  await page.selectOption('#model', 'claude-haiku-5-5');
  assert.equal(await page.locator('#attach').isDisabled(), false);
});
