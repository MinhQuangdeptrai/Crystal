'use strict';
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve('.crystal-local/m1-code-oss/node_modules');
const manifest = require('../release/current-candidate.json');
const sha = (f) => require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
assert.equal(sha(manifest.inventory), manifest.inventorySha256);
assert.equal(sha(manifest.executable), manifest.executableSha256);
assert.equal(Object.keys(JSON.parse(fs.readFileSync(manifest.inventory))).length, manifest.files);
const baseline = JSON.parse(fs.readFileSync('.crystal-local/m7/payload-c-12.json'));
const candidate = JSON.parse(fs.readFileSync(manifest.inventory));
const changed = [...new Set([...Object.keys(baseline), ...Object.keys(candidate)])]
  .filter(file=>baseline[file]!==candidate[file]).sort();
assert.deepEqual(changed,['arduino.cjs','embedded-manager.cjs','embedded.cjs','firmware.cjs','package.json']
  .map(file=>'resources/app/extensions/crystal-foundation/'+file));
console.log('c-12 delta verified',changed.length,'files');
(async () => {
  for (const [pkg, version, revision] of [
    ['playwright', '1.61.1', '1228'],
    ['playwright-core', '1.61.0-alpha-2026-06-04', '1226'],
  ]) {
    const entry = path.join(root, pkg);
    const r = require('node:module').createRequire(require.resolve(entry));
    const core = path.dirname(r.resolve('playwright-core/package.json'));
    assert.equal(r('playwright-core/package.json').version, version);
    const list = require(path.join(core, 'browsers.json')).browsers;
    for (const name of ['chromium', 'chromium-headless-shell']) {
      const record = list.find((b) => b.name === name);
      assert.equal(record.revision, revision);
      const chromium = require(entry).chromium;
      const exe =
        name === 'chromium'
          ? chromium.executablePath()
          : path.resolve(
              chromium.executablePath(),
              '../../../chromium_headless_shell-' +
                revision +
                '/chrome-headless-shell-win64/chrome-headless-shell.exe',
            );
      assert.ok(fs.existsSync(exe), exe);
      const browser = await chromium.launch({ headless: true, executablePath: exe });
      try {
        assert.equal(browser.version(), record.browserVersion);
        console.log(pkg, version, name, revision, browser.version());
      } finally {
        await browser.close();
      }
    }
  }
})();
