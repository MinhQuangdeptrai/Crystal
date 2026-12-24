module.exports = async ({ L, wait, cmd, root, base, assert, fs, path }) => {
  await cmd('Crystal: Developer Mode');
  await wait(750);
  const developer = await L('.part.statusbar').innerText();
  assert.match(developer, /Developer Mode/);
  await cmd('Crystal: Embedded Mode');
  await wait(900);
  const file = path.join(root, 'Probe/Probe.ino');
  assert.ok(fs.readFileSync(file).equals(fs.readFileSync(path.join(base, 'saved.ino'))));
  return { developer, embedded: await L('.part.statusbar').innerText() };
};
