module.exports = async ({ page, app, fs, base, root, path, wait, L, cmd, assert }) => {
  const { f, box } = await require('../m3-live.cjs').get(page, 'antigravity');
  const model = f.getByRole('button', { name: /^Select model, current/ });
  await model.focus();
  await page.keyboard.press('Escape');
  await wait(550);
  await page.mouse.move(620, 220);
  await wait(900);
  return {
    hit: await box.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return e.contains(document.elementFromPoint(r.x + 8, r.y + 8));
    }),
    labels: await f
      .locator('[role=dialog]')
      .evaluateAll((xs) => xs.map((e) => e.getBoundingClientRect().right)),
  };
};
