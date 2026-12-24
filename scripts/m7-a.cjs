'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lab, profile, launch, command, webview, capture } = require('./m7-desktop.cjs');
const stage = process.argv[2] || 'a';
const mode = (page, name) => page.locator('.part.statusbar').getByText(name + ' Mode', { exact: true }).first();
const nav = (page) => page.getByRole('tree', { name: 'Vibe Workspace', exact: true });

async function main() {
  const dir = profile();
  const out = path.join(lab, 'screens-' + stage);
  fs.mkdirSync(out, { recursive: true });
  const result = { stage, sizes: [] };
  const first = await launch(stage, dir);
  const { app, page } = first;
  try {
    await mode(page, 'Vibe').waitFor({ timeout: 16000 });
    const view = webview(page);
    await view.getByRole('heading', { name: 'An IDE that understands your project.' }).waitFor({ timeout: 16000 });
    for (const name of ['Find Claude Code', 'Find Antigravity', 'Recent projects', 'Open project', 'Create project', 'Crystal Brain', 'Context Inspector', 'Usage', 'Browser']) {
      assert.ok(await view.getByRole('button', { name, exact: true }).isVisible(), name);
    }
    const states = await view.getByText('Unavailable', { exact: true }).count();
    assert.equal(states, 2);
    result.freshVibeAndBothMissing = true;
    for (const [width, height] of [[1920, 1080], [2560, 1600], [1100, 780]]) {
      const size = await capture(app, page, width, height, path.join(out, `home-${width}.png`));
      size.home = await view.locator('main').evaluate((main) => {
        const doc = main.ownerDocument;
        const buttons = Array.from(main.querySelectorAll('button'));
        return {
          width: doc.documentElement.clientWidth,
          noHorizontalScroll: doc.documentElement.scrollWidth <= doc.documentElement.clientWidth,
          buttonsReadable: buttons.every((button) => button.scrollWidth <= button.clientWidth + 1),
        };
      });
      assert.ok(size.home.noHorizontalScroll && size.home.buttonsReadable);
      result.sizes.push(size);
    }
    await view.getByRole('button', { name: 'Open project', exact: true }).focus();
    await page.keyboard.press('Tab');
    assert.equal(await view.locator('button:focus').innerText(), 'Create project');
    result.keyboard = true;
    await view.getByRole('button', { name: 'Recent projects' }).click();
    const recent = page.locator('.quick-input-widget:visible input:visible');
    await recent.waitFor({ timeout: 8000 });
    await page.keyboard.press('Escape');
    result.recentPicker = true;
    await view.getByRole('button', { name: 'Find Claude Code' }).click();
    const search = page.locator('.extensions-viewlet .suggest-input-container').first();
    await search.waitFor({ timeout: 10000 });
    await page.waitForFunction(() => {
      const search = document.querySelector('.extensions-viewlet .suggest-input-container');
      return search?.textContent.includes('anthropic.claude-code') ||
        search?.querySelector('textarea')?.value.includes('anthropic.claude-code');
    });
    result.officialInstallEntry = true;
    await command(page, 'Crystal: Vibe Mode');
    await nav(page).waitFor();
    await page.getByRole('tree', { name: 'Context Inspector', exact: true }).waitFor();
    await command(page, 'Crystal: Developer Mode');
    await mode(page, 'Developer').waitFor();
    await page.getByRole('tab', { name: /Explorer/ }).first().waitFor();
    result.developer = true;
    result.developerShot = await capture(app, page, 1100, 780, path.join(out, 'developer.png'));
  } finally {
    fs.writeFileSync(path.join(out, 'progress.json'), JSON.stringify(result, null, 2) + '\n');
    await app.close();
  }
  const second = await launch(stage, dir);
  try {
    await mode(second.page, 'Developer').waitFor({ timeout: 16000 });
    result.restoreDeveloper = true;
    await command(second.page, 'Crystal: Vibe Mode');
    await mode(second.page, 'Vibe').waitFor();
    await nav(second.page).waitFor();
    result.restoreVibe = true;
  } finally {
    await second.app.close();
  }
  fs.mkdirSync('evidence/m7', { recursive: true });
  const receipt = stage === 'installed' ? 'installed-home' : 'a';
  fs.writeFileSync('evidence/m7/' + receipt + '.json', JSON.stringify(result, null, 2) + '\n');
  console.log(result);
}

main().catch((error) => {
  console.error(error.message.slice(0, 600));
  process.exitCode = 1;
});
