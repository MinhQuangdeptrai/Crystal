'use strict';
const { launch } = require('./m1-launch.cjs');
const { root } = require('./m3-fixture.cjs');
const { dump, wait } = require('./m5-desktop.cjs');
const path = require('node:path'),
  fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
async function main() {
  const { app, page } = await launch({ disableVendors: true });
  const widget = page.locator('.quick-input-widget:visible');
  const input = widget.locator('input:visible');
  const command = async (title) => {
    await page.locator('.part.activitybar [role=tab]').first().focus();
    await page.keyboard.press('F1');
    await input.fill('>' + title);
    await widget
      .getByRole('option', { name: new RegExp('^' + title) })
      .first()
      .click();
    await wait(850);
  };
  try {
    const result = { at: Date.now(), pid: await app.evaluate(() => process.pid) };
    await page
      .locator('.part.statusbar')
      .getByText(/Developer Mode|Vibe Mode/)
      .first()
      .waitFor({ timeout: 16000 });
    await command('Crystal: Vibe Mode');
    const inspector = page.getByRole('tree', { name: 'Context Inspector', exact: true });
    await inspector.getByText('Manual retrieval', { exact: true }).waitFor();
    for (const label of ['Claude Code', 'Antigravity']) {
      const row = inspector.getByText(label, { exact: true }).first();
      await row.focus().catch(() => {});
      await row.click();
      await wait(180);
      const node = row.locator('xpath=ancestor::*[@role="treeitem"][1]');
      if ((await node.getAttribute('aria-expanded')) === 'false') await page.keyboard.press('ArrowRight');
      await wait(500);
      const content = await inspector.innerText();
      result[label] = {
        explicit: content.includes('Read-only · explicit request'),
        off: content.includes('Automatic hook') && content.includes('Off'),
        modelUnverified: content.includes('Unverified for this session'),
      };
      if ((await node.getAttribute('aria-expanded')) === 'true')
        await node.locator('.monaco-tl-twistie').click();
    }
    const vibe = page.getByRole('tree', { name: 'Vibe Workspace', exact: true });
    result.unavailable = await vibe.getByText('Unavailable', { exact: true }).count();
    await command('Crystal: Developer Mode');
    await command('Crystal: Review Active File');
    await wait(700);
    result.scm = /Changes|Source Control/.test(await page.locator('.part.sidebar').innerText());
    const file = 'foundation/extension.cjs';
    const tmp = path.join(root, 'foundation', 'before-m5.cjs');
    const before = execFileSync('git', ['show', 'b87936e:extensions/crystal-foundation/extension.cjs']);
    fs.writeFileSync(tmp, before, { flag: 'wx' });
    try {
      const open = async (name) => {
        await page.locator('.part.activitybar [role=tab]').first().focus();
        await page.keyboard.press('Control+p');
        await input.fill('foundation/' + name);
        await widget.getByText(name, { exact: true }).first().click();
        await wait(700);
      };
      await open('before-m5.cjs');
      await page.keyboard.press('Escape');
      await open('extension.cjs');
      await command('File: Compare Active File With...');
      await input.waitFor();
      await input.fill('before-m5.cjs');
      await widget.getByText('before-m5.cjs', { exact: true }).first().click();
      await wait(1300);
      const diff = page.locator('.monaco-diff-editor:visible');
      const text = (await diff.allInnerTexts()).join(' ').replaceAll('\u00a0', ' ');
      result.before = text.includes('Crystal Diagnostics');
      result.after = text.includes('Crystal Workspace Diagnostics');
      result.path = file;
      await page.keyboard.press('Control+w');
    } finally {
      if (fs.readFileSync(tmp).equals(before)) fs.unlinkSync(tmp);
    }
    console.log(result);
    dump('review', result);
    assert.ok(result.scm && result.before && result.after);
  } finally {
    await app.close();
  }
}
main().catch((e) => {
  console.error(
    e.message.slice(0, 170),
    e.stack.split('\n').find((l) => l.includes('m5-review')),
  );
  process.exitCode = 1;
});
