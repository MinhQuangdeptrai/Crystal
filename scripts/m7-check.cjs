'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const hash = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const release = require('../release/m7.json');
const inventory = require('../release/m7-payload.json');
const rc1 = require('../release/rc1.json');
const receipt = (name) => JSON.parse(fs.readFileSync(path.join('evidence/m7', name + '.json')));
const dist = path.resolve('dist/m7');

assert.equal(hash(path.join(dist, release.installer.file)), release.installer.sha256);
assert.equal(fs.statSync(path.join(dist, release.installer.file)).size, release.installer.bytes);
assert.equal(hash('release/m7.sha256'), hash(path.join(dist, 'm7.sha256')));
for (const line of fs.readFileSync('release/m7.sha256', 'utf8').trim().split(/\r?\n/)) {
  const [expected, name] = line.split('  ');
  assert.equal(hash(path.join(dist, name)), expected);
  if (name !== release.installer.file) assert.equal(hash(path.join('release', name)), expected);
}
assert.equal(hash('release/m7-payload.json'), release.payload.sha256);
assert.equal(Object.keys(inventory).length, release.payload.files);
assert.equal(inventory['Crystal.exe'], rc1.payload.exeSha256);
assert.ok(!Object.keys(inventory).some((file) => /\.vsix$|\/extensions\/(?:anthropic\.|google\.|copilot\/)/i.test(file)));
console.log('PASS candidate manifest, installer hashes, upstream executable and paid-extension exclusions');

const onboarding = receipt('installed-home');
assert.ok(onboarding.freshVibeAndBothMissing && onboarding.keyboard && onboarding.officialInstallEntry &&
  onboarding.restoreDeveloper && onboarding.restoreVibe);
assert.equal(onboarding.sizes.length, 3);
for (const sample of onboarding.sizes) assert.ok(sample.home.noHorizontalScroll && sample.home.buttonsReadable);
for (const stage of ['install', 'remove']) {
  const s = receipt('setup-' + stage);
  const installed = stage === 'install';
  assert.equal(s.installerSha256, release.installer.sha256);
  assert.equal(s.exit, 0);
  assert.ok(s.protectedStateMatched);
  assert.ok([s.targetExists, s.shortcutExists, s.appPathExists, s.registryExists, s.appClassExists].every((f) => f === installed));
  if (installed) {
    assert.equal(s.authenticode, 'NotSigned');
    assert.equal(s.version, '0.2.0-alpha');
    assert.ok(s.payloadVerified && s.shortcutTargetMatched && s.appPathTargetMatched);
  }
}
console.log('PASS installed onboarding, mode restoration and isolated Windows installation/removal');

const usage = receipt('b');
assert.ok(usage.syntheticLog && usage.hookExcluded && usage.filter && usage.refreshed);
const browser = receipt('c-browser');
assert.ok(browser.sandbox && browser.besideHome && browser.navigation && browser.emulation &&
  browser.independentTabs && browser.restoredTabs);
const installedBrowser = receipt('installed-browser');
assert.ok(installedBrowser.developerTools && installedBrowser.viewportCapture && installedBrowser.connectionError);
console.log('PASS local usage and browser navigation evidence');

const project = receipt('project');
assert.ok(project.trusted && project.bothInstalled && project.git && project.review && project.claudeEditor && project.antigravityView);
const { limits, runs } = receipt('performance');
assert.equal(runs.length, 3);
assert.ok(runs.every((sample) => sample.startupMs <= limits.startupMs && sample.peakMiB <= limits.peakMiB &&
  sample.idleCpuPercent < limits.idleCpuPercent));
console.log('PASS installed Brain, Git review, vendor views and initial resource budgets');

const restored = receipt('restore');
assert.ok(restored.submitted === 0 && restored.claude && restored.antigravity && restored.preview);
assert.equal(restored.sizes.length, 3);
assert.ok(restored.sizes.every((entry) => entry.browserBarVisible));
for (const name of ['claude', 'antigravity']) {
  const live = receipt('live-' + name);
  assert.ok(live.submitted && live.exact && live.composerVisible && live.fixtureUnchanged && live.pid !== restored.pid);
}
console.log('PASS both real conversations and restored preview with zero repeat requests');
