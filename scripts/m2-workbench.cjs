const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { launch, root } = require('./m1-launch.cjs');
async function smoke() {
  const { page, app } = await launch();
  const command = async (label) => {
    await page.keyboard.press('F1');
    await page.locator('.quick-input-widget input:visible').fill('>Crystal Brain: ' + label);
    await page.getByRole('option', { name: new RegExp('^Crystal Brain: ' + label) }).click();
  };
  const input = page.locator('.quick-input-widget input:visible');
  const probe = path.join(root, 'fixture', 'crystal_m2_probe.cjs');
  let created = false;
  try {
    await command('Inspect Project Knowledge');
    const stats = page.getByText(/^\d+ files · \d+ symbols$/).first();
    await stats.waitFor({ timeout: 12000 }).catch(async (error) => {
      const text = await page.locator('body').innerText();
      console.log(
        text
          .split('\n')
          .filter((l) =>
            /Brain|[iI]ndex|SQLite|Restricted Mode|Git inventory|[Ww]orker|[Ww]aiting for index|symbols|excluded/.test(
              l,
            ),
          )
          .map((s) => s.slice(0, 100))
          .slice(0, 10),
      );
      throw error;
    });
    const before = await stats.innerText();
    console.log('Panel', before);
    fs.writeFileSync(probe, 'function isolatedM2Probe() { return 41; }\n', { flag: 'wx' });
    created = true;
    const count = Number(before.split(' ')[0]);
    await page
      .getByText(new RegExp('^' + (count + 1) + ' files ·'))
      .first()
      .waitFor({ timeout: 15000 });
    await command('Search Project Knowledge');
    await input.fill('isolatedM2Probe');
    await input.press('Enter');
    await page.getByText('Task context', { exact: true }).first().waitFor();
    const tree = page.getByRole('tree').filter({ has: page.getByText('Task context', { exact: true }) });
    const found = tree.getByText('crystal_m2_probe.cjs', { exact: true });
    await found.first().waitFor({ timeout: 4000 });
    await found.first().click();
    await page.waitForFunction(() => document.title.includes('crystal_m2_probe.cjs'));
    await page.keyboard.press('Control+w');
    fs.unlinkSync(probe);
    created = false;
    await page.getByText(before, { exact: true }).first().waitFor({ timeout: 15000 });
    console.log('File creation, search and deletion observed');
  } finally {
    if (created) fs.unlinkSync(probe);
    await app.close();
  }
}
smoke().catch((e) => {
  console.error(
    e.message.split('\n')[0].slice(0, 150),
    e.stack
      .split('\n')
      .filter((x) => x.includes('m2-workbench'))
      .at(-1),
  );
  process.exitCode = 1;
});
