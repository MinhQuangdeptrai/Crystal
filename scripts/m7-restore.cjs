'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { lab, command, capture } = require('./m7-desktop.cjs');
const { launch, root: profile } = require('./m1-launch.cjs');
const { previewServer } = require('./m7-browser.cjs');

async function verify() {
  const port = Number(process.argv[2]);
  assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535);
  const { server, hits } = previewServer(port);
  const native = process.argv.includes('--native');
  await once(server, 'listening');
  const result = { submitted: 0 };
  let app;
  try {
    const session = await launch({ m7Stage: native ? 'c-3' : 'c' });
    ({ app } = session);
    const { page } = session;
    result.pid = await app.evaluate(() => process.pid);
    await command(page, 'Crystal: Open Antigravity');
    for (const vendor of ['claude', 'antigravity']) {
      const prior = JSON.parse(fs.readFileSync('evidence/m7/live-' + vendor + '.json'));
      assert.ok(prior.exact && prior.pid !== result.pid);
      const file = path.join(profile, 'fixture/m7-audit', vendor + '.md');
      const marker = fs.readFileSync(file, 'utf8').trim().split('\n').at(-1);
      for (let i = 0; i < 26 && !result[vendor]; i++) {
        for (const frame of page.frames()) {
          if (await frame.getByText(marker, { exact: false }).first().isVisible().catch(() => false)) {
            result[vendor] = true;
            break;
          }
        }
        if (!result[vendor]) await page.waitForTimeout(500);
      }
      if (!result[vendor]) result[vendor] = false;
    }
    const loaded = await app.evaluate(({ webContents }, url) => webContents.getAllWebContents()
      .some((content) => content.getURL() === url && content.getTitle() === 'Crystal preview fixture'),
    'http://127.0.0.1:' + port + '/preview');
    result.preview = loaded && (hits.get('/preview') || 0) > 0;
    if (result.preview) {
      const images = native ? path.resolve('evidence/native-workbench') : path.join(lab, 'screens-c');
      result.sizes = [];
      for (const [width, height] of [[2560, 1600], [1100, 780], [1920, 1080]]) {
        const name = width === 1920 ? 'restored.png' : 'restored-' + width + '.png';
        const dimensions = await capture(app, page, width, height, path.join(images, name));
        const selector = page.locator('.browser-navbar:visible').first();
        const box = await selector.boundingBox();
        dimensions.browserBarVisible = !!box && box.width > 20 && box.height > 10 &&
          box.x + box.width <= dimensions.viewport.width + 1;
        result.sizes.push(dimensions);
      }
    }
  } finally {
    await app?.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    const receipt = native ? 'evidence/native-workbench/restore.json' : 'evidence/m7/restore.json';
    fs.writeFileSync(receipt, JSON.stringify(result, null, 2) + '\n');
  }
  console.log(result);
}
verify().catch((error) => {
  console.error(error.name, error.stack.split('\n').find((line) => line.includes('m7-restore')));
  process.exitCode = 1;
});
