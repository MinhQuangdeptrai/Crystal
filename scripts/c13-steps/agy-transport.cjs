module.exports = async ({ page, app, fs, base, root, path, wait, L, cmd, assert }) => {
  const { once } = require('node:events');
  const { command, args } = JSON.parse(fs.readFileSync(path.join(root, '.agents/mcp_config.json'))).mcpServers
    .crystal_brain;
  const ext = path.resolve('.crystal-local/m7/package-c-13/resources/app/extensions/crystal-foundation');
  assert.equal(fs.realpathSync.native(command), fs.realpathSync.native(process.execPath));
  assert.equal(fs.realpathSync.native(args[0]), fs.realpathSync.native(path.join(ext, 'brain/agent.cjs')));
  assert.equal(args[1], 'mcp');
  assert.equal(args.length, 3);
  assert.equal(
    fs.realpathSync.native(args[2]),
    require(path.join(ext, 'brain/integration.cjs')).descriptor(
      path.join(base, 'ui/User/globalStorage/crystal.crystal-foundation'),
      root,
      'antigravity',
    ),
  );
  const client = require('node:child_process').spawn(command, args, { cwd: root, windowsHide: true });
  try {
    const lines = require('node:readline').createInterface({ input: client.stdout });
    let id = 0;
    async function rpc(method, params = {}) {
      const response = once(lines, 'line', { signal: AbortSignal.timeout(8000) });
      client.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, id: ++id, params }) + '\n');
      const msg = JSON.parse((await response)[0]);
      assert.equal(msg.id, id);
      assert.ok(msg.result && !msg.result.isError, params.name);
      return msg.result;
    }
    const call = async (name) =>
      JSON.parse((await rpc('tools/call', { name, arguments: {} })).content[0].text);
    const at = Date.now();
    await rpc('initialize');
    const tools = (await rpc('tools/list')).tools.map((t) => t.name);
    const cfg = await call('firmware_configuration'),
      libs = await call('installed_libraries'),
      diag = await call('compiler_diagnostics');
    return {
      source: 'independent stdio',
      at,
      tools,
      board: cfg.fqbn,
      library: libs[0],
      diagnostic: diag.diagnostics[0],
    };
  } finally {
    client.kill();
  }
};
