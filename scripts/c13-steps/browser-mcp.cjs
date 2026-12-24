module.exports = async ({ app, wait, click, root, assert, fs, path }) => {
  const { once } = require('node:events');
  const { server, hits } = require('../m7-browser.cjs').previewServer();
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/preview';
  const { command, args } = JSON.parse(fs.readFileSync(path.join(root, '.mcp.json'))).mcpServers
    .crystal_browser;
  assert.equal(
    fs.realpathSync.native(command),
    fs.realpathSync.native(path.join(process.env.ProgramFiles, 'nodejs/node.exe')),
  );
  assert.equal(
    args[0],
    fs.realpathSync.native(
      path.resolve(
        '.crystal-local/m7/package-c-13/resources/app/extensions/crystal-foundation/browser-agents.cjs',
      ),
    ),
  );
  assert.equal(args[1], 'stdio');
  const client = require('node:child_process').spawn(command, args, { cwd: root, windowsHide: true });
  try {
    const lines = require('node:readline').createInterface({ input: client.stdout });
    let id = 0;
    async function rpc(method, params = {}) {
      const response = once(lines, 'line', { signal: AbortSignal.timeout(180000) });
      client.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, id: ++id, params }) + '\n');
      const msg = JSON.parse((await response)[0]);
      assert.equal(msg.id, id);
      assert.ok(msg.result && !msg.result.isError, params.name);
      return msg.result;
    }
    const call = async (name, args = {}) =>
      JSON.parse((await rpc('tools/call', { name, arguments: args })).content[0].text);
    await rpc('initialize');
    const tools = (await rpc('tools/list')).tools.map((t) => t.name);
    await call('open_url', { url });
    await wait(600);
    const data = (await call('read_page')).untrustedPage;
    assert.match(data.text, /Crystal preview fixture/);
    await call('click', { ref: 1 });
    await wait(900);
    assert.ok(hits.get('/details'));
    return { tools, read: true, hits: [...hits] };
  } finally {
    client.kill();
    server.closeAllConnections();
    server.close();
  }
};
