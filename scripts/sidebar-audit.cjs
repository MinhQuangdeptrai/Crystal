'use strict';
// Headless component check. No calls to a chat client or transcript export.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('../.crystal-local/m1-code-oss/node_modules/playwright');
const stage = process.argv[2] || 'c-4';
assert.match(stage, /^c-\d+$/);
const app = path.resolve('.crystal-local/m7/package-' + stage + '/resources/app');
const ext = path.join(app, 'extensions/crystal-foundation');
const root = path.resolve('.crystal-local/m1-runtime');
process.env.CLAUDE_CONFIG_DIR = path.join(root, 'claude-config');
const dir = path.join(root, 'fixture');
const catalog = require(path.join(ext, 'catalog.cjs'));
async function check() {
  const rows = await catalog.claude(dir);
  assert.ok(rows.length > 4 && rows.every((r) => r.project === catalog.projectKey(dir)));
  const gravity = await catalog.gravity();
  assert.ok(gravity.length && gravity.every((r) => !r.project));
  const launch = catalog.resumeOptions(rows[0], dir);
  assert.equal(launch.shellArgs[0], '--resume');
  assert.equal(launch.shellArgs[1], rows[0].id);
  const projects = [{ id: catalog.projectKey(dir), dir, name: path.basename(dir), current: true }];
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 300, height: 820 } });
    const errors = [];
    page.on('pageerror', () => errors.push('JS error'));
    const html = fs
      .readFileSync(path.join(ext, 'sidebar/index.html'), 'utf8')
      .replaceAll('%nonce%', 'YWJjZGVmZ2g=')
      .replace('%font%', '/font.ttf')
      .replace('%source%', "'self'")
      .replace('%script%', '/view.js');
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== 'sidebar.invalid') return route.abort();
      if (url.pathname === '/view.js') return route.fulfill({ path: path.join(ext, 'sidebar/view.js') });
      if (url.pathname === '/font.ttf')
        return route.fulfill({ path: path.join(app, 'out/media/codicon.ttf') });
      return route.fulfill({ contentType: 'text/html', body: html });
    });
    await page.addInitScript(() => {
      window.sent = [];
      window.acquireVsCodeApi = () => ({
        postMessage: (m) => window.sent.push(m.action),
        getState: () => null,
        setState: () => {},
      });
    });
    await page.goto('https://sidebar.invalid/');
    await page.evaluate((data) => window.postMessage(data, '*'), {
      rows,
      projects,
      issues: [],
      trusted: true,
    });
    await page.locator('.nested').waitFor({ timeout: 4000 });
    assert.equal(await page.locator('.nested .line').count(), 4);
    assert.equal(await page.locator('main > .line time').count(), 6);
    await page.getByText(/^Show all /).click();
    assert.equal(await page.locator('.nested .line').count(), rows.length);
    await page.locator('.nested .grow').first().click();
    assert.equal(await page.evaluate(() => window.sent.at(-1)), 'resume');
    await page.locator('main [aria-expanded]').click();
    assert.equal(await page.locator('.nested').count(), 0);
    await page.locator('#find').click();
    await page.locator('input').fill('Claude Code');
    assert.equal(await page.locator('.nested .line').count(), rows.length);
    await page.locator('input').fill('no-matching-title-43799a8b3');
    assert.equal(await page.locator('.nested .line').count(), 0);
    await page.locator('input').fill('');
    await page.locator('input').press('Escape');
    await page.locator('main [aria-expanded]').click();
    await page.getByRole('button', { name: 'More', exact: true }).click();
    assert.ok(await page.getByText('Antigravity history').isVisible());
    await page.locator('nav [aria-expanded]').click();
    await page.locator('#new').click();
    assert.equal(await page.evaluate(() => window.sent.at(-1)), 'new');
    for (const [width, height] of [
      [240, 500],
      [300, 820],
      [410, 1080],
    ]) {
      await page.setViewportSize({ width, height });
      assert.ok(
        await page.evaluate(async () => {
          await document.fonts.ready;
          const main = document.querySelector('main');
          return (
            document.fonts.check('16px codicon') &&
            main.scrollWidth <= main.clientWidth &&
            document.body.scrollWidth <= innerWidth &&
            document.querySelector('footer button:last-child').getBoundingClientRect().bottom <= innerHeight
          );
        }),
        'overflow at ' + width,
      );
    }
    if (html.includes('id="changes"')) {
      const latest = { batch: 'test', file: 'main.js', count: 1, counts: { plus: 2, minus: 1 } };
      await page.evaluate(data => window.postMessage(data, '*'), {rows, projects, latest, issues:[], trusted:true});
      await page.locator('#changes').waitFor();
      assert.match(await page.locator('#changes').innerText(), /main\.js.*\+2 −1/);
      for (const [label,action] of [['Review','compare'],['Rollback','rollback']]) {
        await page.locator('#changes').getByText(label).click();
        assert.equal(await page.evaluate(()=>window.sent.at(-1)), action);
      }
      await page.evaluate(data => window.postMessage(data, '*'), {rows:[], projects:[], issues:[], trusted:false});
      await page.locator('#changes').waitFor({state:'hidden',timeout:1500});
    }
    assert.equal(errors.length, 0);
    console.log(
      JSON.stringify({
        stage,
        claudeFixtureRows: rows.length,
        gravityListReadable: true,
        gravityProjectInferred: false,
        nested: true,
        recents: true,
        collapse: true,
        search: true,
        resumeMessageOnly: true,
        widths: [240, 300, 410],
        desktop: false,
      }),
    );
  } finally {
    await browser.close();
  }
}
check().catch((error) => {
  console.error(
    error.name,
    error.stack
      .split('\n')
      .filter((l) => l.includes('sidebar-audit.cjs'))
      .slice(-2),
  );
  process.exitCode = 1;
});
