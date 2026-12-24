'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const { once } = require('node:events');
const { launch, root: profile } = require('./m1-launch.cjs');
const { get, state, clean } = require('./m3-live.cjs');
const { lab, command, capture } = require('./m7-desktop.cjs');
const { previewServer } = require('./m7-browser.cjs');

const root = path.join(profile, 'fixture');
const storage = path.join(profile, 'user-data/User/globalStorage/crystal.crystal-foundation');
const stage = process.argv[2] || 'c';
assert.match(stage, /^c(?:-[1-9]\d*)?$/);
const authorized = new Set(['claude', 'antigravity']);
const vendor = process.argv[3];
assert.ok(process.argv.includes('--approved') && authorized.has(vendor));
const { descriptor } = require(path.join(lab, 'package-' + stage, 'resources/app/extensions/crystal-foundation/brain/integration.cjs'));
const receipt = 'evidence/m7/live-' + vendor + '.json';
const reserved = path.join(lab, 'reserved-' + vendor + '.json');
const synthetic = path.join(root, 'm7-audit');
const fixture = path.join(synthetic, vendor + '.md');
const hash = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function run() {
  assert.ok(!fs.existsSync(reserved), 'The approval slot has already been reserved. Do not retry.');
  for (const agent of authorized) assert.ok(!fs.existsSync(descriptor(storage, root, agent)), 'Fixture has an active context grant');
  assert.equal(fs.realpathSync(root), root);
  if (!fs.existsSync(synthetic)) fs.mkdirSync(synthetic);
  assert.equal(fs.realpathSync(synthetic), synthetic);
  const marker = 'M7-' + vendor + '-' + randomBytes(7).toString('hex');
  const text = 'Crystal integrated preview verification ' + vendor +
    '. Read only m7-audit/' + vendor + '.md using your normal read tool. ' +
    'Return its exact M7 marker as your answer. Do not edit files, use shell, MCP, or navigate.';
  // A previous unsubmitted preflight may leave its synthetic fixture. Preserve it and reuse the marker.
  if (!fs.existsSync(fixture)) fs.writeFileSync(fixture, '# Synthetic Crystal audit\n\n' + marker + '\n', { flag: 'wx' });
  assert.equal(fs.realpathSync(fixture), fixture);
  const expectedMarker = fs.readFileSync(fixture, 'utf8').trim().split('\n').at(-1);
  assert.match(expectedMarker, new RegExp('^M7-' + vendor + '-[a-f0-9]{14}$'));
  const initialHash = hash(fixture);
  const server = previewServer();
  await once(server.server, 'listening');
  let app;
  const result = { vendor, stage, submitted: false, exact: false };
  try {
    const session = await launch({ m7Stage: stage });
    ({ app } = session);
    const { page } = session;
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows().find((item) => item.isVisible());
      window.setBounds({ x: 0, y: 0, width: 1920, height: 1080 });
    });
    result.pid = await app.evaluate(() => process.pid);
    await command(page, 'Crystal: Vibe Mode');
    await command(page, vendor === 'claude' ? 'Claude Code: Open in New Tab' : 'Crystal: Open Antigravity');
    if (vendor === 'antigravity') await (await get(page, vendor)).fresh.click();
    // Confirm there is a native fresh composer before reserving the single paid turn.
    const { f, box } = await get(page, vendor);
    const before = await state(page, vendor);
    assert.ok(!before.busy && !before.pending && !before.draft && !before.text.includes(text) &&
      !before.text.includes(expectedMarker), 'The native composer is unavailable or contains prior test state.');
    const bounds = await box.boundingBox();
    assert.ok(bounds && bounds.width > 30 && bounds.height > 10);
    result.composerVisible = true;
    await box.focus();
    assert.ok(await box.evaluate((element) => element.ownerDocument.activeElement === element));
    await page.keyboard.insertText(text);
    const button = f.getByRole('button', { name: 'Send message', exact: true });
    assert.ok(await button.isEnabled());
    await button.focus();
    assert.ok(await button.evaluate((element) => element.ownerDocument.activeElement === element));
    assert.ok(clean(await box.innerText()) === text, 'Unexpected draft content');
    fs.writeFileSync(reserved, JSON.stringify({ vendor, stage, pid: result.pid, at: Date.now() }), { flag: 'wx' });
    result.submitted = true;
    await button.press('Space', { timeout: 8500 });
    for (let i = 0; i < 120; i++) {
      await page.waitForTimeout(500);
      const current = await state(page, vendor);
      const start = current.text.indexOf(text);
      if (start === -1) continue;
      const reply = current.text.slice(start + text.length);
      result.replyVisible = true;
      result.exact = !current.busy && reply.includes(expectedMarker);
      if (result.exact || /quota exceeded|rate limit reached|error sending/i.test(reply)) break;
    }
    result.fixtureUnchanged = initialHash === hash(fixture);
    if (result.exact) {
      const open = page.getByRole('tree', { name: 'Vibe Workspace', exact: true })
        .getByText('Open local preview', { exact: true }).first();
      try {
        await open.click({ timeout: 5000 });
        const input = page.locator('.quick-input-widget:visible input:visible');
        await input.fill('http://127.0.0.1:' + server.server.address().port + '/preview', { timeout: 5000 });
        await input.press('Enter');
        for (let i = 0; i < 32 && !server.hits.get('/preview'); i++) await page.waitForTimeout(250);
      } catch {
        await page.keyboard.press('Escape');
      }
      result.preview = !!server.hits.get('/preview') && await page.locator('.browser-navbar:visible').first().isVisible();
      const out = path.join(lab, 'screens-' + stage);
      fs.mkdirSync(out, { recursive: true });
      result.capture = await capture(app, page, 1920, 1080, path.join(out, 'live-' + vendor + '.png'));
    }
  } finally {
    if (app) await app.close();
    server.server.closeAllConnections();
    await new Promise((resolve) => server.server.close(resolve));
    fs.writeFileSync(receipt, JSON.stringify(result, null, 2) + '\n');
  }
  console.log(result);
  assert.ok(result.exact && result.fixtureUnchanged, 'Live gate incomplete. Never retry a reserved submission.');
}
run().catch((error) => {
  console.error(error.name, error.stack.split('\n').find((line) => line.includes('m7-live')));
  process.exitCode = 1;
});
