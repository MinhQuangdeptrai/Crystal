module.exports = async ({ L, wait, frame, click, root, assert, fs, path }) => {
  const file = path.join(root, 'Probe/Probe.ino');
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(text.includes('pinMode'));
  const token = 'broken_' + require('node:crypto').randomBytes(4).toString('hex');
  fs.writeFileSync(file, 'void setup() { ' + token + '(); }\nvoid loop() {}\n');
  await wait(1450);
  await click('verify');
  const f = await frame('#result');
  await f.getByText('Failed', { exact: true }).waitFor({ timeout: 19000 });
  await L('.part.panel').getByText(new RegExp(token)).first().waitFor({ timeout: 10000 });
  const output = await L('.part.panel').innerText();
  assert.ok(output.includes(token));
  return { token, error: output.includes('error:'), board: await f.locator('#board').innerText() };
};
