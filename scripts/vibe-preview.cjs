'use strict';
// Component render only. No editor shell, provider requests or clipboard writes.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { chromium } = require('../.crystal-local/m1-code-oss/node_modules/playwright');
const stage = process.argv[2] || 'c-9';
assert.match(stage, /^c-\d+$/);
const app = path.resolve('.crystal-local/m7/package-' + stage + '/resources/app');
const ext = path.join(app, 'extensions/crystal-foundation');
const media = path.join(ext, 'sidebar');
const catalog = require(path.join(ext, 'catalog.cjs'));
const palette = `:root{--vscode-font-family:'Segoe UI',sans-serif;--vscode-font-size:14px;--vscode-editor-background:#181818;--vscode-sideBar-background:#202020;--vscode-foreground:#e2e2e2;--vscode-descriptionForeground:#aaa;--vscode-list-inactiveSelectionBackground:#333;--vscode-list-hoverBackground:#383838;--vscode-focusBorder:#9788ff;--vscode-button-background:#5749c7;--vscode-button-foreground:white;--vscode-button-hoverBackground:#6353cf;--vscode-charts-purple:#b7a4fc;--vscode-charts-blue:#69d6ee;--vscode-widget-border:#393939;--vscode-input-background:#323232}`;
function html(name) {
  return fs
    .readFileSync(path.join(media, name + '.html'), 'utf8')
    .replaceAll('%nonce%', 'YWJjZGVmZ2g=')
    .replaceAll('%source%', "'self'")
    .replace('%font%', '/font.ttf')
    .replace('%script%', '/view.js')
    .replace('%logo%', '/symbol.svg')
    .replace('</style>', palette + '</style>');
}
async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 790 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.name));
    await page.addInitScript(() => {
      window.calls = [];
      window.acquireVsCodeApi = () => ({
        getState: () => null,
        setState: () => {},
        postMessage: (m) => window.calls.push(m),
      });
    });
    await page.route('**/*', (r) => {
      const { hostname, pathname } = new URL(r.request().url());
      if (hostname !== 'preview.invalid') return r.abort();
      if (pathname === '/font.ttf') return r.fulfill({ path: path.join(app, 'out/media/codicon.ttf') });
      if (['/symbol.svg', '/view.js'].includes(pathname))
        return r.fulfill({ path: path.join(media, pathname.slice(1)) });
      if (['/index', '/start'].includes(pathname))
        return r.fulfill({ contentType: 'text/html', body: html(pathname.slice(1)) });
      return r.fulfill({
        contentType: 'text/html',
        body: '<style>body{display:grid;grid-template-columns:270px auto;margin:0}iframe{width:100%;height:100vh;border:0}</style><iframe name="sidebar" src="/index"></iframe><iframe name="start" src="/start"></iframe>',
      });
    });
    await page.goto('https://preview.invalid/');
    const sidebar = page.frame({ name: 'sidebar' }),
      start = page.frame({ name: 'start' });
    const dir = 'D:\\test',
      id = catalog.projectKey(dir);
    const rows = process.env.CRYSTAL_PREVIEW_TITLE
      ? (await catalog.claude(dir)).filter((r) => r.title === process.env.CRYSTAL_PREVIEW_TITLE)
      : [];
    await sidebar.evaluate((data) => window.postMessage(data, '*'), {
      trusted: true,
      projects: [{ name: 'test', dir, id, current: true }],
      rows,
      issues: [],
    });
    await start.evaluate(() => window.postMessage({ project: 'test', cli: false }, '*'));
    await start.getByText('test', { exact: true }).waitFor({ timeout: 3000 });
    await sidebar.getByText('Projects', { exact: true }).waitFor({ timeout: 3000 });
    assert.ok(await start.evaluate(() => document.querySelector('img').naturalWidth > 0));
    if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
    await start.locator('#folder').click();
    assert.equal(await start.evaluate(() => window.calls.at(-1).action), 'choose');
    await start.locator('select').selectOption('antigravity');
    await start.locator('textarea').fill('Test draft');
    await start.getByText('Copy & open').click();
    assert.deepEqual(await start.evaluate(() => window.calls.at(-1)), {
      action: 'launch',
      agent: 'antigravity',
      draft: 'Test draft',
    });
    for (const width of [610, 1024, 1600]) {
      await page.setViewportSize({ width, height: 540 });
      assert.ok(
        await start.evaluate(
          () =>
            document.body.scrollWidth <= innerWidth &&
            document.querySelector('article').getBoundingClientRect().bottom <= innerHeight,
        ),
      );
    }
    assert.deepEqual(errors, []);
    console.log('Component render and draft handoff OK', stage);
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 150));
  process.exitCode = 1;
});
