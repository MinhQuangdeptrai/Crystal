'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');

const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const runtimeDir = process.env.CRYSTAL_TEST_EXTENSION
  ? path.join(ext, 'jcode/runtime')
  : path.resolve('.crystal-local/jcode-lab/runtime');
const runtime = require(path.join(ext, 'jcode/runtime.cjs'));
const { createProvider } = require(path.join(ext, 'jcode/agents-provider.cjs'));
const { serveBridge, queryBridge, supportsVision } = require(path.join(ext, 'jcode/agents-bridge.cjs'));
const { Turn } = require(path.join(ext, 'jcode/turn.cjs'));

const makeUri = (fsPath) => ({
  scheme: 'file',
  authority: '',
  fsPath,
  path: '/' + fsPath.replaceAll('\\', '/').replace(/^\/+/, ''),
  toString: () => 'file:///' + fsPath.replaceAll('\\', '/').replace(/^\/+/, ''),
});

function tempDir(prefix) {
  return fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

function initGitProject(dir, files) {
  fs.mkdirSync(dir, { recursive: true });
  for (const [rel, body] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  }
  cp.execFileSync('git', ['init', '-q', '--template=', '-b', 'main'], { cwd: dir, windowsHide: true });
  cp.execFileSync('git', ['add', '--', '.'], { cwd: dir, windowsHide: true });
  cp.execFileSync(
    'git',
    ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init'],
    { cwd: dir, windowsHide: true },
  );
}

function startSseToolServer(script) {
  let reqCount = 0;
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const bodyText = Buffer.concat(chunks).toString('utf8');
      if (req.method === 'POST') {
        reqCount++;
        try { requests.push(JSON.parse(bodyText)); } catch { requests.push(bodyText); }
        const step = script(reqCount, requests.at(-1));
        res.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'close' });
        for (const frame of step) {
          res.write(`data: ${JSON.stringify(frame)}\n\n`);
        }
        res.write('data: [DONE]\n\n');
        res.end();
      } else {
        res.writeHead(404);
        res.end();
      }
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        base: `http://127.0.0.1:${server.address().port}/v1`,
        getCount: () => reqCount,
        requests,
        close: () =>
          new Promise((r) => {
            server.closeAllConnections?.();
            server.close(r);
          }),
      });
    });
  });
}

function sseText(text, usage) {
  const frames = [
    {
      id: 'chatcmpl-1',
      object: 'chat.completion.chunk',
      choices: [{ index: 0, delta: { role: 'assistant', content: text }, finish_reason: null }],
    },
    {
      id: 'chatcmpl-1',
      object: 'chat.completion.chunk',
      choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
    },
  ];
  if (usage) {
    frames.push({ id: 'chatcmpl-1', object: 'chat.completion.chunk', choices: [], usage });
  }
  return frames;
}

function sseToolCalls(calls, textBefore = '') {
  const frames = [];
  if (textBefore) {
    frames.push({
      id: 'chatcmpl-t',
      object: 'chat.completion.chunk',
      choices: [{ index: 0, delta: { role: 'assistant', content: textBefore }, finish_reason: null }],
    });
  }
  calls.forEach((call, index) => {
    frames.push({
      id: 'chatcmpl-t',
      object: 'chat.completion.chunk',
      choices: [
        {
          index: 0,
          delta: {
            role: index === 0 ? 'assistant' : undefined,
            tool_calls: [
              {
                index,
                id: call.id,
                type: 'function',
                function: { name: call.name, arguments: JSON.stringify(call.args) },
              },
            ],
          },
          finish_reason: null,
        },
      ],
    });
  });
  frames.push({
    id: 'chatcmpl-t',
    object: 'chat.completion.chunk',
    choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }],
  });
  return frames;
}

function makeEmitter() {
  return class {
    constructor() { this.listeners = []; }
    get event() { return (fn) => { this.listeners.push(fn); return { dispose: () => {} }; }; }
    fire(e) { for (const fn of [...this.listeners]) fn(e); }
    dispose() { this.listeners = []; }
  };
}

