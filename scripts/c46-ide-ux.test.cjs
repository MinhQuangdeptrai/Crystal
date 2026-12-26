'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { chromium } = require('./playwright-support.cjs');

const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { VILAO } = require(path.join(ext, 'jcode/providers.cjs'));
const runtime = require(path.join(ext, 'jcode/runtime.cjs'));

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
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  }
  cp.execFileSync('git', ['init', '-q', '--template=', '-b', 'main'], { cwd: dir, windowsHide: true });
  cp.execFileSync('git', ['add', '--', '.'], { cwd: dir, windowsHide: true });
  cp.execFileSync(
    'git',
    ['-c', 'user.name=T', '-c', 'user.email=t@e.i', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init'],
    { cwd: dir, windowsHide: true },
  );
}

test('c-46 chat.html renders code-block Copy, tables, blockquotes, clickable file refs, tool states, queue, compact, and draft persistence', async (t) => {
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });

  await page.evaluate(() => {
    window.sent = [];
    window.savedState = { draft: 'restored unsent draft' };
    window.copiedText = '';
    window.acquireVsCodeApi = () => ({
      postMessage: (m) => window.sent.push(m),
      getState: () => window.savedState,
      setState: (s) => {
        window.savedState = s;
      },
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (txt) => {
          window.copiedText = txt;
        },
      },
      configurable: true,
    });
  });

  await page.setContent(
    fs.readFileSync(path.join(ext, 'jcode/chat.html'), 'utf8').replaceAll('%nonce%', 'YzQ2bm9uY2U='),
  );

  await page.evaluate(() => {
    window.postMessage({
      type: 'choices',
      options: [{ id: 'p1', name: 'Vilao', models: ['deepseek-v4.1-flash'] }],
      rows: [{ uid: 'u1', provider: 'p1', model: 'deepseek-v4.1-flash', time: Date.now() }],
      selected: 'u1',
      root: 'demo',
    });
    window.postMessage({ type: 'draft', text: '' });
  });

  // Draft restored from webview state when empty draft message arrives.
  assert.equal(await page.locator('#draft').inputValue(), 'restored unsent draft');

  // Render thinking, tool card, markdown table, blockquote, file ref, and fenced code block.
  await page.evaluate(() => {
    const f = '```';
    window.postMessage({ type: 'user', text: 'Inspect app.py' });
    window.postMessage({ type: 'reasoning_delta', text: 'Checking function signature...' });
    window.postMessage({ type: 'tool_start', name: 'read_file', call: 'c1' });
    window.postMessage({ type: 'tool_done', name: 'read_file', call: 'c1', failed: false });
    window.postMessage({
      type: 'text_delta',
      text:
        '> Summary note\n\nSee `src/app.py:42` for the bug.\n\n| File | Status |\n| --- | --- |\n| `src/app.py` | Fixed |\n\n' +
        f +
        'python\n# comment\ndef add(a, b):\n    return a + b\n' +
        f,
    });
    window.postMessage({ type: 'status', text: 'Complete', elapsedMs: 1600 });
    window.postMessage({ type: 'changed', row: { file: 'src/app.py', kind: 'Modified', batch: 'b1' } });
  });

  // Distinct Thinking block & Tool card with done state.
  assert.equal(await page.locator('details.thinking summary').innerText(), 'Thinking');
  assert.equal(await page.locator('.tool').getAttribute('data-state'), 'done');
  assert.match(await page.locator('.tool').innerText(), /read_file · done/);

  // Blockquote, table, and syntax-highlighted comment + Copy button.
  assert.equal(await page.locator('blockquote').innerText(), 'Summary note');
  assert.equal(await page.locator('table.md-table tbody tr').count(), 1);
  assert.equal(await page.locator('pre .comment').innerText(), '# comment');

  await page.locator('button.copy-code').click();
  await page.waitForFunction(() => window.copiedText.includes('def add(a, b):'));
  assert.match(await page.locator('button.copy-code').innerText(), /Copied/);

  // Clickable file reference emits open_file with exact path & line number.
  await page.locator('button.file-ref', { hasText: 'src/app.py:42' }).click();
  const openMsg = await page.evaluate(() => window.sent.find((m) => m.action === 'open_file'));
  assert.deepEqual(openMsg, { action: 'open_file', path: 'src/app.py', line: 42 });

  // Open button in #changes emits open_changed.
  await page.locator('#changes button', { hasText: 'Open' }).click();
  const openChanged = await page.evaluate(() => window.sent.find((m) => m.action === 'open_changed'));
  assert.deepEqual(openChanged, { action: 'open_changed', batch: 'b1', file: 'src/app.py' });

  // Elapsed time displayed in status & sibling msg-meta (outside article.assistant).
  assert.match(await page.locator('#status').innerText(), /Complete · 1\.6s/);
  assert.match(await page.locator('.msg-meta').last().innerText(), /1\.6s/);

  // Compact button enabled on active session and posts compact action.
  assert.equal(await page.locator('#compact').isDisabled(), false);
  await page.locator('#compact').click();
  assert.ok(await page.evaluate(() => window.sent.some((m) => m.action === 'compact')));

  // Queue button shown while busy and posts queue action.
  await page.evaluate(() => window.postMessage({ type: 'busy', value: true }));
  await page.fill('#draft', 'also run tests');
  assert.equal(await page.locator('#queue').isHidden(), false);
  await page.locator('#queue').click();
  const queueMsg = await page.evaluate(() => window.sent.find((m) => m.action === 'queue'));
  assert.deepEqual(queueMsg, { action: 'queue', text: 'also run tests' });
});

