module.exports = async ({ page, L, key, wait, click, root, base, fs, path }) => {
  const file = path.join(root, 'Probe/Probe.ino');
  fs.copyFileSync(file, path.join(base, 'saved.ino'));
  await L('.part.editor .view-lines').first().click();
  await key('Control+End');
  await page.keyboard.insertText('// c13 snapshot marker');
  await key('Control+s');
  await wait(2600);
  return {
    text: fs.readFileSync(file, 'utf8'),
    rows: await L('.part.auxiliarybar [role=treeitem]').allInnerTexts(),
  };
};
