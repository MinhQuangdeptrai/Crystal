module.exports = async ({ wait, shot, frame, click, pick, size, assert }) => {
  await click('board');
  await pick('arduino:avr:uno');
  await wait(450);
  const f = await frame('#board');
  const board = await f.locator('#board').innerText();
  assert.match(board, /Uno/i);
  const widths = [];
  for (const w of [226, 390]) {
    widths.push(await size(w));
    await shot('embedded-' + w);
  }
  return { board, widths };
};
