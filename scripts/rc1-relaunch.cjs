'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
process.argv.push('--installed');
const { start, base, dump } = require('./m5-desktop.cjs');
async function relaunch() {
  const profile = fs.mkdtempSync(path.join(base, 'reinstall-'));
  const { app, page, pid, startupMs } = await start(profile, null);
  try {
    const mode = page.locator('.part.statusbar').getByText(/Developer Mode|Vibe Mode/).first();
    await mode.waitFor({ timeout: 16000 });
    assert.ok(await mode.isVisible());
    dump('reinstalled-smoke', { pid, startupMs, mode: true, at: Date.now() });
  } finally {
    await app.close();
  }
}
relaunch().catch((err) => {
  console.error(err.message.slice(0, 200));
  process.exitCode = 1;
});
