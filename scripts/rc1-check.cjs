'use strict';
// Validate evidence and local release bytes without invoking a vendor or running Setup.
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const { out, hash } = require('./rc1-build.cjs');
const receipt = (n) => JSON.parse(fs.readFileSync('evidence/rc1/' + n + '.json'));
const release = require('../release/rc1.json'),
  payload = require('../release/rc1-payload.json');
assert.equal(release.payload.files, Object.keys(payload).length);
for (const line of fs.readFileSync('release/rc1.sha256', 'utf8').trim().split(/\r?\n/)) {
  const [expected, file] = line.split('  ');
  assert.equal(hash(path.join(out, file)), expected);
  if (file.startsWith('rc1')) assert.equal(hash(path.join('release', file)), expected);
}
assert.equal(hash(path.join(out, release.installer.file)), release.installer.sha256);
assert.equal(release.installer.sha256, receipt('build').sha256);
assert.equal(hash(release.installer.recipe), release.installer.recipeSHA256);
assert.equal(release.installer.compiledScriptSHA256, receipt('build').compiledScriptSHA256);
assert.equal(fs.statSync(path.join(out, release.installer.file)).size, release.installer.bytes);
assert.equal(hash('release/rc1.sha256'), hash(path.join(out, 'rc1.sha256')));
assert.equal(receipt('build').manifestSHA256, receipt('initial/build').manifestSHA256);
assert.notEqual(receipt('build').sha256, receipt('initial/build').sha256);
assert.equal(receipt('initial/setup-uninstall').snapshotMatches, false);
assert.equal(receipt('initial/restoration').restoredSnapshotMatches, true);
assert.equal(release.payload.sha256, hash('release/rc1-payload.json'));
assert.equal(release.payload.exeSha256, payload['Crystal.exe']);
assert.equal(release.installer.authenticode, 'NotSigned');
for (const n of receipt('native').native) assert.equal(payload[n.file], n.sha256.toLowerCase());
for (const n of receipt('native').notices)
  assert.equal(payload['resources/app/' + n.file], n.sha256.toLowerCase());
assert.ok(
  !Object.keys(payload).some((k) => /\.vsix$|extensions\/(?:anthropic\.|google\.|copilot\/)/i.test(k)),
);
console.log('PASS checksums, native files, notices and exclusions');
const live = receipt('live');
assert.ok(
  live.originalRestored &&
    live.grantsRemoved &&
    live.before.scope === live.after.scope &&
    live.before.evidence === live.after.evidence,
);
assert.ok(live.after.verified && live.before.verified && live.after.kinds.join() === 'architecture,decision');
for (const name of ['claude', 'antigravity']) {
  const { send, passed, last, testUnchanged, finalHash, original } = live[name];
  assert.ok(
    send.fresh &&
      send.pid !== live.before.pid &&
      passed.pid === send.pid &&
      testUnchanged &&
      passed.edited &&
      passed.tested &&
      passed.seen,
  );
  assert.ok(
    passed.events.some((e) => e.mode === 'mcp' && e.at >= send.at && e.count === 2 && e.at <= passed.testAt),
  );
  assert.ok(
    passed.output.startsWith('PASS-' + name + '-') &&
      passed.source &&
      passed.refs.length === 2 &&
      passed.refs.every(Boolean),
  );
  assert.equal(finalHash === original, name === 'antigravity');
  assert.equal(last.pending, 0);
  assert.ok(receipt('activation').some((a) => a.main === send.pid && a[name] && a.foundation));
}
assert.ok(
  [receipt('gateway')]
    .flat()
    .some((e) => e.first >= live.claude.send.at && e.first < live.claude.passed.testAt && e.peerMatches > 0),
);
assert.ok(
  live.antigravity.passed.controls.includes('Reject all') &&
    !live.antigravity.last.controls.includes('Reject all'),
);
console.log('PASS T03 T04 T09, reviewed records, output, rejection and cleanup');
const l = receipt('load');
assert.ok(l.staleWithheld && l.inFlightDenied && l.budgets && l.rounds.length === 3 && l.peakMiB <= 512);
assert.ok(
  l.rounds.every((r) => r.maxBusyMs <= 500 && r.warmP95 <= 250 && r.updateMs <= 2000 && r.scanMs <= 120000),
);
for (const prefix of ['', 'repeat-']) {
  const prev = receipt(prefix + 'recovery-index'),
    r = receipt(prefix + 'recovery-reconcile');
  assert.ok(
    prev.writerBusy && prev.stopped && prev.pid !== r.pid && r.prior.updated === prev.reopened.updated,
  );
  assert.ok(
    r.totalMs <= 120000 &&
      r.busyMs <= 2000 &&
      r.matched === 12013 &&
      r.reconciled.integrity === 'ok' &&
      r.reconciled.previous === 1,
  );
}
const perf = receipt('desktop');
assert.ok(
  perf.length === 3 &&
    perf.every(
      (r) =>
        r.startupMs <= 10000 &&
        r.peakSampleMiB <= 3072 &&
        r.idle.reduce((n, s) => n + s.cpuPercent, 0) / 3 < 10,
    ),
);
console.log('PASS T14 and T16 within predeclared limits');
const smoke = receipt('smoke');
assert.equal(smoke.gitStatus, '?? rc1-editor.txt');
const gitLog = receipt('git-environment').at(-1);
assert.ok(!gitLog.emptyValueMissing && gitLog.opened && gitLog.status);
for (const key of ['vibe', 'developer', 'editor', 'scm', 'terminal', 'debugPaused', 'debugEnded'])
  assert.equal(smoke[key], true, key);
assert.equal(receipt('repair-probe').missing, true);
assert.equal(receipt('repair-probe').original.toLowerCase(), payload[receipt('repair-probe').removed]);
assert.ok(receipt('reinstalled-smoke').mode && receipt('reinstalled-smoke').startupMs <= 10000);
for (const stage of ['install', 'repair', 'uninstall', 'reinstall', 'remove']) {
  const s = receipt('setup-' + stage),
    present = !['uninstall', 'remove'].includes(stage);
  assert.equal(s.installerSHA256, release.installer.sha256);
  assert.ok(
    !s.exit &&
      s.snapshotMatches &&
      [s.targetExists, s.appPath, s.uninstallKey, s.shortcut].every((b) => b === present),
  );
  if (present) {
    assert.equal(s.version, release.installer.version);
    assert.ok(s.payloadMatches && s.appPathTarget && s.shortcutTarget);
  }
}
const good = receipt('gallery-valid'),
  bad = receipt('gallery-tampered');
assert.ok(
  good.installed &&
    good.remove === 0 &&
    good.status.includes('Success') &&
    bad.exit === 1 &&
    !bad.installed &&
    bad.status.includes('SignatureIsInvalid'),
);
assert.ok(bad.listExit === 0 && bad.files.length === 0 && bad.status.includes('Executed: true'));
assert.ok(receipt('key').sameAsM5 && receipt('key').tests.length === 4);
assert.ok(receipt('key').tests.every((t, i) => t.code === (i ? 'Untrusted' : 'Success')));
console.log('PASS T17 installation, repair, native smoke, gallery, reinstall and removal');
