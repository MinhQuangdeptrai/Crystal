'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { _electron } = require('../.crystal-local/m1-code-oss/node_modules/playwright');

const lab = path.resolve('.crystal-local/m7');

function profile() {
  const dir = fs.mkdtempSync(path.join(lab, 'profile-'));
  for (const sub of ['data/User', 'extensions', 'agent-config']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  fs.writeFileSync(path.join(dir, 'data/User/settings.json'), JSON.stringify({
    'telemetry.telemetryLevel': 'off',
    'extensions.autoUpdate': false,
    'extensions.autoCheckUpdates': false,
    'workbench.tips.enabled': false,
    'window.restoreWindows': 'all',
    'security.workspace.trust.startupPrompt': 'never',
  }));
  return dir;
}

async function launch(stage, dir, ...args) {
  assert.match(stage, /^(?:installed|[abc](?:-[1-9]\d*)?)$/);
  assert.equal(path.dirname(dir), lab);
  const exe = path.join(lab, stage === 'installed' ? stage : 'package-' + stage, 'Crystal.exe');
  const env = { ...process.env, CLAUDE_CONFIG_DIR: path.join(dir, 'agent-config') };
  delete env.ELECTRON_RUN_AS_NODE;
  for (const name of Object.keys(env)) {
    if (name !== 'CLAUDE_CONFIG_DIR' && /^(ANTHROPIC|CLAUDE|ANTIGRAVITY|GOOGLE|GEMINI|AGY|VILAO)_/i.test(name))
      delete env[name];
  }
  const app = await _electron.launch({
    executablePath: exe, cwd: path.dirname(exe), env, timeout: 45000,
    args: ['--user-data-dir', path.join(dir, 'data'), '--extensions-dir', path.join(dir, 'extensions'), ...args],
  });
  try {
    const page = await app.firstWindow();
    const state = await app.evaluate(({ app }) => ({ exe: app.getPath('exe'), data: app.getPath('userData') }));
    assert.equal(state.exe.toLowerCase(), exe.toLowerCase());
    assert.equal(state.data.toLowerCase(), path.join(dir, 'data').toLowerCase());
    await page.locator('.monaco-workbench').waitFor({ timeout: 25000 });
    return { app, page };
  } catch (error) {
    await app.close();
    throw error;
  }
}

async function command(page, title) {
  await page.locator('.part.activitybar [role=tab]').first().focus();
  await page.keyboard.press('F1');
  const widget = page.locator('.quick-input-widget:visible');
  const input = widget.locator('input:visible');
  await input.fill('>' + title, { timeout: 7000 });
  const selected = widget.getByRole('option', { name: new RegExp('^' + title.replace(/[.*+?^$${}()|[\]\\]/g, '\\$&')) }).first();
  await selected.waitFor({ timeout: 7000 });
  if ((await selected.getAttribute('id')) === (await input.getAttribute('aria-activedescendant'))) {
    await input.press('Enter');
  } else {
    await selected.click({ timeout: 7000 });
  }
}

function webview(page) {
  return page.frameLocator('iframe.webview.ready').last().frameLocator('iframe#active-frame');
}

async function capture(app, page, width, height, file) {
  await app.evaluate(({ BrowserWindow }, bounds) => {
    const current = BrowserWindow.getAllWindows().find((win) => win.isVisible());
    current.unmaximize();
    current.setBounds({ x: 0, y: 0, ...bounds });
  }, { width, height });
  await page.waitForTimeout(500);
  const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, scale: devicePixelRatio }));
  await page.screenshot({ path: file, timeout: 12000 });
  return { requested: [width, height], viewport, image: path.basename(file) };
}

module.exports = { lab, profile, launch, command, webview, capture };
