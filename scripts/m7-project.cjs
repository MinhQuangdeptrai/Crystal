'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { lab, profile, launch, command, webview, capture } = require('./m7-desktop.cjs');

async function test() {
  const stage = process.argv[2] || 'a-2';
  const dir = profile();
  const fixture = path.join(dir, 'crystal-fixture');
  const out = path.join(lab, 'screens-' + stage);
  fs.mkdirSync(fixture);
  fs.mkdirSync(out, { recursive: true });
  const known = path.join(fixture, 'preview.cjs');
  fs.writeFileSync(known, 'exports.description = "Crystal preview";\n');
  const git = (...args) => execFileSync('git', args, { cwd: fixture, stdio: 'ignore' });
  git('init', '-q');
  git('add', 'preview.cjs');
  git('-c', 'user.name=Crystal Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgSign=false',
    '-c', 'core.hooksPath=' + path.join(dir, 'no-hooks'), 'commit', '-qm', 'Synthetic baseline');
  fs.appendFileSync(known, '// Review this disposable change.\n');
  const packages = ['anthropic.claude-code-2.1.358', 'google.google-antigravity-1.14.0'];
  for (const name of packages) {
    fs.cpSync(path.resolve('.crystal-local/m1-runtime/extensions', name), path.join(dir, 'extensions', name), {
      recursive: true, errorOnExist: true, force: false,
    });
  }
  const { app, page } = await launch(stage, dir, fixture, known);
  const result = { stage, packages, submitted: 0 };
  try {
    await page.locator('.part.statusbar').getByText('Vibe Mode', { exact: true }).first().waitFor({ timeout: 16000 });
    await command(page, 'Crystal: Open Home');
    const home = webview(page);
    await home.getByRole('heading', { name: 'Agents', exact: true }).waitFor({ timeout: 16000 });
    const trustLink = home.getByRole('button', { name: 'Review Workspace Trust', exact: true }).first();
    if (await trustLink.isVisible()) {
      await trustLink.click();
      const trust = page.getByRole('button', { name: 'Trust', exact: true }).first();
      await trust.waitFor({ timeout: 10000 });
      await trust.click();
    }
    const trusted = page.locator('.part.statusbar').getByText(/Restricted Mode/);
    await trusted.waitFor({ state: 'hidden', timeout: 10000 });
    result.trusted = true;
    await command(page, 'Crystal: Open Home');
    await home.getByRole('button', { name: 'Open Claude Code', exact: true }).waitFor({ timeout: 16000 });
    assert.ok(await home.getByRole('button', { name: 'Open Antigravity', exact: true }).isVisible());
    result.bothInstalled = true;
    await command(page, 'Crystal Brain: Inspect Project Knowledge');
    const brain = page.getByRole('tree', { name: 'Crystal Brain', exact: true });
    await brain.waitFor({ timeout: 10000 });
    result.brain = await capture(app, page, 1100, 780, path.join(out, 'brain.png'));
    await command(page, 'Crystal: Vibe Mode');
    await page.locator('.tabs-container .tab').filter({ hasText: 'preview.cjs' }).first().click({ timeout: 8000 });
    const scm = page.locator('.part.activitybar').getByRole('tab', { name: /Source Control/ }).first();
    if ((await scm.getAttribute('aria-selected')) !== 'true') await scm.click();
    const sidebar = page.locator('.part.sidebar');
    const refresh = sidebar.locator('.codicon-refresh:visible').first();
    if (await refresh.count()) await refresh.click();
    result.git = require('node:child_process').execFileSync('git', ['status', '--short', '--', 'preview.cjs'],
      { cwd: fixture, encoding: 'utf8' }).trim() === 'M preview.cjs';
    const changedFile = sidebar.getByRole('treeitem', { name: /preview\.cjs/i }).first()
      .or(sidebar.getByText('preview.cjs', { exact: true }).first()).first();
    await changedFile.waitFor({ timeout: 14000 });
    await changedFile.click();
    await page.locator('.monaco-diff-editor:visible').first().waitFor({ timeout: 16000 });
    result.review = await capture(app, page, 1920, 1080, path.join(out, 'diff.png'));
    await command(page, 'Claude Code: Open in Primary Editor');
    await page.waitForFunction(() => [...document.querySelectorAll('.tabs-container .tab')].some(
      (tab) => /Claude/i.test(tab.getAttribute('aria-label') || '')
    ), null, { timeout: 14000 });
    result.claudeEditor = true;
    await command(page, 'Crystal: Open Antigravity');
    await page.locator('.part.sidebar, .part.auxiliarybar, .part.panel').getByText(/Antigravity/i).first()
      .waitFor({ timeout: 12000 });
    result.antigravityView = true;
    result.agentWorkspace = await capture(app, page, 1920, 1080, path.join(out, 'agents.png'));
  } finally {
    fs.mkdirSync('evidence/m7', { recursive: true });
    fs.writeFileSync('evidence/m7/project.json', JSON.stringify(result, null, 2) + '\n');
    await app.close();
  }
}

test().catch((error) => {
  console.error(error.message.slice(0, 530));
  process.exitCode = 1;
});
