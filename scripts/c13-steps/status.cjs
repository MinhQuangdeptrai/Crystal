module.exports = async ({ L, frame, info }) => {
  const f = await frame('[data-action=board]');
  return {
    text: await f.locator('body').innerText(),
    disabled: await f.locator('[data-action=board]').isDisabled(),
    sashes: await L('.monaco-sash.vertical:not(.disabled)').evaluateAll((a) =>
      a.map((e) => e.getBoundingClientRect().x),
    ),
    side: await L('.part.sidebar').boundingBox(),
    ...(await info()),
  };
};
