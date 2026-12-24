'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { lab, profile, launch, command, capture } = require('./m7-desktop.cjs');

function previewServer(port = 0) {
  const hits = new Map();
  const server = http.createServer((request, response) => {
    const route = new URL(request.url, 'http://localhost').pathname;
    if (!['/preview', '/details'].includes(route)) return response.writeHead(404).end();
    hits.set(route, (hits.get(route) || 0) + 1);
    const title = route === '/preview' ? 'Crystal preview fixture' : 'Preview details';
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width">
      <title>${title}</title><style>
      body{background:#101421;color:#f2eff9;font:16px/1.55 system-ui;margin:0;padding:clamp(18px,5vw,48px)}
      article{max-width:600px;border:1px solid #4d426b;border-radius:18px;padding:26px;background:#1e1c33}
      h1{font-size:clamp(27px,5vw,42px);line-height:1.1;margin:0}a{color:#7de3f8}</style>
      <article><h1>${title}</h1><p>This local page tests Crystal browser navigation and layout restoration.</p>
      <a href="${route === '/preview' ? '/details' : '/preview'}">${route === '/preview' ? 'Open details' : 'Back to preview'}</a></article>
      <script>console.info('Crystal local preview ready')</script></html>`);
  });
  server.listen(port, '127.0.0.1');
  return { server, hits };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function loaded(app, expected) {
  for (let i = 0; i < 80; i++) {
    const states = await app.evaluate(({ webContents }, url) => webContents.getAllWebContents()
      .filter((item) => item.getURL() === url).map((item) => ({
        loading: item.isLoading(), title: item.getTitle(), security: item.getLastWebPreferences(),
      })), expected);
    const matches = states.find((state) => !state.loading && state.title);
    if (matches) return matches;
    await wait(200);
  }
  throw Error('Fixture URL did not load');
}

async function run() {
  const stage = process.argv[2] || 'c';
  const dir = profile();
  const { server, hits } = previewServer();
  await once(server, 'listening');
  let desktop;
  const address = 'http://127.0.0.1:' + server.address().port;
  const result = { stage, localOnly: true, screenshots: [] };
  const out = path.join(lab, 'screens-' + stage);
  fs.mkdirSync(out, { recursive: true });
  try {
    desktop = await launch(stage, dir);
    const { app, page } = desktop;
    await page.locator('.part.statusbar').getByText('Vibe Mode', { exact: true }).first().waitFor({ timeout: 16000 });
    const input = page.locator('.quick-input-widget:visible input:visible');
    await command(page, 'Crystal: Open Local Preview Beside');
    await input.fill(address + '/preview');
    await input.press('Enter');
    const browser = await loaded(app, address + '/preview');
    assert.equal(browser.title, 'Crystal preview fixture');
    assert.equal(browser.security.sandbox, true);
    assert.equal(browser.security.contextIsolation, true);
    assert.equal(browser.security.nodeIntegration, false);
    assert.notEqual(browser.security.webSecurity, false);
    result.sandbox = true;
    result.screenshots.push(await capture(app, page, 1920, 1080, path.join(out, 'browser.png')));
    assert.ok(await page.locator('.tabs-container .tab').filter({ hasText: 'Crystal Home' }).isVisible());
    assert.ok(await page.locator('.tabs-container .tab').filter({ hasText: 'Crystal preview fixture' }).isVisible());
    result.besideHome = true;

    // Use the browser's own address field. Test-only reading of its Electron state stays scoped to loopback.
    await command(page, 'Browser: Focus URL Input');
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText(address + '/details');
    await page.keyboard.press('Enter');
    await loaded(app, address + '/details');
    const nav = page.locator('.browser-navbar:visible');
    await nav.locator('.codicon-arrow-left').click({ timeout: 8000 });
    await loaded(app, address + '/preview');
    await nav.locator('.codicon-arrow-right').click({ timeout: 8000 });
    await loaded(app, address + '/details');
    const before = hits.get('/details');
    await nav.locator('.codicon-refresh').click({ timeout: 8000 });
    for (let i = 0; i < 40 && hits.get('/details') === before; i++) await wait(100);
    assert.ok(hits.get('/details') > before);
    result.navigation = true;
    await command(page, 'Browser: Device Emulation');
    const emulation = page.locator('.browser-device-emulation, .browser-emulation-toolbar, [aria-label*="Device Emulation"]').first();
    result.emulation = await emulation.isVisible();
    result.screenshots.push(await capture(app, page, 1100, 780, path.join(out, 'browser-tools.png')));
    await command(page, 'Crystal: Open Local Preview Beside');
    await input.fill(address + '/preview');
    await input.press('Enter');
    await loaded(app, address + '/preview');
    assert.ok(await page.locator('.tabs-container .tab').filter({ hasText: 'Preview details' }).isVisible());
    assert.ok(await page.locator('.tabs-container .tab').filter({ hasText: 'Crystal preview fixture' }).isVisible());
    result.independentTabs = true;
    await desktop.app.close();
    desktop = await launch(stage, dir);
    await loaded(desktop.app, address + '/preview');
    await desktop.page.locator('.tabs-container .tab').filter({ hasText: 'Preview details' }).waitFor();
    result.restoredTabs = true;
    await desktop.page.locator('.tabs-container .tab').filter({ hasText: 'Crystal preview fixture' }).first().click();
    const devToolsButton = desktop.page.locator('[aria-label^="Developer Tools"]:visible, [title^="Developer Tools"]:visible').first();
    if (await devToolsButton.count()) await devToolsButton.click({ timeout: 8000 });
    else await desktop.page.keyboard.press('F12');
    let devtools = false;
    for (let i = 0; i < 40 && !devtools; i++) {
      devtools = await desktop.app.evaluate(({ webContents }, url) => webContents.getAllWebContents()
        .some((item) => item.getURL() === url && item.isDevToolsOpened()), address + '/preview');
      if (!devtools) await wait(150);
    }
    result.developerTools = devtools;
    const viewportShot = path.join(out, 'preview-page.png');
    const bitmap = await desktop.app.evaluate(async ({ webContents }, url) => {
      const preview = webContents.getAllWebContents().find((item) => item.getURL() === url);
      const image = await preview.capturePage();
      return image.toPNG().toString('base64');
    }, address + '/preview');
    assert.ok(bitmap.length > 100);
    fs.writeFileSync(viewportShot, Buffer.from(bitmap, 'base64'));
    result.viewportCapture = true;
    await desktop.app.evaluate(({ webContents }, url) => {
      const preview = webContents.getAllWebContents().find((item) => item.getURL() === url);
      preview.closeDevTools();
    }, address + '/preview');
    const offline = http.createServer();
    offline.listen(0, '127.0.0.1');
    await once(offline, 'listening');
    const closedPort = offline.address().port;
    await new Promise((resolve) => offline.close(resolve));
    await command(desktop.page, 'Crystal: Open Local Preview Beside');
    const errorInput = desktop.page.locator('.quick-input-widget:visible input:visible');
    await errorInput.fill('http://127.0.0.1:' + closedPort + '/unavailable');
    await errorInput.press('Enter');
    await desktop.page.locator('.browser-error-container:visible').first().waitFor({ timeout: 15000 });
    result.connectionError = true;
  } finally {
    if (desktop?.app.process().exitCode === null) await desktop.app.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    fs.mkdirSync('evidence/m7', { recursive: true });
    const receipt = stage === 'installed' ? 'installed-browser' : 'c-browser';
    fs.writeFileSync('evidence/m7/' + receipt + '.json', JSON.stringify(result, null, 2) + '\n');
  }
  console.log(result);
}

if (require.main === module) run().catch((error) => {
  console.error(error.message.slice(0, 600));
  process.exitCode = 1;
});
module.exports = { previewServer };
