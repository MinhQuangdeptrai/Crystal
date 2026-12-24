'use strict';
// Scoped packaged checks only. Never type in a vendor webview or interact with approvals.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { launch, root } = require('./m1-launch.cjs');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const evidence = [];
const storage = path.join(root, 'user-data/User/globalStorage/crystal.crystal-foundation');
const noGrants = () => assert.ok(!fs.readdirSync(storage).some((n) => n.startsWith('integration-')));
function host(launcher) {
  const expected = path.resolve(root, '../VSCode-win32-x64/Crystal.exe');
  const script =
    "$p=Get-CimInstance Win32_Process -Filter \"Name='Crystal.exe' AND ParentProcessId=" +
    Number(launcher) +
    "\" | Where-Object { $_.CommandLine.Contains('m1-runtime') }; $p.ProcessId; $p.ExecutablePath";
  const [pid, target] = execFileSync('pwsh', ['-NoProfile', '-Command', script], {
    encoding: 'utf8',
    windowsHide: true,
  })
    .trim()
    .split(/\r?\n/);
  assert.equal(target, expected);
  return Number(pid);
}
async function run(stage) {
  noGrants();
  const { app, page } = await launch({ disableVendors: stage === 'offline' });
  const result = { stage, launcher: app.process().pid, started: Date.now(), checks: [] };
  evidence.push(result);
  let step = 'startup';
  const passed = (name) => {
    result.checks.push(name);
    console.log('PASS', name);
  };
  const widget = page.locator('.quick-input-widget:visible');
  const input = widget.locator('input:visible');
  const tree = page.getByRole('tree', { name: 'Vibe Workspace', exact: true });
  const inspector = page.getByRole('tree', { name: 'Context Inspector', exact: true });
  const bar = page.locator('.part.statusbar');
  const status = (mode) => bar.getByText(mode + ' Mode', { exact: false }).first();
  async function command(label, opensPicker = false) {
    step = label;
    await page.locator('.part.activitybar [role=tab]').first().focus();
    await page.keyboard.press('F1');
    await input.fill('>' + label);
    await widget
      .getByRole('option', { name: new RegExp('^' + label) })
      .first()
      .click();
    if (!opensPicker) await widget.waitFor({ state: 'hidden' });
    await wait(500);
  }
  async function open(file) {
    step = 'open ' + file;
    await page.locator('.part.activitybar [role=tab]').first().focus();
    await page.keyboard.press('Control+p');
    await input.fill(file);
    await widget.getByText(file, { exact: true }).first().click();
    await widget.waitFor({ state: 'hidden' });
    await page.waitForFunction((f) => document.title.includes(f), file);
    await wait(500);
  }
  async function vendor(key) {
    step = key + ' native composer';
    const area = page.locator(key === 'claude' ? '.part.auxiliarybar' : '.part.sidebar');
    await area.waitFor();
    await area
      .locator('.title-label')
      .filter({ hasText: key === 'claude' ? 'Claude Code' : 'Antigravity' })
      .waitFor({ state: 'attached' });
    for (let i = 0; i < 20; i++) {
      for (const f of page.frames().slice(1)) {
        const box = f.getByLabel('Message input', { exact: true });
        if (
          (await box.count()) !== 1 ||
          !(await f.getByRole('button', { name: 'Send message', exact: true }).isVisible())
        )
          continue;
        const rect = await box.boundingBox();
        if (
          rect &&
          rect.width > 10 &&
          rect.height > 10 &&
          (await area.evaluate((el, r) => {
            const p = el.getBoundingClientRect();
            const x = r.x + r.width / 2,
              y = r.y + r.height / 2;
            return (
              x > p.left && x < p.right && y > p.top && y < p.bottom && x < innerWidth && y < innerHeight
            );
          }, rect))
        )
          return passed(step);
      }
      await wait(400);
    }
    throw Error('No visible vendor composer');
  }
  async function vibe() {
    step = 'Vibe layout';
    await status('Vibe').waitFor();
    await tree.waitFor();
    await inspector.waitFor();
    for (const label of [
      'Claude Code',
      'Antigravity',
      'Project Brain',
      'Attach context manually',
      'Source Control',
      'Preview',
      'Terminal',
    ])
      await tree.getByText(label, { exact: true }).first().waitFor();
    await inspector.getByText('Manual retrieval', { exact: true }).waitFor();
    assert.ok((await inspector.innerText()).includes('Off'));
    passed(step);
  }
  try {
    result.host = host(result.launcher);
    await bar
      .getByText(/Developer Mode|Vibe Mode/)
      .first()
      .waitFor({ timeout: 15000 });
    await wait(1500);
    result.initial = (await status('Vibe').isVisible()) ? 'vibe' : 'developer';
    if (stage === 'web') {
      const { once } = require('node:events');
      const route = '/' + require('node:crypto').randomUUID();
      const title = 'Crystal M4 local preview';
      let requested = false;
      const server = require('node:http').createServer((req, res) => {
        if (req.url !== route) {
          res.writeHead(404).end();
          return;
        }
        requested = true;
        res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
        res.end('<!doctype html><title>' + title + '</title><h1>' + title + '</h1>');
      });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      try {
        await open('smoke.cjs');
        await command('Crystal: Preview', true);
        await input.waitFor();
        assert.ok(!(await input.inputValue()).startsWith('>'));
        await input.fill('http://127.0.0.1:' + server.address().port + route);
        await input.press('Enter');
        for (let i = 0; i < 40 && !requested; i++) await wait(250);
        assert.ok(requested);
        passed('Loopback HTTP request');
        const tab = page.getByRole('tab', { name: /Crystal M4 local preview/ }).first();
        await tab.waitFor();
        passed('Browser title');
        await tab.click({ button: 'middle' });
        await wait(500);
      } finally {
        server.close();
        server.closeAllConnections();
      }
    } else if (stage === 'compact') {
      const window = await app.browserWindow(page);
      const original = await window.evaluate((w) => ({
        maximized: w.isMaximized(),
        bounds: w.getNormalBounds(),
      }));
      try {
        if (original.maximized) await window.evaluate((w) => w.unmaximize());
        await wait(450);
        await window.evaluate((w) => w.setSize(1100, 780));
        await wait(700);
        result.bounds = await window.evaluate((w) => w.getSize());
        console.log(
          'Window bounds',
          result.bounds,
          await window.evaluate((w) => [w.isMaximized(), w.getMinimumSize()]),
        );
        assert.ok(result.bounds[0] <= 1120);
        await command('Crystal: Vibe Mode');
        await vibe();
        await vendor('claude');
        for (const action of ['Find a file', 'Recent workspaces']) {
          step = action;
          await tree.getByText(action, { exact: true }).click();
          await input.waitFor();
          await page.keyboard.press('Escape');
          await widget.waitFor({ state: 'hidden' });
          passed(action + ' picker');
        }
        await command('Crystal: Developer Mode');
        await status('Developer').waitFor();
        passed('Narrow window mode switch');
      } finally {
        await window.evaluate((w, s) => {
          w.setBounds(s.bounds);
          if (s.maximized) w.maximize();
        }, original);
        await wait(500);
      }
    } else if (stage === 'offline') {
      if (result.initial === 'vibe') await command('Crystal: Developer Mode');
      const groups = page.locator('.part.editor .editor-group-container:visible');
      const initialCount = await groups.count();
      if (initialCount !== 2) throw Error('Expected the two original fixture groups');
      const columns = async () => {
        const bounds = await groups.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().x));
        assert.equal(bounds.length, 2);
        return Math.abs(bounds[1] - bounds[0]) > 50;
      };
      assert.equal(await columns(), true);
      await command('Crystal: Vibe Mode');
      await vibe();
      assert.equal(await tree.getByText('Unavailable', { exact: true }).count(), 2);
      passed('Both disabled vendors shown unavailable');
      await tree.getByText('Attach context manually', { exact: true }).click();
      await input.waitFor();
      await page.keyboard.press('Escape');
      passed('Manual lookup available without agents');
      await command('View: Two Rows Editor Layout');
      assert.equal(await columns(), false);
      await command('Crystal: Developer Mode');
      assert.equal(await columns(), true);
      await command('Crystal: Vibe Mode');
      assert.equal(await columns(), false);
      passed('Per-mode editor orientation round trip');
      await command('View: Three Columns Editor Layout');
      await command('Crystal: Developer Mode');
      assert.equal(await groups.count(), 3);
      assert.equal(await groups.last().getByRole('tab').count(), 0);
      await command('View: Two Columns Editor Layout');
      passed('Different editor group count preserved');
    } else if (stage === 'enter') {
      if (result.initial !== 'developer') await command('Crystal: Developer Mode');
      await open('smoke.cjs');
      await command('Crystal: Vibe Mode');
      await vibe();
      await vendor('claude');
      await command('Crystal: Vibe Mode');
      await vibe();
      await tree.getByText('Claude Code', { exact: true }).click();
      await vendor('claude');
      await command('Crystal: Claude Sessions');
      await page.getByRole('tree', { name: 'Vibe Workspace', exact: true }).waitFor({ state: 'hidden' });
      await page
        .locator('.part.sidebar .title-label')
        .getByText(/Claude Code: Sessions/i)
        .first()
        .waitFor();
      passed('Claude sessions view opened');
      await command('Crystal: Open Antigravity');
      await vendor('antigravity');
      await vendor('claude');
      await command('Crystal: Antigravity Conversations');
      await page
        .locator('.part.sidebar .title-label')
        .filter({ hasText: 'Antigravity' })
        .waitFor({ state: 'attached' });
      let searchVisible = false;
      for (let i = 0; i < 20 && !searchVisible; i++) {
        await wait(300);
        searchVisible = (
          await Promise.all(
            page
              .frames()
              .map((f) => f.getByPlaceholder('Search for conversations...', { exact: true }).isVisible()),
          )
        ).some(Boolean);
      }
      assert.ok(searchVisible);
      passed('Antigravity native conversation picker');
      await page.keyboard.press('Escape');
      await command('Crystal: Switch Workspace Mode');
      await status('Developer').waitFor();
      await tree.waitFor({ state: 'hidden' });
      await page.locator('.part.sidebar .explorer-viewlet:visible').first().waitFor();
      passed('Developer explorer');
      await status('Developer').click();
      await vibe();
      await vendor('claude');
    } else if (stage === 'restore') {
      assert.equal(result.initial, 'vibe');
      await vibe();
      await vendor('claude');
      await tree.getByText('Project Brain', { exact: true }).click();
      await page.getByRole('tree', { name: 'Crystal Brain', exact: true }).waitFor();
      passed('Project Brain');
      await open('smoke.cjs');
      await command('Crystal: Review Active File');
      await page.locator('.monaco-diff-editor:visible').first().waitFor();
      passed('Git working tree diff');
      await page.keyboard.press('Control+w');
      await open('smoke.cjs');
      await command('Crystal: Preview', true);
      await input.waitFor();
      assert.ok(!(await input.inputValue()).startsWith('>'));
      await page.keyboard.press('Escape');
      passed('Web preview URL prompt cancelled');
      await widget.waitFor({ state: 'hidden' });
      await wait(500);
      await command('Crystal: Vibe Mode');
      await tree.getByText('Source Control', { exact: true }).click();
      step = 'SCM tree';
      await page.locator('.part.sidebar').getByText('Changes', { exact: true }).first().waitFor();
      passed('Source Control');
      await open('registry-smoke.md');
      await command('Crystal: Preview');
      await page.waitForFunction(() => document.querySelectorAll('.editor-group-container').length >= 2);
      await page
        .getByRole('tab', { name: /Preview registry-smoke/ })
        .first()
        .waitFor();
      passed('Markdown preview');
      await page
        .getByRole('tab', { name: /Preview registry-smoke/ })
        .first()
        .click({ button: 'middle' });
      await wait(700);
      await command('Crystal: Vibe Mode');
      await tree.getByText('Terminal', { exact: true }).click();
      step = 'terminal panel';
      await page.locator('.terminal-wrapper .xterm:visible').first().waitFor();
      passed('Integrated terminal');
      await page.keyboard.press('Control+j');
      await command('Crystal: Developer Mode');
      await status('Developer').waitFor();
      await tree.waitFor({ state: 'hidden' });
      await page.locator('.part.sidebar .explorer-viewlet:visible').first().waitFor();
      passed('Developer restored');
    } else {
      assert.equal(result.initial, 'developer');
      await page.locator('.part.sidebar .explorer-viewlet:visible').first().waitFor();
      assert.equal(await tree.count(), 0);
      passed('Developer restart');
    }
    noGrants();
    result.finished = Date.now();
  } catch (e) {
    const ui = await page.locator('.monaco-workbench').innerText();
    console.log({
      aux: await page.locator('.part.auxiliarybar:visible').count(),
      agyTabs: await page.getByRole('tab', { name: 'Antigravity', exact: true }).count(),
      panels: await page
        .locator('.part.auxiliarybar [role=tab]')
        .evaluateAll((els) => els.map((e) => e.getAttribute('aria-selected'))),
      frames: page.frames().length,
      notification: ui.includes('Restricted Mode'),
    });
    if (await widget.count())
      console.log(
        (await widget.innerText())
          .split('\n')
          .filter((l) => /^(Crystal|View:|Terminal:|No matching)/.test(l))
          .slice(0, 5),
      );
    console.log({
      stage,
      step,
      error: e.name,
      initial: result.initial,
      vibe: await tree.count(),
      inspector: await inspector.count(),
      status: await bar.getByText(/Developer Mode|Vibe Mode/).count(),
      sidebar: await page.locator('.part.sidebar:visible').count(),
      known: ui
        .split('\n')
        .filter((l) =>
          /^(VIBE WORKSPACE|CONTEXT INSPECTOR|CRYSTAL|SESSIONS|CLAUDE SESSIONS|SOURCE CONTROL|EXPLORER|Git diff|Agents|Manual retrieval|Crystal could not switch|Antigravity is unavailable|Claude Code is unavailable)/.test(
            l,
          ),
        )
        .map((l) => l.slice(0, 45))
        .slice(-10),
    });
    throw e;
  } finally {
    await app.close();
  }
}
(async () => {
  const extra = ['compact', 'web'].includes(process.argv[2]) ? process.argv[2] : undefined;
  if (process.argv[2] && !extra) return run(process.argv[2]);
  for (const stage of extra ? [extra] : ['enter', 'restore', 'developer', 'offline']) await run(stage);
  assert.equal(new Set(evidence.map((e) => e.host)).size, evidence.length);
  fs.mkdirSync(path.join(__dirname, '../evidence/m4'), { recursive: true });
  fs.writeFileSync(
    path.join(__dirname, '../evidence/m4/', (extra || 'workbench') + '.json'),
    JSON.stringify(evidence, null, 2) + '\n',
  );
})().catch((e) => {
  console.error(
    e.name,
    e.stack.split('\n').find((x) => x.includes('m4-workbench.cjs')),
  );
  process.exitCode = 1;
});
