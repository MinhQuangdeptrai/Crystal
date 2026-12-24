module.exports = async ({ page, L, key, wait, shot, frame, click, root, assert, fs, path }) => {
  const file = path.join(root, 'Probe/Probe.ino');
  const editor = L('.part.editor .monaco-editor:visible').first();
  await editor.locator('.view-lines').click({ position: { x: 25, y: 12 } });
  await key('Control+a');
  await page.keyboard.insertText('void setup() { missing_probe(); }\nvoid loop() {}\n');
  await key('Control+s');
  await wait(800);
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(text.includes('missing_probe'));
  await click('verify');
  const f = await frame('#result');
  await f
    .getByText('Failed', { exact: true })
    .waitFor({ timeout: 30000 });
  const result = await f.locator('#result').innerText();
  const output = await L('.part.panel').innerText();
  await shot('compile-error');
  await key('Control+Shift+m');
  await wait(600);
  await shot('problems');
  return {
    text,
    result,
    output: output.slice(-270),
    panel: (await L('.part.panel').innerText()).slice(-260),
  };
};
