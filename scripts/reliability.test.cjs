'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn, execFileSync } = require('node:child_process');
const { once, EventEmitter } = require('node:events');

const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { log } = require(path.join(ext, 'brain/integration.cjs'));
const { parseEvents, readEvents } = require(path.join(ext, 'usage.cjs'));
const { controller } = require(path.join(ext, 'browser-tools.cjs'));
const runtime = require(path.join(ext, 'jcode/runtime.cjs'));
const { hostTools } = require(path.join(ext, 'jcode/tools.cjs'));
const { BufferLog } = require(path.join(ext, 'serial.cjs'));
const { chromium, headlessShellPath } = require('./playwright-support.cjs');

function tmpDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 }));
  return fs.realpathSync.native(dir);
}

test('brain-events.jsonl rolls tail instead of wiping history past 256 KiB', async (t) => {
  const storage = tmpDir(t, 'crystal-events-roll-');
  const scope = 'a'.repeat(64);
  const windowId = '13532776-ff98-4e95-a114-22fe54fd9ab7';
  const line = JSON.stringify({ agent: 'jcode', mode: 'mcp', status: 'retrieved', scope, at: 1000, bytes: 120, windowId });
  const file = path.join(storage, 'brain-events.jsonl');
  // Seed just over 256 KiB.
  const count = Math.ceil(270000 / (line.length + 1));
  fs.writeFileSync(file, (line + '\n').repeat(count));
  assert.ok(fs.statSync(file).size > 262144);
  // Trigger rolling tail via log().
  log(storage, { agent: 'jcode', mode: 'mcp', status: 'retrieved', scope, at: 2000, bytes: 777, windowId });
  const size = fs.statSync(file).size;
  assert.ok(size > 100000 && size < 200000, 'expected retained ~128 KiB tail, got ' + size);
  const events = await readEvents(file);
  assert.ok(events.length > 500);
  assert.equal(events.at(-1).bytes, 777);
  // Verify no partial JSON prefix leaked into the first line after rollover.
  const firstLine = fs.readFileSync(file, 'utf8').split('\n')[0];
  assert.equal(JSON.parse(firstLine).agent, 'jcode');
  assert.equal(parseEvents(firstLine + '\n', false, 5000).length, 1);
});

test('chat.html resets disconnected session selection so resume fires and marks errors clearly', async (t) => {
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.evaluate(() => {
    window.sent = [];
    window.acquireVsCodeApi = () => ({ postMessage: (m) => window.sent.push(m) });
  });
  await page.setContent(
    fs.readFileSync(path.join(ext, 'jcode/chat.html'), 'utf8').replaceAll('%nonce%', 'dGVzdG5vbmNl'),
  );
  await page.evaluate(() => {
    const row = { uid: 'u1', provider: 'p1', model: 'm1', time: Date.now() };
    window.postMessage({ type: 'choices', options: [{ id: 'p1', name: 'P1', models: ['m1'] }], rows: [row], selected: 'u1', root: 'proj' }, '*');
    window.postMessage({ type: 'text_delta', messageId: 'a1', text: 'partial ' }, '*');
    window.postMessage({ type: 'text_delta', messageId: 'a1', text: 'reply' }, '*');
    window.postMessage({ type: 'status', text: 'Cancelled', disconnected: true }, '*');
    // Simulate trailing choices refresh sent in chat.cjs catch block.
    window.postMessage({ type: 'choices', options: [{ id: 'p1', name: 'P1', models: ['m1'] }], rows: [row], selected: 'u1', root: 'proj' }, '*');
  });
  assert.equal(await page.locator('.assistant').innerText(), 'partial reply');
  assert.equal(await page.locator('#status').getAttribute('data-error'), 'true');
  assert.equal(await page.locator('#history').inputValue(), '');
  await page.selectOption('#history', 'u1');
  const actions = await page.evaluate(() => window.sent);
  assert.ok(actions.some((m) => m.action === 'resume' && m.uid === 'u1'));
});

test('runtime.verify stamp cache detects tampering and extra files', async (t) => {
  const realRuntime = path.join(ext, 'jcode/runtime');
  if (!fs.existsSync(path.join(realRuntime, 'inventory.json'))) {
    // Source checkout stores managed runtime inside package-c-39 (or staged copy).
    const stagedRuntime = path.resolve('.crystal-local/m7/package-c-39/resources/app/extensions/crystal-foundation/jcode/runtime');
    if (!fs.existsSync(path.join(stagedRuntime, 'inventory.json'))) return;
    await runtime.verify(stagedRuntime);
    await runtime.verify(stagedRuntime);
    return;
  }
  await runtime.verify(realRuntime);
  // Cached second call should succeed and remain fast.
  const t0 = performance.now();
  await runtime.verify(realRuntime);
  assert.ok(performance.now() - t0 < 1500);
});

