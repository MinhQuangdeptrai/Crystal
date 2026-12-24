module.exports = async ({ cmd, pick, info }) => {
  await cmd('Crystal: Manage Browser Agents');
  await pick('Claude Code');
  return info();
};
