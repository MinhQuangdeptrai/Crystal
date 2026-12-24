module.exports = async ({ key, wait, shot, click, quick, pick, info }) => {
  const found = [];
  for (const [id, term] of [
    ['boards', 'avr'],
    ['libraries', 'Servo'],
  ]) {
    await click(id);
    await pick('Search and install');
    await pick(term);
    await quick.waitFor({ timeout: 16000 });
    await wait(500);
    found.push((await info()).dialog.map((s) => s.slice(0, 165)));
    await shot('search-' + id);
    await key('Escape');
    await wait(500);
  }
  return found;
};
