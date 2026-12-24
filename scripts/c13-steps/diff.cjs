module.exports = async ({ L, wait, shot, click }) => {
  const rows = L('.part.auxiliarybar [role=treeitem]');
  await rows.nth(1).locator('.monaco-tl-twistie').click();
  await wait(450);
  await rows.nth(2).click();
  await wait(950);
  await shot('diff');
  return {
    rows: (await rows.allInnerTexts()).slice(0, 4),
    diff: await L('.monaco-diff-editor .view-lines').allInnerTexts(),
    actions: await L('.part.editor .title-actions .action-label').evaluateAll((a) =>
      a.map((x) => x.getAttribute('aria-label')).filter(Boolean),
    ),
  };
};
