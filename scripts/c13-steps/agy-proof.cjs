module.exports = async ({ page, app, fs, base, root, path, wait, L, cmd, assert }) => {
  const { f } = await require('../m3-live.cjs').get(page, 'antigravity');
  const receipt = JSON.parse(fs.readFileSync(path.join(base, 'antigravity-second.reserved')));
  const text = (await f.locator('body').innerText())
    .split('requested MCP calls.')
    .pop()
    .split('New Conversation')[0];
  const lines = text
    .split('\n')
    .filter((l) =>
      /^(Registered crystal_brain tools|Failed symbol:|Board FQBN:|First installed library and version:|compile_firmware result:)/.test(
        l,
      ),
    );
  const file = fs.readFileSync(path.join(root, 'Probe/Probe.ino'), 'utf8');
  const output = (await L('.part.panel').innerText()).replaceAll('\u00a0', ' ');
  assert.ok(
    text.includes(receipt.token) &&
      text.includes('arduino:avr:uno') &&
      text.includes('Servo 1.3.0') &&
      text.includes('success: true'),
  );
  assert.ok(
    file.includes('pinMode(13, OUTPUT)') && file.includes('antigravity c13') && !file.includes(receipt.token),
  );
  assert.ok(output.includes('Verified'));
  const rect = await L('.part.sidebar').boundingBox();
  const png = await app.evaluate(
    async ({ BrowserWindow }, bounds) =>
      (
        await BrowserWindow.getAllWindows()
          .find((w) => w.isVisible())
          .capturePage(bounds)
      )
        .toPNG()
        .toString('base64'),
    Object.fromEntries(Object.entries(rect).map(([k, v]) => [k, Math.round(v)])),
  );
  fs.writeFileSync(path.join(base, 'antigravity-proof.png'), Buffer.from(png, 'base64'));
  return {
    lines,
    sha256: require('node:crypto').createHash('sha256').update(file).digest('hex'),
    verified: true,
    review: await f.getByRole('button', { name: 'Accept all', exact: true }).isVisible(),
  };
};
