'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { profile, launch, command, webview, capture, lab } = require('./m7-desktop.cjs');

async function verify() {
  const stage = process.argv[2] || 'b';
  const dir = profile();
  const storage = path.join(dir, 'data/User/globalStorage/crystal.crystal-foundation');
  fs.mkdirSync(storage, { recursive: true });
  const file = path.join(storage, 'brain-events.jsonl');
  const base = { bytes: 151, at: Date.now(), agent: 'claude', scope: 'a'.repeat(64), mode: 'mcp', status: 'retrieved' };
  fs.writeFileSync(file, JSON.stringify(base) + '\n' + JSON.stringify({ ...base, mode: 'hook', bytes: 900 }) + '\n');
  const { app, page } = await launch(stage, dir);
  let actual;
  try {
    await page.locator('.part.statusbar').getByText('Vibe Mode', { exact: true }).first().waitFor({ timeout: 16000 });
    await command(page, 'Crystal: Open Usage');
    const view = webview(page);
    await view.getByRole('heading', { name: 'Usage', exact: true }).waitFor({ timeout: 14000 });
    await view.getByText(/Last local refresh/).waitFor({ timeout: 8000 });
    assert.equal(await view.getByText(/Last provider refresh unavailable/).count(), 3);
    assert.ok(await view.getByText('No completed MCP calls in this selection.').isVisible());
    await view.getByRole('button', { name: 'Show retained history' }).click();
    const first = view.getByRole('row').filter({ hasText: 'Claude Code' });
    await first.getByRole('cell', { name: '151', exact: true }).waitFor();
    fs.appendFileSync(file, JSON.stringify({ ...base, bytes: 42, agent: 'antigravity' }) + '\n');
    assert.equal(await view.getByRole('row').filter({ hasText: 'Antigravity' }).count(), 0);
    await view.getByRole('button', { name: 'Refresh local activity' }).click();
    await view.getByRole('row').filter({ hasText: 'Antigravity' })
      .getByRole('cell', { name: '42', exact: true }).waitFor({ timeout: 8000 });
    await view.getByRole('button', { name: 'Filter by project' }).click();
    await page.getByRole('option', { name: 'All recorded project scopes' }).click();
    const dir = path.join(lab, 'screens-' + stage);
    fs.mkdirSync(dir, { recursive: true });
    actual = await capture(app, page, 1100, 780, path.join(dir, 'usage.png'));
    assert.ok(await view.locator('main').evaluate((el) => el.ownerDocument.documentElement.scrollWidth <= el.ownerDocument.documentElement.clientWidth));
  } finally {
    await app.close();
  }
  const result = { stage, syntheticLog: true, offline: true, hookExcluded: true, filter: true, refreshed: true, screenshot: actual };
  fs.mkdirSync('evidence/m7', { recursive: true });
  fs.writeFileSync('evidence/m7/b.json', JSON.stringify(result, null, 2) + '\n');
  console.log(result);
}
verify().catch((error) => {
  console.error(error.message.slice(0, 500));
  process.exitCode = 1;
});
