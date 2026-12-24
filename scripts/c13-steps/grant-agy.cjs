module.exports = async ({ wait, cmd, pick, info, root, assert, fs, path }) => {
  for (let i = 0; i < 360 && !fs.existsSync(path.join(root, '.mcp.json')); i++) await wait(500);
  assert.ok(fs.existsSync(path.join(root, '.mcp.json')));
  await cmd('Crystal Brain: Configure Agent Context');
  await pick('Antigravity');
  await pick('Embedded MCP + Brain');
  return info();
};
