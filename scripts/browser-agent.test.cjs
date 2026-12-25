'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path'),
  fs = require('node:fs'),
  http = require('node:http');
const { spawn } = require('node:child_process');
const { once, EventEmitter } = require('node:events');
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { protocol, controller, validate } = require(path.join(ext, 'browser-tools.cjs'));
const { configure, grantFor, pinnedLauncher } = require(path.join(ext, 'browser-agents.cjs'));
const { serve } = require(path.join(ext, 'brain/mcp.cjs'));
test('pinnedLauncher maps package-c-7 and higher stages to package-c-6', () => {
  const tail = '/resources/app/extensions/crystal-foundation/browser-agents.cjs';
  for (const stage of ['c-7', 'c-19', 'c-20', 'c-39']) {
    assert.equal(pinnedLauncher('D:\\Crystal\\.crystal-local\\m7\\package-' + stage + tail.replaceAll('/', '\\')),
      'D:\\Crystal\\.crystal-local\\m7\\package-c-6' + tail.replaceAll('/', '\\'));
    assert.equal(pinnedLauncher('/lab/package-' + stage + tail), '/lab/package-c-6' + tail);
  }
  for (const unchanged of [
    'D:\\Crystal\\.crystal-local\\m7\\package-c-5' + tail.replaceAll('/', '\\'),
    'D:\\Crystal\\.crystal-local\\m7\\package-c-6' + tail.replaceAll('/', '\\'),
    'D:\\Crystal\\extensions\\crystal-foundation\\browser-agents.cjs',
  ]) {
    assert.equal(pinnedLauncher(unchanged), unchanged);
  }
});
test('Only fixed browser tools and bounded arguments are accepted', () => {
  for (const url of [
    'file:///C:/test',
    'javascript:alert(1)',
    'mailto:user',
    'https://me:key@example.com',
    'https://example.org/?token=123456789',
    'data:text/html,test',
  ])
    assert.throws(() => validate('open_url', { url }));
  for (const [name, args] of [
    ['click', { ref: 0 }],
    ['click', { ref: 1, code: 'invalid' }],
    ['evaluate', {}],
    ['scroll', { direction: 'no' }],
  ])
    assert.throws(() => validate(name, args));
});
test('Declined actions cannot open a tab or access another tab', async () => {
  let opened = false;
  const bridge = controller({
    open: () => {
      opened = true;
    },
    approve: async () => false,
    allowed: () => true,
  });
  await assert.rejects(bridge.run('open_url', { url: 'https://example.org' }));
  await assert.rejects(bridge.run('read_page', {}));
  assert.equal(opened, false);
});
function temp(t) {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'crystal-browser-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  return fs.realpathSync.native(dir);
}
// Chromium's headless-only executable. Pipe transport, no exposed debugging port.
async function chromium(t, url) {
  const shell = path.join(
    process.env.LOCALAPPDATA,
    'ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe',
  );
  const proc = spawn(
    shell,
    [
      '--remote-debugging-pipe',
      '--user-data-dir=' + temp(t),
      '--no-first-run',
      '--disable-background-networking',
      url,
    ],
    { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
  );
  t.after(async () => {
    if (proc.exitCode === null) {
      const done = once(proc, 'exit');
      proc.kill();
      await done;
    }
  });
  const bus = new EventEmitter();
  let buffer = '';
  proc.stdio[4].setEncoding('utf8').on('data', (chunk) => {
    const lines = (buffer + chunk).split('\0');
    buffer = lines.pop();
    for (const line of lines) bus.emit('msg', JSON.parse(line));
  });
  const session = {
    onDidReceiveMessage: (fn) => bus.on('msg', fn),
    onDidClose: (fn) => proc.on('exit', fn),
    sendMessage: async (msg) => proc.stdio[3].write(JSON.stringify(msg) + '\0'),
    close: async () => {},
  };
  return { url, startCDPSession: async () => session };
}
for (const agent of ['claude', 'antigravity'])
  test(agent + ' project MCP stdio → headless CDP → revoke', { timeout: 25000 }, async (t) => {
    const cleanup = [];
    t.after(async () => {
      for (const fn of cleanup.reverse()) await fn();
    });
    t = { after: (fn) => cleanup.push(fn) };
    const root = temp(t),
      storage = temp(t);
    const settings = path.join(root, agent === 'claude' ? '.mcp.json' : '.agents/mcp_config.json');
    fs.mkdirSync(path.dirname(settings), { recursive: true });
    const existing = { mcpServers: { other: { command: 'other' } } };
    fs.writeFileSync(settings, JSON.stringify(existing));
    configure(storage, root, agent, true);
    const grant = grantFor(storage, root, agent);
    assert.equal(grantFor(storage.replace(/^[A-Z]/,x=>x.toLowerCase()),root,agent).key,grant.key);
    assert.throws(() => configure(storage, root, agent, true));
    const web = http.createServer((req, res) => {
      res.setHeader('content-type', 'text/html');
      res.end(
        '<h1>Fixture</h1><input type="search" placeholder="Search"><input type="password" value="NEVER_RETURN"><button onclick="document.querySelector(\'h1\').textContent=document.querySelector(\'input\').value">Apply</button><a href="mailto:skip">Skip</a>',
      );
    });
    web.listen(0, '127.0.0.1');
    await once(web, 'listening');
    t.after(() => web.close());
    const url = 'http://127.0.0.1:' + web.address().port + '/';
    const loaded = once(web, 'request');
    const bridge = controller({
      open: async (value) => {
        const tab = await chromium(t, value);
        await loaded;
        return tab;
      },
      approve: async () => true,
      allowed: () => grantFor(storage, root, agent).key === grant.key,
    });
    const client = spawn(grant.launch.command, grant.launch.args, { windowsHide: true, cwd: root });
    t.after(() => client.kill());
    await new Promise(resolve=>setTimeout(resolve,700));
    assert.equal(client.exitCode,null);
    const listener = serve(grant.key, bridge.run, protocol);
    t.after(() => {
      listener.dispose();
      bridge.dispose();
    });
    await once(listener.server, 'listening');
    const lines = require('node:readline').createInterface({ input: client.stdout });
    let id = 0;
    async function rpc(method, params) {
      const response = once(lines, 'line');
      client.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, id: ++id, params }) + '\n');
      const msg = JSON.parse((await response)[0]);
      assert.equal(msg.id, id);
      assert.ok(msg.result);
      return msg.result;
    }
    async function call(name, args = {}) {
      const result = await rpc('tools/call', { name, arguments: args });
      assert.ok(!result.isError, name);
      return JSON.parse(result.content[0].text);
    }
    assert.equal((await rpc('initialize', {})).serverInfo.name, 'crystal-browser');
    assert.equal((await rpc('tools/list', {})).tools.length, 5);
    await call('open_url', { url });
    const view = (await call('read_page')).untrustedPage;
    assert.match(view.text, /Fixture/);
    assert.doesNotMatch(JSON.stringify(view), /NEVER_RETURN/);
    assert.equal(view.controls.length, 2);
    await call('fill', { ref: 1, text: 'New result' });
    await call('read_page');
    await call('click', { ref: 2 });
    assert.match((await call('read_page')).untrustedPage.text, /New result/);
    await call('scroll', { direction: 'down' });
    configure(storage, root, agent, false);
    assert.deepEqual(JSON.parse(fs.readFileSync(settings)), existing);
    assert.equal((await rpc('tools/call', { name: 'read_page', arguments: {} })).isError, true);
  });