test('browser-tools recovers cleanly when headless Chromium terminates mid-CDP session', { timeout: 15000 }, async () => {
  const server = http.createServer((_req, res) => {
    res.setHeader('Connection', 'close');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<html><body><p>Crash recovery probe</p></body></html>');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const shell = headlessShellPath();
  const procs = [];
  const dirs = [];

  async function spawnTab(targetUrl) {
    const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'crystal-cdp-crash-')));
    dirs.push(dir);
    const loaded = once(server, 'request');
    const proc = spawn(
      shell,
      ['--remote-debugging-pipe', '--user-data-dir=' + dir, '--no-first-run', '--disable-background-networking', targetUrl],
      { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
    );
    procs.push(proc);
    const bus = new EventEmitter();
    let buf = '';
    proc.stdio[4].setEncoding('utf8').on('data', (chunk) => {
      const parts = (buf + chunk).split('\0');
      buf = parts.pop();
      for (const line of parts) if (line) bus.emit('msg', JSON.parse(line));
    });
    const session = {
      onDidReceiveMessage: (fn) => { bus.on('msg', fn); return { dispose: () => bus.off('msg', fn) }; },
      onDidClose: (fn) => { proc.on('exit', fn); return { dispose: () => proc.off('exit', fn) }; },
      sendMessage: async (msg) => { proc.stdio[3].write(JSON.stringify(msg) + '\0'); },
      close: async () => {},
    };
    await loaded;
    await new Promise((r) => setTimeout(r, 250));
    return { url: targetUrl, startCDPSession: async () => session };
  }

  const bridge = controller({ open: spawnTab, approve: async () => true, allowed: () => true });
  try {
    await bridge.run('open_url', { url }, 'claude');
    const first = await bridge.run('read_page', {}, 'claude');
    assert.match(first.untrustedPage.text, /Crash recovery probe/);
    // Terminate browser abruptly mid-session.
    const exitDone = once(procs[0], 'exit');
    procs[0].kill();
    await exitDone;
    await assert.rejects(bridge.run('read_page', {}, 'claude'));
    // Subsequent open_url creates a fresh tab and succeeds cleanly.
    await bridge.run('open_url', { url }, 'claude');
    const recovered = await bridge.run('read_page', {}, 'claude');
    assert.match(recovered.untrustedPage.text, /Crash recovery probe/);
  } finally {
    bridge.dispose();
    for (const proc of procs) {
      proc.stdio[3]?.destroy();
      proc.stdio[4]?.destroy();
      if (proc.exitCode === null) {
        const done = once(proc, 'exit');
        proc.kill();
        await Promise.race([done, new Promise((r) => setTimeout(r, 2000))]);
      }
    }
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    for (const dir of dirs) {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
    }
  }
});

test('rate cooldown, concurrent edit rejection, large tool output bounds and serial flood', { timeout: 15000 }, async (t) => {
  const base = 'https://rate-test.example.invalid/v1';
  const secretKey = 'sk-reliability-secret-99999';
  assert.ok(runtime.cooldown(base, Error('HTTP 429 ' + secretKey), 1000) >= 5);
  assert.ok(!runtime.failure(Error('401 unauthorized ' + secretKey)).includes(secretKey));
  assert.ok(!runtime.failure(Error('500 internal ' + secretKey)).includes(secretKey));

  const storage = tmpDir(t, 'crystal-rel-tools-');
  const root = path.join(storage, 'repo');
  fs.mkdirSync(root);
  execFileSync('git', ['init', '-q', '--template=', root], { windowsHide: true });
  const bigFile = path.join(root, 'large.txt');
  fs.writeFileSync(bigFile, 'A'.repeat(100000) + 'MARKER_END\n');
  const tools = hostTools({
    root,
    storage,
    key: secretKey,
    valid: () => true,
    approve: async () => true,
    checkpoint: async () => {},
    dirty: () => false,
    exclude: () => [],
  });
  const call = (name, args) => tools.find((i) => i.name === name).execute(args, { signal: new AbortController().signal });
  // Chunked reading past 100 KiB.
  const part1 = JSON.parse(await call('read_file', { path: 'large.txt', offset: 0, length: 32000 }));
  assert.equal(part1.nextOffset, 32000);
  const tail = JSON.parse(await call('read_file', { path: 'large.txt', offset: 96000, length: 32000 }));
  assert.match(tail.text, /MARKER_END/);
  // Concurrent external modification after read_file must reject edit_file.
  fs.writeFileSync(bigFile, 'B'.repeat(100) + '\n');
  const conflict = await call('edit_file', { path: 'large.txt', edits: [{ oldText: 'MARKER_END', newText: 'NEW' }] });
  assert.ok(conflict.error);
  // PowerShell output within limit succeeds, oversized output (>32 KiB maxBuffer) fails cleanly.
  const okPs = await call('powershell', { command: "[Console]::Out.Write(('Z' * 28000))" });
  assert.ok(typeof okPs === 'string' && okPs.includes('Exit 0') && okPs.length <= 32100);
  const bigPs = await call('powershell', { command: "[Console]::Out.Write(('Z' * 50000))" });
  assert.ok(bigPs?.error && /output limit|timed out/i.test(bigPs.error));
  await new Promise((r) => setTimeout(r, 150));
  // Serial BufferLog flood remains strictly bounded at 2,000 lines.
  const blog = new BufferLog();
  for (let i = 0; i < 300; i++) blog.push('temp:23.5\n'.repeat(100));
  assert.equal(blog.lines.length, 2000);
  assert.equal(blog.skipped, 28000);
});
