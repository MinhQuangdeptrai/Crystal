'use strict';
const { launch } = require('./m1-launch.cjs'),
  { base } = require('./rc1-build.cjs'),
  { root } = require('./m3-fixture.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function test() {
  const { app, page } = await launch({ installed: true, disableVendors: true });
  const target = await app.evaluate(({ app }) => ({ exe: app.getPath('exe'), pid: process.pid }));
  assert.equal(target.exe, path.join(base, 'installed/Crystal.exe'));
  const r = { pid: target.pid, at: Date.now() };
  const save = () => fs.writeFileSync('evidence/rc1/smoke.json', JSON.stringify(r, null, 2) + '\n');
  const widget = page.locator('.quick-input-widget:visible'),
    input = widget.locator('input:visible');
  const focus = () => page.locator('.part.activitybar [role=tab]').first().focus();
  const command = async (label) => {
    await focus();
    await page.keyboard.press('F1');
    await input.fill('>' + label);
    await widget
      .getByRole('option', { name: new RegExp('^' + label) })
      .first()
      .click();
    await wait(800);
  };
  const pathToFile = path.join(root, 'rc1-editor.txt');
  try {
    const bar = page.locator('.part.statusbar');
    await bar
      .getByText(/Developer Mode|Vibe Mode/)
      .first()
      .waitFor({ timeout: 16000 });
    await command('Crystal: Vibe Mode');
    const tree = page.getByRole('tree', { name: 'Vibe Workspace', exact: true });
    await tree.waitFor();
    r.vibe = await tree.getByText('Project Brain', { exact: true }).isVisible();
    await command('Crystal: Developer Mode');
    r.developer = (await bar.innerText()).includes('Developer Mode');
    save();
    fs.writeFileSync(pathToFile, 'RC1', { flag: 'wx' });
    await focus();
    await page.keyboard.press('Control+p');
    await input.fill('rc1-editor.txt');
    await widget.getByText('rc1-editor.txt', { exact: true }).first().click();
    await page.waitForFunction(() => document.title.includes('rc1-editor.txt'));
    await wait(500);
    await page.keyboard.press('Control+End');
    await page.keyboard.insertText(' saved');
    await page.keyboard.press('Control+s');
    await wait(900);
    r.editor = fs.readFileSync(pathToFile, 'utf8').trim() === 'RC1 saved';
    save();
    const sidebar = page.locator('.part.sidebar');
    const scm = page.locator('.part.activitybar').getByRole('tab', { name: /Source Control/ }).first();
    await scm.waitFor();
    if ((await scm.getAttribute('aria-selected')) !== 'true') await scm.click();
    await wait(1200);
    r.view = /source control/i.test(await sidebar.innerText());
    r.refreshButtons = await sidebar.locator('.codicon-refresh:visible').count();
    r.hasChanges = /changes/i.test(await sidebar.innerText());
    save();
    if (r.refreshButtons) await sidebar.locator('.codicon-refresh:visible').first().click();
    const changed = sidebar.getByText('rc1-editor.txt', { exact: true }).first();
    await changed.waitFor({ state: 'visible', timeout: 12000 });
    r.scm = (await scm.getAttribute('aria-selected')) === 'true' && await changed.isVisible();
    r.gitStatus = require('node:child_process').execFileSync('git', ['status', '--short', '--', 'rc1-editor.txt'], { cwd: root, encoding: 'utf8' }).trim();
    assert.equal(r.gitStatus, '?? rc1-editor.txt');
    save();
    await focus();
    await page.keyboard.press('Control+Shift+Backquote');
    await wait(1700);
    await page.locator('.terminal-wrapper .xterm:visible').first().waitFor();
    await wait(1500);
    const check = path.join(root, 'rc1-terminal.txt');
    assert.ok(!fs.existsSync(check));
    const active = await page.evaluate(() =>
      document.activeElement.classList.contains('xterm-helper-textarea'),
    );
    if (active) {
      await page.keyboard.type(
        "node -e \"require('fs').writeFileSync('rc1-terminal.txt','terminal-ok',{flag:'wx'})\"",
      );
      await page.keyboard.press('Enter');
      for (let i = 0; i < 35 && !fs.existsSync(check); i++) await wait(200);
      r.terminal = fs.existsSync(check) && fs.readFileSync(check, 'utf8') === 'terminal-ok';
      if (r.terminal) fs.unlinkSync(check);
    }
    save();
    await command('Terminal: Kill the Active Terminal Instance').catch(() => page.keyboard.press('Escape'));
    const cfg = JSON.parse(fs.readFileSync(path.join(root, '.vscode/launch.json'))).configurations[0];
    assert.equal(cfg.program, path.join(root, 'smoke.cjs'));
    assert.ok(cfg.stopOnEntry);
    assert.equal(
      fs.readFileSync(cfg.program, 'utf8').replaceAll('\r', '').trim(),
      'const marker = "crystal-m1-smoke";\nconsole.log(marker);\n// Saved through the Crystal M1 editor.',
    );
    await focus();
    await page.keyboard.press('F5');
    await page.locator('.debug-toolbar:visible').first().waitFor({ timeout: 14000 });
    await page.waitForFunction(() => document.title.includes('smoke.cjs'), null, { timeout: 14000 });
    r.debugPaused =
      (await page
        .locator('.debug-toolbar:visible')
        .getByRole('button', { name: /Continue/ })
        .first()
        .isVisible()) || (await page.locator('.debug-toolbar .codicon-debug-continue:visible').count()) > 0;
    save();
    await page.keyboard.press('F5');
    await wait(1800);
    r.debugEnded = !(await page.locator('.debug-toolbar:visible').first().isVisible());
    for (const key of ['editor', 'vibe', 'developer', 'scm', 'terminal', 'debugPaused', 'debugEnded'])
      assert.equal(r[key], true, key);
  } finally {
    save();
    console.log(r);
    await app.close();
    if (fs.existsSync(pathToFile) && r.editor && fs.readFileSync(pathToFile, 'utf8').trim() === 'RC1 saved')
      fs.unlinkSync(pathToFile);
  }
}
test().catch((e) => {
  console.error(
    e.message.slice(0, 130),
    e.stack.split('\n').find((s) => s.includes('rc1-smoke')),
  );
  process.exitCode = 1;
});
