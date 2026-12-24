module.exports = async ({ page, wait, cmd, info, size }) => {
  const vendor = 'antigravity';
  const { get, state } = require('../m3-live.cjs');
  await cmd(vendor === 'claude' ? 'Claude Code: Open in New Tab' : 'Crystal: Open Antigravity');
  await wait(1600);
  await cmd('Antigravity: New Conversation');
  await wait(1500);
  const { f, box, fresh } = await get(page, vendor);
  await wait(1000);
  const s = await state(page, vendor);
  return {
    busy: s.busy,
    pending: s.pending,
    draft: s.draft,
    login: /sign in to|log in to/i.test(s.text),
    size: s.text.length,
    dialogs: (await info()).dialog.map((d) => d.slice(0, 120)),
  };
};
