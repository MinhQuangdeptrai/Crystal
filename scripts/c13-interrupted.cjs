'use strict';
const { profile, launch } = require('./m7-desktop.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const dir = profile(),
  root = path.join(dir, 'InterruptedLab'),
  source = path.join(process.env.LOCALAPPDATA, 'Crystal/Arduino');
fs.mkdirSync(root);
process.env.LOCALAPPDATA = path.join(dir, 'local');
const home = path.join(process.env.LOCALAPPDATA, 'Crystal/Arduino');
fs.mkdirSync(path.join(home, 'bin'), { recursive: true });
fs.mkdirSync(path.join(home, 'data'));
for (const file of fs.readdirSync(path.join(source, 'data')).filter((n) => n.includes('index.json')))
  fs.copyFileSync(path.join(source, 'data', file), path.join(home, 'data', file));
fs.writeFileSync(path.join(home, 'arduino-cli_1.6.1_Windows_64bit.zip'), 'interrupted');
(async () => {
  const { app, page } = await launch('c-13', dir, root);
  try {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.name));
    await page.locator('.part.activitybar a[aria-label^="Arduino"]').click();
    await page
      .getByText(/Board discovery stopped/)
      .first()
      .waitFor({ timeout: 24000 });

    const view = async () => {
      for (const frame of page.frames())
        if (await frame.locator('[data-action=board]').isVisible()) return frame;
      throw Error('No toolbar');
    };
    const panel = await view();
    const board = panel.locator('[data-action=board]');
    const file = path.join(home, 'bin/arduino-cli.exe');
    fs.writeFileSync(file, 'incomplete');
    await board.click();
    await page
      .getByText(/Arduino CLI unavailable/)
      .first()
      .waitFor({ timeout: 14000 });
    await panel.locator('[data-action=board]:enabled').waitFor();
    const png = await app.evaluate(async ({ BrowserWindow }) =>
      (await BrowserWindow.getAllWindows()[0].capturePage()).toPNG().toString('base64'),
    );
    fs.writeFileSync('evidence/c13/interrupted.png', Buffer.from(png, 'base64'));
    fs.copyFileSync(path.join(source, 'bin/arduino-cli.exe'), file);
    fs.cpSync(path.join(source, 'data/packages/builtin'), path.join(home, 'data/packages/builtin'), {
      recursive: true,
    });
    await board.click();
    await page
      .getByText(/No boards installed/)
      .first()
      .waitFor({ timeout: 18000 });
    await panel.locator('[data-action=board]:enabled').waitFor();
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({ pid: app.process().pid, missing: true, partial: true, recovered: true, errors }),
    );
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 350));
  process.exitCode = 1;
});