function createFakeBridge(userDataPath, base, extra = {}) {
  const storageDir = path.join(userDataPath, 'User', 'globalStorage', 'crystal.crystal-foundation');
  fs.mkdirSync(storageDir, { recursive: true });
  const key = 'sk-c41-test-key-987654321';
  const profiles = {
    all: () => [
      { id: 'mock', name: 'Mock', base: 'https://example.invalid/v1', models: ['text-model', 'gpt-4o-vision'] },
    ],
    credential: async () => key,
    pricing: (_p, m) => (m === 'text-model' ? [1.0, 2.0] : undefined),
  };
  return {
    key,
    storageDir,
    start: async () => {
      const b = serveBridge({ storageDir, profiles, ...extra });
      await b.ready;
      return b;
    },
    base,
  };
}

test('c-41 Native Agents executes full coding loop via real Jcode binary: Brain MCP, edits, FileEdit, PowerShell, usage, persistence & restore', async () => {
  const userData = tempDir('c41-ud-');
  const project = path.join(tempDir('c41-proj-'), 'alpha');
  initGitProject(project, {
    'calc.py': 'def compute_price(x):\n    return x - 5\n',
    'README.md': '# Alpha\n',
  });
  const storageDir = path.join(userData, 'User', 'globalStorage', 'crystal.crystal-foundation');
  fs.mkdirSync(storageDir, { recursive: true });

  const srv = await startSseToolServer((n) => {
    if (n === 1) {
      return sseToolCalls([{ id: 'call_sym', name: 'find_symbol', args: { query: 'compute_price' } }]);
    }
    if (n === 2) {
      return sseToolCalls([{ id: 'call_read', name: 'read_file', args: { path: 'calc.py' } }]);
    }
    if (n === 3) {
      return sseToolCalls([
        {
          id: 'call_edit',
          name: 'edit_file',
          args: { path: 'calc.py', edits: [{ oldText: 'return x - 5', newText: 'return x * 0.9' }] },
        },
      ]);
    }
    if (n === 4) {
      return sseToolCalls([
        { id: 'call_ps', name: 'powershell', args: { command: 'Write-Output "CALC_OK"' } },
      ]);
    }
    return sseText('Fixed compute_price to return x * 0.9.', { prompt_tokens: 120, completion_tokens: 18 });
  });

  const savedOpen = runtime.open;
  const patchedRuntime = (opts) =>
    savedOpen({ ...opts, dir: runtimeDir, profile: { base: srv.base } });
  const origOpen = runtime.open;
  runtime.open = patchedRuntime;

  const secretKey = 'sk-c41-live-mock-key-12345';
  const bridge = serveBridge({
    getWorkspaceInfo: () => ({active:true, trusted:true, dirtyFiles:[], exclude:[]}),
    storageDir,
    profiles: {
      all: () => [
        { id: 'vilao-env', name: 'Vilao · environment', base: 'https://api.vilao.ai/v1', models: ['deepseek-v4.1-flash'] },
      ],
      credential: async () => secretKey,
      pricing: () => [2, 4],
    },
  });
  await bridge.ready;

  const events = [];
  const approvals = [];
  const editTrackerCalls = [];
  const providerDataUpdates = [];
  let provider;
  let provider2;
  try {
    const Emitter = makeEmitter();
    provider = createProvider({
      Emitter,
      observableValue: (_, value) => ({ value, get() { return this.value; }, set(v) { this.value = v; } }),
      resolveAgentChatContext: (ctx) => ({ owner: { get: () => ctx } }),
      userDataPath: userData,
      URI: { file: makeUri, parse: (s) => makeUri(String(s).replace(/^file:\/\/\//, '')) },
      isFolderTrusted: () => true,
      createEditTracker: () => ({
        async trackEditStart(f) { editTrackerCalls.push(['start', f]); },
        async completeEdit(f) { editTrackerCalls.push(['complete', f]); },
        async takeCompletedEdit(_t, _c, f) {
          editTrackerCalls.push(['take', f]);
          return {
            type: 'fileEdit',
            before: { uri: makeUri(f).toString(), content: { uri: 'session-db://before' } },
            after: { uri: makeUri(f).toString(), content: { uri: 'session-db://after' } },
            diff: { added: 1, removed: 1 },
          };
        },
        dispose() {},
      }),
    });
    provider.onDidChatProgress((ev) => {
      events.push(ev);
      if (ev.kind === 'pending_confirmation') {
        approvals.push(ev.state.toolName);
        queueMicrotask(() => provider.respondToPermissionRequest(ev.state.toolCallId, true));
      }
    });
    provider.onDidChangeChatData((ev) => providerDataUpdates.push(ev));

    const created = await provider.chats.createChat('chat-1', 'session-1', {
      workingDirectories: [makeUri(project)],
      project: { uri: makeUri(project), displayName: 'alpha' },
    });
    assert.ok(created.providerData);

    await provider.chats.sendMessage('chat-1', 'Fix compute_price', [], [], 'turn-1', null, 'local', 'session-1');

    // Disk edit verified.
    assert.match(fs.readFileSync(path.join(project, 'calc.py'), 'utf8'), /return x \* 0\.9/);
    // All 4 tool approvals went through Native Agents pending_confirmation UI seam.
    assert.deepEqual(approvals, ['find_symbol', 'read_file', 'edit_file', 'powershell']);
    // Brain MCP event logged to brain-events.jsonl.
    const brainLog = fs.readFileSync(path.join(storageDir, 'brain-events.jsonl'), 'utf8');
    assert.match(brainLog, /"agent":"jcode","mode":"mcp"/);
    assert.match(brainLog, /"status":"retrieved"/);
    // FileEditTracker ran and fileEdit content landed on chat/toolCallComplete.
    assert.ok(editTrackerCalls.some((c) => c[0] === 'take' && c[1].endsWith('calc.py')));
    const editComplete = events.find(
      (e) => e.kind === 'action' && e.action.type === 'chat/toolCallComplete' && e.action.result?.content?.some((c) => c.type === 'fileEdit'),
    );
    assert.ok(editComplete, 'Expected ToolResultFileEditContent on chat/toolCallComplete');
    // Token usage reported.
    const usageEv = events.filter((e) => e.kind === 'action' && e.action.type === 'chat/usage').at(-1);
    assert.ok(usageEv && usageEv.action.usage.inputTokens >= 120 && usageEv.action.usage.outputTokens >= 18, 'Unexpected usage: ' + JSON.stringify(usageEv));
    assert.ok(providerDataUpdates.length >= 1);

    await provider.shutdown();
    provider.dispose();
    provider = undefined;

    // Simulate full restart with a brand new provider instance.
    const discovered = [];
    provider2 = createProvider({
      Emitter: makeEmitter(),
      observableValue: (_, value) => ({ value, get() { return this.value; }, set(v) { this.value = v; } }),
      resolveAgentChatContext: (ctx) => ({ owner: { get: () => ctx } }),
      userDataPath: userData,
      isFolderTrusted: () => true,
    });
    provider2.onDidDiscoverChats((items) => discovered.push(...items));
    provider2.setKnownSessionsFilter(async () => new Set());
    await provider2.startChatDiscovery();
    assert.equal(discovered.length, 1);
    assert.equal(discovered[0].summary, 'Fix compute_price');

    const latestData = providerDataUpdates.at(-1).providerData;
    await provider2.materializeChat('chat-1', 'session-1', latestData);
    const meta = await provider2.getChatMetadata('chat-1', 'session-1', latestData);
    assert.equal(meta.summary, 'Fix compute_price');
    const restoredTurns = await provider2.chats.getMessages('chat-1', 'session-1');
    assert.equal(restoredTurns.length, 1);
    assert.ok(restoredTurns[0].responseParts.some((p) => p.kind === 'toolCall' && p.toolCall.toolName === 'edit_file'));
    assert.ok(restoredTurns[0].responseParts.some((p) => p.kind === 'markdown' && p.content.includes('x * 0.9')));

    // Clean dispose removes persisted session metadata.
    await provider2.chats.disposeChat('chat-1', 'session-1');
    assert.deepEqual(await provider2.chats.getMessages('chat-1', 'session-1'), []);
  } finally {
    runtime.open = origOpen;
    await provider?.shutdown().catch(() => {});
    provider?.dispose();
    await provider2?.shutdown().catch(() => {});
    provider2?.dispose();
    bridge.dispose();
    await srv.close();
    fs.rmSync(userData, { recursive: true, force: true, maxRetries: 4 });
    fs.rmSync(path.dirname(project), { recursive: true, force: true, maxRetries: 4 });
  }
});

test('c-41 Native Agents enforces permission denial, Workspace Trust, and cancels running PowerShell child trees', async () => {
  const userData = tempDir('c41-deny-ud-');
  const project = path.join(tempDir('c41-deny-proj-'), 'repo');
  initGitProject(project, { 'note.txt': 'original\n' });
  const srv = await startSseToolServer((n) => {
    if (n === 1) {
      return sseToolCalls([
        { id: 'c1', name: 'write_file', args: { path: 'note.txt', text: 'mutated' } },
      ]);
    }
    if (n === 2) {
      return sseText('Understood, denied.');
    }
    if (n === 3) {
      return sseToolCalls([
        {
          id: 'c_ps',
          name: 'powershell',
          args: { command: "[IO.File]::WriteAllText((Join-Path $PWD 'ps.pid'), [string]$PID); Start-Sleep -Seconds 25" },
        },
      ]);
    }
    return sseText('Done.');
  });

  const origOpen = runtime.open;
  runtime.open = (opts) => origOpen({ ...opts, dir: runtimeDir, profile: { base: srv.base } });
  const savedKey = process.env.VILAO_API_KEY;
  process.env.VILAO_API_KEY = 'sk-c41-offline-key-12345';

  let trusted = false;
  const bridge = serveBridge({storageDir:userData,profiles:{all:()=>[]},
    getWorkspaceInfo: () => ({active:true,trusted,dirtyFiles:[],exclude:[]})});
  await bridge.ready;
  let provider;
  try {
    provider = createProvider({
      Emitter: makeEmitter(),
      observableValue: (_, value) => ({ value, get() { return this.value; }, set(v) { this.value = v; } }),
      resolveAgentChatContext: (ctx) => ({ owner: { get: () => ctx } }),
      userDataPath: userData,
      isFolderTrusted: () => trusted,
    });
    await provider.chats.createChat('c-trust', 's-trust', { workingDirectories: [makeUri(project)] });
    await assert.rejects(
      provider.chats.sendMessage('c-trust', 'edit note', [], [], 't-trust', null, 'local', 's-trust'),
      /Trust this folder/i,
    );
    assert.equal(srv.getCount(), 0);

    // Trust enabled; deny write_file and verify file remains unchanged.
    trusted = true;
    provider.onDidChatProgress((ev) => {
      if (ev.kind === 'pending_confirmation' && ev.state.toolName === 'write_file') {
        queueMicrotask(() => provider.respondToPermissionRequest(ev.state.toolCallId, false));
      }
      if (ev.kind === 'pending_confirmation' && ev.state.toolName === 'powershell') {
        queueMicrotask(() => provider.respondToPermissionRequest(ev.state.toolCallId, true));
      }
    });
    await provider.chats.sendMessage('c-trust', 'try write', [], [], 't-deny', null, 'local', 's-trust');
    assert.equal(fs.readFileSync(path.join(project, 'note.txt'), 'utf8'), 'original\n');

    // Start slow PowerShell command and abort mid-execution; confirm child PID exits.
    const sendPromise = provider.chats.sendMessage('c-trust', 'sleep', [], [], 't-abort', null, 'local', 's-trust');
    const pidFile = path.join(project, 'ps.pid');
    let pid;
    for (let i = 0; i < 120; i++) {
      if (fs.existsSync(pidFile) && fs.statSync(pidFile).size > 0) {
        pid = Number(fs.readFileSync(pidFile, 'utf8'));
        break;
      }
      await new Promise((r) => setTimeout(r, 80));
    }
    assert.ok(pid > 0, 'PowerShell child never started (requests=' + srv.getCount() + ')');
    await provider.chats.abort('c-trust', 's-trust');
    await Promise.race([sendPromise, new Promise((_,reject) => setTimeout(()=>reject(Error('Abort did not settle')), 5000).unref())]);
    let alive = true;
    for (let i = 0; i < 60; i++) {
      try { process.kill(pid, 0); await new Promise((r) => setTimeout(r, 80)); }
      catch { alive = false; break; }
    }
    assert.equal(alive, false, 'PowerShell child survived abort');
  } finally {
    runtime.open = origOpen;
    bridge.dispose();
    if (savedKey === undefined) delete process.env.VILAO_API_KEY;
    else process.env.VILAO_API_KEY = savedKey;
    await provider?.shutdown().catch(() => {});
    provider?.dispose();
    await srv.close();
    fs.rmSync(userData, { recursive: true, force: true, maxRetries: 4 });
    fs.rmSync(path.dirname(project), { recursive: true, force: true, maxRetries: 4 });
  }
});

test('c-41 Native Agents isolates concurrent sessions, streams incremental deltas, validates vision attachments, and preserves history parity', async () => {
  assert.equal(supportsVision('deepseek-v4.1-flash'), false);
  assert.equal(supportsVision('gpt-4o-mini'), true);
  assert.equal(supportsVision('claude-sonnet-4'), true);

  const userData = tempDir('c41-conc-ud-');
  const root = tempDir('c41-conc-proj-');
  const projA = path.join(root, 'A');
  const projB = path.join(root, 'B');
  initGitProject(projA, { 'a.txt': 'from-A\n' });
  initGitProject(projB, { 'b.txt': 'from-B\n' });

  const storageDir = path.join(userData, 'User', 'globalStorage', 'crystal.crystal-foundation');
  fs.mkdirSync(storageDir, { recursive: true });
  const bridge = serveBridge({
    getWorkspaceInfo: () => ({active:true, trusted:true, dirtyFiles:[], exclude:[]}),
    storageDir,
    profiles: {
      all: () => [
        { id: 'v', name: 'V', base: 'https://api.example.test/v1', models: ['deepseek-v4.1-flash', 'gpt-4o'] },
      ],
      credential: async () => 'sk-c41-vision-secret-1234',
    },
  });
  await bridge.ready;

  const events = [];
  const origOpen = runtime.open;
  let capturedImages = [];
  let streamCall = 0;
  runtime.open = async (opts) => ({
    id: 'session_stream_' + (++streamCall),
    history: [
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: '' },
      { role: 'assistant', content: 'alpha beta' },
    ],
    async send(_prompt, images, emit) {
      capturedImages = images;
      emit({ type: 'text_delta', text: 'alpha ', messageId: 'm1' });
      await new Promise((r) => setTimeout(r, 35));
      emit({ type: 'text_delta', text: 'beta', messageId: 'm1' });
      emit({ type: 'token_usage', input: 10, output: 5 });
      return new Turn().summary([]);
    },
    async close() {},
  });

  const provider = createProvider({
    Emitter: makeEmitter(),
    observableValue: (_, value) => ({ value, get() { return this.value; }, set(v) { this.value = v; } }),
    resolveAgentChatContext: (ctx) => ({ owner: { get: () => ctx } }),
    userDataPath: userData,
    isFolderTrusted: () => true,
  });
  provider.onDidChatProgress((ev) => events.push(ev));

  try {
    await provider.chats.createChat('ca', 'sa', { workingDirectories: [makeUri(projA)] });
    await provider.chats.createChat('cb', 'sb', { workingDirectories: [makeUri(projB)] });

    // Reject image attachment on text-only model before spawning engine.
    const tinyPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    await provider.chats.changeModel('ca', { id: 'v::deepseek-v4.1-flash' }, 'sa');
    await assert.rejects(
      provider.chats.sendMessage(
        'ca', 'describe', [], [{ type: 'embeddedResource', contentType: 'image/png', data: tinyPng }], 't-no-vis', null, 'local', 'sa',
      ),
      /does not support image attachments/i,
    );
    assert.equal(streamCall, 0);

    // Accept valid PNG on vision model and verify real-time chat/delta streaming.
    await provider.chats.changeModel('ca', { id: 'v::gpt-4o' }, 'sa');
    await assert.rejects(provider.chats.sendMessage('ca','describe',[],[{type:'embeddedResource',contentType:'image/png',
      data:Buffer.from('89504e470d0a1a0a0000000d49484452','hex').toString('base64')}],'broken',null,'local','sa'), /image/);
    assert.equal(streamCall,0);
    await provider.chats.sendMessage(
      'ca', 'describe', [], [{ type: 'embeddedResource', contentType: 'image/png', data: tinyPng }], 't-vis', null, 'local', 'sa',
    );
    assert.equal(capturedImages.length, 1);
    assert.equal(capturedImages[0][0], 'image/png');
    const types = events.filter((e) => e.resource === 'ca').map((e) => e.action.type);
    assert.ok(types.includes('chat/responsePart'));
    assert.ok(types.includes('chat/delta'), 'Expected incremental chat/delta for timed stream');
    assert.ok(types.includes('chat/usage'));
    assert.ok(types.includes('chat/turnComplete'));

    // Run session B concurrently/independently and verify zero turn cross-contamination.
    await provider.chats.changeModel('cb', { id: 'v::gpt-4o' }, 'sb');
    await provider.chats.sendMessage('cb', 'other', [], [], 't-b', null, 'local', 'sb');
    assert.equal((await provider.chats.getMessages('ca', 'sa')).length, 1);
    assert.equal((await provider.chats.getMessages('cb', 'sb')).length, 1);
    assert.equal((await provider.chats.getMessages('ca', 'sa'))[0].message.text, 'describe');
    assert.equal((await provider.chats.getMessages('cb', 'sb'))[0].message.text, 'other');
    const liveMd = (await provider.chats.getMessages('ca', 'sa'))[0].responseParts
      .filter((p) => p.kind === 'markdown')
      .map((p) => p.content)
      .join('');
    assert.equal(liveMd, 'alpha beta');
  } finally {
    runtime.open = origOpen;
    await provider.shutdown().catch(() => {});
    provider.dispose();
    bridge.dispose();
    fs.rmSync(userData, { recursive: true, force: true, maxRetries: 4 });
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 4 });
  }
});

