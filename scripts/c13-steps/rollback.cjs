module.exports = async ({ L, wait, shot, click, root, base, assert, fs, path }) => {
  const row = L('.part.auxiliarybar [role=treeitem]').nth(2);
  await row.hover();
  const action = row.locator('.codicon-discard');
  await action.click();
  await wait(2500);
  const matches = fs
    .readFileSync(path.join(root, 'Probe/Probe.ino'))
    .equals(fs.readFileSync(path.join(base, 'saved.ino')));
  assert.ok(matches);
  await shot('rollback');
  return { matches, rows: (await L('.part.auxiliarybar [role=treeitem]').allInnerTexts()).slice(0, 5) };
};
