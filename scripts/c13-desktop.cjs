'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { _electron } = require('../.crystal-local/m1-code-oss/node_modules/playwright');
const { command } = require('./m7-desktop.cjs');
const base = path.resolve('.crystal-local/c13'),
  dir = path.join(base, 'clean'),
  root = path.join(base, 'SketchLab');
const stage = process.argv[2];
assert.ok(['c-12', 'c-13'].includes(stage));
const exe = path.resolve('.crystal-local/m7/package-' + stage + '/Crystal.exe');
const live = process.argv.includes('--live');
const data = path.join(base, 'ui'),
  extensions = live ? path.resolve('.crystal-local/m1-runtime/extensions') : path.join(base, 'extensions');
for (const d of [root, data + '/User', extensions]) fs.mkdirSync(d, { recursive: true });
const settings = data + '/User/settings.json';
if (!fs.existsSync(settings))
  fs.writeFileSync(
    settings,
    JSON.stringify({
      'telemetry.telemetryLevel': 'off',
      'extensions.autoUpdate': false,
      'extensions.autoCheckUpdates': false,
      'workbench.tips.enabled': false,
      'window.dialogStyle': 'custom',
      'window.restoreWindows': 'all',
    }),
  );
const env = { ...process.env, LOCALAPPDATA: dir, CLAUDE_CONFIG_DIR: path.join(base, 'claude') };
delete env.ELECTRON_RUN_AS_NODE;
if (live) {
  assert.equal(stage, 'c-13');
  env.CLAUDE_CONFIG_DIR = path.resolve('.crystal-local/m1-runtime/claude-config');
  assert.ok(fs.existsSync(env.CLAUDE_CONFIG_DIR));
} else
  for (const key of Object.keys(env))
    if (/^(ANTHROPIC|GOOGLE|GEMINI|AGY|ANTIGRAVITY)_/i.test(key)) delete env[key];
async function main() {
  const app = await _electron.launch({
    executablePath: exe,
    cwd: path.dirname(exe),
    env,
    args: ['--user-data-dir', data, '--extensions-dir', extensions, root],
    timeout: 50000,
  });
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(5500);
    const state = await app.evaluate(({ app }) => ({
      exe: app.getPath('exe'),
      data: app.getPath('userData'),
      pid: process.pid,
    }));
    assert.equal(state.exe.toLowerCase(), exe.toLowerCase());
    assert.equal(state.data.toLowerCase(), data.toLowerCase());
    const L = (s) => page.locator(s),
      key = (k) => page.keyboard.press(k),
      wait = (n) => page.waitForTimeout(n),
      cmd = (t) => command(page, t);
    await L('.monaco-workbench').waitFor({ timeout: 35000 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.name + ' ' + e.message.slice(0, 100)));
    const shot = async (name) => {
      await wait(600);
      const png = await app.evaluate(async ({ BrowserWindow }) =>
        (
          await BrowserWindow.getAllWindows()
            .find((w) => w.isVisible())
            .capturePage()
        )
          .toPNG()
          .toString('base64'),
      );
      assert.ok(png.length > 10000);
      fs.writeFileSync('evidence/c13/' + name + '.png', Buffer.from(png, 'base64'));
    };
    const frame = async (selector) => {
      for (let n = 0; n < 35; n++) {
        for (const f of page.frames())
          if (
            await f
              .locator(selector)
              .first()
              .isVisible()
              .catch(() => false)
          )
            return f;
        await wait(150);
      }
      throw Error('Missing frame ' + selector);
    };
    const click = async (id) => {
      const s = '[data-action="' + id + '"]';
      await (await frame(s)).locator(s).first().click();
      await wait(450);
    };
    const quick = L('.quick-input-widget:visible input:visible');
    const pick = async (text) => {
      await quick.fill(text);
      await wait(350);
      await quick.press('Enter');
      await wait(400);
    };
    const info = async () => ({
      title: await page.title(),
      tabs: await L('.part.activitybar [role=tab]').evaluateAll((a) =>
        a.map((x) => x.getAttribute('aria-label')),
      ),
      dialog: await L(
        '.monaco-dialog-box:visible,.notifications-toasts:visible,.quick-input-widget:visible',
      ).allInnerTexts(),
      errors,
    });
    const size = async (width) => {
      const sash = L('.monaco-sash.vertical:not(.disabled)').first();
      const box = await sash.boundingBox();
      const sidebar = await L('.part.sidebar').boundingBox();
      await page.mouse.move(box.x + 2, box.y + 60);
      await page.mouse.down();
      await page.mouse.move(box.x + 2 + width - sidebar.width, box.y + 60, { steps: 12 });
      await page.mouse.up();
      await wait(400);
      return (await L('.part.sidebar').boundingBox()).width;
    };
    const kit = {
      app,
      page,
      L,
      key,
      wait,
      cmd,
      shot,
      frame,
      click,
      quick,
      pick,
      info,
      size,
      root,
      base,
      assert,
      fs,
      path,
    };
    const log = (data) => fs.appendFileSync(base + '/desktop.log', JSON.stringify(data) + '\n');
    await wait(2200);
    log({ stage, pid: state.pid, ...(await info()) });
    for (let n = 0; n < 9000; n++) {
      await wait(200);
      const request = base + '/step.txt';
      if (!fs.existsSync(request)) continue;
      const step = fs.readFileSync(request, 'utf8').trim();
      fs.unlinkSync(request);
      if (step === 'close') break;
      if (!/^[a-z0-9-]+$/.test(step)) continue;
      if (step.startsWith('send-') && (!live || !process.argv.includes('--approved-turns') ||
          (step === 'send-agy-second' && !process.argv.includes('--approved-second-agy')))) {
        log({ step, error: 'No approved turn budget' });
        continue;
      }
      try {
        const file = path.resolve('scripts/c13-steps/' + step + '.cjs');
        delete require.cache[file];
        log({ step, result: await require(file)(kit), errors });
      } catch (e) {
        log({ step, error: e.message.slice(0, 350), state: await info() });
      }
    }
  } finally {
    await app.close();
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 300));
  process.exitCode = 1;
});