test('c-41 runtime.cjs filters empty tool-only assistant history rows to match live streamed text hash', async () => {
  const userData = tempDir('c41-hist-');
  const html = fs.readFileSync(path.join(ext, 'jcode/chat.html'), 'utf8');
  assert.ok(html.includes("if (r.role === 'assistant' && !r.content) continue;"));
  const runtimeSrc = fs.readFileSync(path.join(ext, 'jcode/runtime.cjs'), 'utf8');
  assert.ok(runtimeSrc.includes("r.role === 'assistant' && String(r.content ?? '').length > 0"));

  // Verify live streamed text and restored history produce identical SHA-256 hash.
  const b = await require('./playwright-support.cjs').chromium.launch();
  try {
    const p1 = await b.newPage();
    await p1.evaluate(() => { window.acquireVsCodeApi = () => ({ postMessage: () => {} }); });
    await p1.setContent(html.replaceAll('%nonce%', 'YWJjZGVmZ2g='));
    await p1.evaluate(() => {
      window.postMessage({ type: 'user', text: 'run' });
      window.postMessage({ type: 'text_delta', text: 'Checking file.' });
      window.postMessage({ type: 'tool_start', name: 'read_file', call: 'c1' });
      window.postMessage({ type: 'tool_done', name: 'read_file', call: 'c1', failed: false });
      window.postMessage({ type: 'text_delta', text: 'Done!' });
    });
    await p1.waitForTimeout(40);
    const liveHash = createHash('sha256')
      .update((await p1.locator('article.assistant').allTextContents()).join('\n'))
      .digest('hex');

    const p2 = await b.newPage();
    await p2.evaluate(() => { window.acquireVsCodeApi = () => ({ postMessage: () => {} }); });
    await p2.setContent(html.replaceAll('%nonce%', 'YWJjZGVmZ2g='));
    await p2.evaluate(() => {
      window.postMessage({
        type: 'history',
        rows: [
          { role: 'user', content: 'run' },
          { role: 'assistant', content: 'Checking file.' },
          { role: 'assistant', content: '' },
          { role: 'assistant', content: 'Done!' },
        ],
      });
    });
    const restoredHash = createHash('sha256')
      .update((await p2.locator('article.assistant').allTextContents()).join('\n'))
      .digest('hex');
    assert.equal(restoredHash, liveHash);
  } finally {
    await b.close();
    fs.rmSync(userData, { recursive: true, force: true, maxRetries: 4 });
  }
});

