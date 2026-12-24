module.exports = async ({ page, app, fs, base, root, path, wait, L, cmd, assert }) => {
  const src = fs.readFileSync(path.join(root, 'Probe/Probe.ino'), 'utf8');
  assert.ok(src.includes('broken_52ba1e80'));
  await cmd('Crystal: Verify Firmware');
  await L('.part.panel')
    .getByText(/broken_52ba1e80/)
    .first()
    .waitFor({ timeout: 20000 });
  await wait(600);
  return { error: (await L('.part.panel').innerText()).includes('error:'), token: 'broken_52ba1e80' };
};
