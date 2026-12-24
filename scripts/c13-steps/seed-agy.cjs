module.exports = async ({ L, wait, cmd, click, root, base, assert, fs, path }) => {
  const file = path.join(root, 'Probe/Probe.ino');
  const code = fs.readFileSync(file, 'utf8');
  assert.ok(code.includes('// claude c13'));
  fs.writeFileSync(path.join(base, 'claude-result.ino'), code, { flag: 'wx' });
  await cmd('Crystal: Embedded Mode');
  await wait(500);
  const token = 'broken_' + require('node:crypto').randomBytes(4).toString('hex');
  fs.writeFileSync(file, 'void setup() { ' + token + '(); }\nvoid loop() {}\n');
  await wait(1200);
  await click('verify');
  await L('.part.panel').getByText(new RegExp(token)).first().waitFor({ timeout: 22000 });
  await wait(500);
  return { token, error: (await L('.part.panel').innerText()).includes('error:') };
};