test('c-42 paired Git probe: two real SDK processes, identical tool IDs, deny A and grant B, isolated context and usage', {timeout:45000}, async t=>{
  const userDataPath=tempDir('pair42-');
  const server=await startSseToolServer((n,body)=>{
    const last=body.messages.at(-1);
    if(last.role==='user')return sseToolCalls([{id:'same-id',name:'read_file',args:{path:'note.txt'}}]).concat(
      [{id:'chatcmpl-t',object:'chat.completion.chunk',choices:[],usage:{prompt_tokens:101,completion_tokens:9,total_tokens:110}}]);
    return sseText('finished',{prompt_tokens:101,completion_tokens:9,total_tokens:110});
  });
  const open=runtime.open;
  const homes=new Set();
  t.mock.method(runtime,'open',opts=>{
    homes.add(opts.home);
    return open({...opts,dir:runtimeDir,profile:{base:server.base}});
  });
  const p=createProvider({Emitter:makeEmitter(),observableValue:(_,v)=>({get:()=>v,set:x=>v=x}),
    resolveAgentChatContext:c=>({owner:{get:()=>c}}),userDataPath,isFolderTrusted:()=>true});
  const bridges=[],pending=[];
  t.after(async()=>{
    await p.shutdown();p.dispose();bridges.forEach(x=>x.dispose());await server.close();
    fs.rmSync(userDataPath,{recursive:true,force:true,maxRetries:4});
  });
  p.onDidChatProgress(e=>{if(e.kind==='pending_confirmation')pending.push(e)});
  for(const name of ['A','B']){
    const root=path.join(userDataPath,name);
    initGitProject(root,{'note.txt':'private-'+name});
    const b=serveBridge({storageDir:userDataPath,profiles:{all:()=>[{id:'vilao-env',base:'https://offline.invalid/v1',models:['deepseek-v4.1-flash']}],credential:async()=>'local-pair-test'},
      getWorkspaceInfo:r=>({active:r===root,trusted:true,dirtyFiles:[],exclude:[]})});
    bridges.push(b);await b.ready;
    await p.chats.createChat(name,'s'+name,{workingDirectories:[makeUri(root)]});
  }
  const send=(name,attachments=[])=>p.chats.sendMessage(name,name==='A'?'orchid42':'lemon93',[],attachments,'t'+name,null,'local','s'+name);
  await assert.rejects(send('A',[{type:'simple',modelRepresentation:'password=FAKE_AUDIT_42'}]));
  assert.equal(homes.size,0);assert.equal(server.getCount(),0);
  const done=Promise.all([send('A'),send('B')]);
  for(let i=0;i<400&&pending.length<2;i++)await new Promise(r=>setTimeout(r,50));
  assert.equal(pending.length,2);assert.equal(homes.size,2);
  const key=name=>pending.find(e=>e.chat===name).state.toolCallId;
  assert.notEqual(key('A'),key('B'));
  p.respondToPermissionRequest(key('A'),false);
  p.respondToPermissionRequest(key('A'),true);
  p.respondToPermissionRequest(key('B'),true);
  await done;
  assert.equal(server.getCount(),4);
  for(const name of ['A','B']){
    const turn=(await p.chats.getMessages(name,'s'+name))[0];
    assert.equal(turn.state,name==='A'?'error':'complete');
    assert.equal(turn.usage.inputTokens,202);assert.equal(turn.usage.outputTokens,18);
    const marker=name==='A'?'orchid42':'lemon93';
    const frames=server.requests.map(x=>JSON.stringify(x.messages)).filter(x=>x.includes(marker));
    assert.equal(frames.length,2);
    for(const frame of frames){
      assert.equal(frame.split(marker).length,2);
      assert(!frame.includes(name==='A'?'lemon93':'orchid42'));
      assert(!frame.includes('private-A')&&!frame.includes('FAKE_AUDIT_42'));
    }
    assert.equal(frames[1].includes('private-B'),name==='B');
  }
});
