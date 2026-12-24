module.exports = async ({ cmd, pick, info }) => {
  await cmd('Crystal Brain: Configure Agent Context');
  await pick('Claude Code');
  await pick('Embedded MCP + Brain');
  return info();
};
