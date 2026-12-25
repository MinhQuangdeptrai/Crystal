'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { lab, profile, launch, command, webview, capture } = require('./m7-desktop.cjs');
const { previewServer } = require('./m7-browser.cjs');
const { once } = require('node:events');

async function run() {
  const directory = profile();
  const out = path.resolve('evidence/native-workbench');
  fs.mkdirSync(out, { recursive: true });
  const result = { themes: [] };
  const defaults = JSON.parse(fs.readFileSync(path.join(directory, 'data/User/settings.json')));
  const project = path.join(directory, 'review-fixture');
  fs.mkdirSync(project);
  const file = path.join(project, 'sample.txt');
  fs.writeFileSync(file, 'first\nold\n');
  const git = (...args) => execFileSync('git', args, { cwd: project, stdio: 'ignore' });
  git('init', '-q');
  git('add', 'sample.txt');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgSign=false',
    '-c', 'core.hooksPath=' + path.join(directory, 'no-hooks'), 'commit', '-qm', 'Initial');
  fs.writeFileSync(file, 'first\nnew\nadded\n');
  const runSetup = process.argv.includes('--provision');
  if (runSetup) {
    execFileSync('pwsh', ['-NoProfile', '-File', 'scripts/crystal-private-setup.ps1',
      '-CrystalDirectory', path.join(lab, 'package-c-3'),
      '-AuthorizedVsixDirectory', path.resolve('.crystal-local/vsix'),
      '-UserDataDirectory', path.join(directory, 'data'), '-ExtensionsDirectory', path.join(directory, 'extensions')],
    { windowsHide: true, timeout: 150000 });
    result.provisioned = true;
  }
  const server = previewServer();
  await once(server.server, 'listening');
  try {
    for (const theme of ['Dark Modern', 'Light Modern', 'Default High Contrast']) {
      const themeDirectory = theme === 'Dark Modern' ? directory : profile();
      const settings = path.join(themeDirectory, 'data/User/settings.json');
      fs.writeFileSync(settings, JSON.stringify({ ...defaults, 'workbench.colorTheme': theme,
        'security.workspace.trust.startupPrompt': theme === 'Dark Modern' ? 'always' : 'never' }));
      const { app, page } = await launch('c-3', themeDirectory, ...(theme === 'Dark Modern' ? [project, file] : []));
      try {
        if (theme === 'Dark Modern') {
          await page.getByRole('button', { name: /Yes, I trust the authors/ }).waitFor({ state:'hidden',timeout:120000 });
        }
        await page.locator('.part.statusbar').getByText('Vibe Mode', { exact: true }).first().waitFor({ timeout: 16000 });
        await command(page, 'Crystal: Open Home');
        const sessions = page.getByRole('tree', { name: 'Sessions', exact: true });
        const review = page.locator('.part.auxiliarybar').getByRole('tree', { name: 'Changed Files', exact: true });
        await sessions.waitFor({ timeout: 10000 });
        await review.waitFor({ timeout: 10000 });
        assert.equal(await page.getByText('An IDE that understands your project.', { exact: true }).count(), 0);
        if (theme === 'Dark Modern') {
          const changed = review.getByText('sample.txt', { exact: true });
          await changed.waitFor({ timeout: 12000 });
          await review.getByText('+2 −1', { exact: true }).waitFor({ timeout: 12000 });
          result.reviewTreeCounts = true;
          await capture(app, page, 1440, 900, path.join(out, 'review.png'));
          await changed.click({ force: true, timeout: 5000 }).catch(() => {});
          await page.waitForTimeout(700);
          const diff = page.locator('.monaco-diff-editor:visible').first();
          if (!(await diff.isVisible())) {
            await page.locator('.tabs-container .tab').filter({ hasText: 'sample.txt' }).first().click({ force: true });
            await command(page, 'Crystal: Review Active File');
          }
          result.gitReview = await diff.waitFor({ timeout: 5000 }).then(() => true, () => false);
          await capture(app, page, 1440, 900, path.join(out, 'review.png'));
          await command(page, 'Crystal: Open Local Preview Beside');
          const input = page.locator('.quick-input-widget:visible input:visible');
          await input.fill('http://127.0.0.1:' + server.server.address().port + '/preview');
          await input.press('Enter');
          for (let i = 0; i < 35 && !server.hits.get('/preview'); i++) await page.waitForTimeout(250);
          assert.ok(server.hits.get('/preview'));
          result.browser = true;
        }
        await command(page, 'Crystal: Open Usage');
        const view = webview(page);
        await view.getByRole('heading', { name: 'Usage', exact: true }).waitFor({ timeout: 12000 });
        const applied = await view.locator('body').evaluate((body) => {
          const style = getComputedStyle(body);
          return { background: style.backgroundColor, foreground: style.color, token: style.getPropertyValue('--vscode-editor-background').trim() };
        });
        assert.ok(applied.token);
        const image = theme.toLowerCase().replaceAll(' ', '-') + '.png';
        result.themes.push({ theme, ...applied, screenshot: await capture(app, page, 1440, 900, path.join(out, image)) });
        if (theme === 'Default High Contrast') {
          await command(page, 'Crystal: Developer Mode');
          await page.locator('.part.statusbar').getByText('Developer Mode', { exact: true }).first().waitFor();
          await command(page, 'Crystal: Vibe Mode');
          await sessions.waitFor();
          await review.waitFor();
          result.modeSwitch = true;
        }
      } finally { await app.close(); }
    }
    assert.equal(new Set(result.themes.map((sample) => sample.background)).size, 3);
  } finally {
    server.server.closeAllConnections();
    await new Promise((resolve) => server.server.close(resolve));
    fs.writeFileSync(path.join(out, 'desktop.json'), JSON.stringify(result, null, 2) + '\n');
  }
  console.log(result);
}
run().catch((error) => { console.error(error.message.slice(0, 550), error.stack.split('\n').find((line) => line.includes('native-workbench.cjs'))); process.exitCode = 1; });