test('c-46 chat.cjs enforces safe open_file boundaries, queues mid-turn soft interrupts, and runs Jcode compact()', async (t) => {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'c46-chat-')));
  const wsDir = path.join(root, 'ws');
  const storageDir = path.join(root, 'storage');
  const globalStorageDir = path.join(root, 'global');
  initGit(wsDir, { 'src/app.py': 'x = 1\ny = 2\nz = 3\n' });
  fs.writeFileSync(path.join(root, 'outside.txt'), 'secret-outside\n');
  fs.mkdirSync(storageDir, { recursive: true });
  fs.mkdirSync(globalStorageDir, { recursive: true });
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 4 }));

  const openedDocs = [];
  const queuedTexts = [];
  let compactedCount = 0;
  let releaseTurn;

  t.mock.method(runtime, 'open', async ({ id }) => ({
    id: id || 'session_c46',
    history: [],
    send: async (_text, _images, emit) => {
      await new Promise((r) => {
        releaseTurn = r;
      });
      emit({ type: 'text_delta', text: 'done' });
      return 'Complete';
    },
    queue: async (text) => {
      queuedTexts.push(text);
    },
    compact: async () => {
      compactedCount++;
      return { message: 'Compacted 4 messages into summary', history: [] };
    },
    close: async () => {},
    cancel: async () => {
      releaseTurn?.();
    },
  }));

  const Module = require('node:module');
  let activePanel;
  const fakeVscode = {
    ViewColumn: { Active: 1, Beside: 2, One: 1 },
    Position: class {
      constructor(line, char) {
        this.line = line;
        this.character = char;
      }
    },
    Range: class {
      constructor(start, end) {
        this.start = start;
        this.end = end;
      }
    },
    Uri: { file: makeUri },
    env: { remoteName: undefined },
    commands: { registerCommand: () => ({ dispose() {} }), executeCommand: async () => {} },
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
      showTextDocument: async (uri, opts) => {
        openedDocs.push({ fsPath: uri.fsPath, line: opts?.selection?.start?.line });
      },
      createWebviewPanel: () => {
        const posted = [];
        let onMsg, onDisp;
        activePanel = {
          visible: true,
          active: true,
          viewColumn: 1,
          posted,
          webview: {
            html: '',
            postMessage: (m) => {
              posted.push(m);
              return Promise.resolve(true);
            },
            onDidReceiveMessage: (fn) => {
              onMsg = fn;
              return { dispose() {} };
            },
          },
          onDidChangeViewState: () => ({ dispose() {} }),
          onDidDispose: (fn) => {
            onDisp = fn;
            return { dispose() {} };
          },
          dispose: () => onDisp?.(),
          emit: (m) => onMsg?.(m),
        };
        return activePanel;
      },
    },
  };

  const origLoad = Module._load;
  Module._load = function (request) {
    if (request === 'vscode') return fakeVscode;
    return origLoad.apply(this, arguments);
  };
  const chatModPath = path.join(ext, 'jcode/chat.cjs');
  delete require.cache[require.resolve(chatModPath)];
  let chatApi;
  try {
    const gState = new Map([
      ['crystal.jcode.profiles.v1', [{ id: 'p1', name: 'Vilao', base: VILAO, models: ['deepseek-v4.1-flash'] }]],
    ]);
    const wState = new Map();
    const secrets = new Map([['crystal.provider.p1', 'sk-c46-test-only-999999']]);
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
      secrets: { get: async (k) => secrets.get(k), store: async () => {}, delete: async () => {} },
    };
    chatApi = require(chatModPath).install(context, { queryJcode: async () => ({ items: [] }) }, undefined, async () => {});
  } finally {
    Module._load = origLoad;
  }
  t.after(() => chatApi.close());

  await chatApi.chat('', 1);
  await activePanel.emit({ action: 'ready' });

  // 1. Valid workspace file opens at requested line (0-indexed 2 for line 3); traversal is blocked.
  await activePanel.emit({ action: 'open_file', path: 'src/app.py', line: 3 });
  assert.equal(openedDocs.length, 1);
  assert.equal(openedDocs[0].line, 2);
  await activePanel.emit({ action: 'open_file', path: '../outside.txt', line: 1 });
  assert.equal(openedDocs.length, 1, 'Path traversal outside workspace must be rejected');

  // 2. Mid-turn queue (softInterrupt) works while busy and rejects credentials.
  const turnPromise = activePanel.emit({
    action: 'send',
    text: 'work on app',
    provider: 'p1',
    model: 'deepseek-v4.1-flash',
  });
  while (!releaseTurn) await new Promise((r) => setTimeout(r, 15));
  await activePanel.emit({ action: 'queue', text: 'password=LEAK_SHOULD_BLOCK' });
  assert.equal(queuedTexts.length, 0);
  await activePanel.emit({ action: 'queue', text: 'add unit tests too' });
  assert.deepEqual(queuedTexts, ['add unit tests too']);
  releaseTurn();
  await turnPromise;
  assert.ok(
    activePanel.posted.some((m) => m.type === 'status' && m.text === 'Complete' && Number.isFinite(m.elapsedMs)),
    'Completed turn must report elapsedMs',
  );

  // 3. Compact invokes engine.compact() when idle.
  await activePanel.emit({ action: 'compact' });
  assert.equal(compactedCount, 1);
  assert.ok(activePanel.posted.some((m) => m.type === 'status' && /Compacted/.test(m.text)));
});
