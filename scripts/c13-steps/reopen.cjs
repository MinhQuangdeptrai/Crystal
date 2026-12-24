module.exports = async ({ L, shot, frame, info }) => {
  await shot('reopened');
  const f = await frame('#board');
  return {
    board: await f.locator('#board').innerText(),
    file: await f.locator('#sketch').innerText(),
    code: await L('.part.editor .view-lines').first().innerText(),
    ...(await info()),
  };
};
