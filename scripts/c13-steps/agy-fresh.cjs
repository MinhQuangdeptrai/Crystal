module.exports = async ({ page, app, fs, base, root, path, wait, L, cmd, assert }) => {
  const { get, state } = require('../m3-live.cjs');
  const { f, fresh } = await get(page, 'antigravity');
  const s = await state(page, 'antigravity');
  assert.ok(!s.pending && !s.draft && !s.busy);
  await fresh.click();
  await wait(1300);
  return {
    dialog: await f.locator('[role=dialog]:visible').count(),
    focused: await f
      .locator('[aria-label="Message input"]:visible')
      .evaluate((e) => e === document.activeElement),
  };
};
