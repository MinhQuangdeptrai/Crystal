'use strict';
// Cross-check retained observations. Never launches a vendor or replays a request.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { execFileSync } = require('node:child_process'),
  { createHash } = require('node:crypto');
const read = (name) => JSON.parse(fs.readFileSync(path.join('evidence/m5', name + '.json')));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args, { windowsHide: true });
const frozen = read('freeze'),
  live = read('live'),
  activation = read('activation'),
  review = read('review');
const file = (p) => git('show', frozen.head + ':extensions/crystal-foundation/' + p);
for (const [p, s] of Object.entries(frozen.foundation)) {
  assert.equal(s.same, true);
  const blob = file(p);
  // The frozen Windows checkout can have CRLF. The disposable project came from git show.
  assert.equal(hash(blob), s.normalizedSHA256.toLowerCase(), p);
}
assert.equal(Object.keys(frozen.foundation).length, 20);
assert.equal(activation.length, 5);
const records = new Set(),
  hosts = new Map();
for (const round of ['first', 'second'])
  for (const agent of ['claude', 'antigravity']) {
    const r = live.receipts.find((r) => r.round === round && r.agent === agent);
    const a = activation.find((a) => a.request === round + '-' + agent);
    assert.ok(r.fresh && r.exact && r.provenance && r.source === 'foundation/README.md');
    assert.ok(
      r.events.some((e) => e.status === 'retrieved' && e.mode === 'mcp' && e.count === 1 && e.offset >= 0),
    );
    assert.ok(a[agent] && a.host === r.host && a.extensionHost);
    records.add(r.scope + r.record);
    if (hosts.has(round)) assert.equal(r.host, hosts.get(round));
    hosts.set(round, r.host);
    if (round === 'first')
      assert.ok(r.observations.every((o) => Object.values(o.files).every((s) => s === 'original')));
    else assert.ok(r.observations.some((o) => o.files[agent] === 'edit' && o.exact));
  }
assert.equal(records.size, 1);
assert.notEqual(hosts.get('first'), hosts.get('second'));
const expected = {
  'extension.cjs': ['Crystal Diagnostics', 'Crystal Workspace Diagnostics'],
  'panel.cjs': ['Short task topic without secrets', 'Describe the task without secrets'],
};
for (const [p, labels] of Object.entries(expected)) {
  const before = file(p);
  assert.equal(live.review.hashes[p].before, hash(before));
  assert.equal(live.review.hashes[p].after, hash(before.toString().replace(...labels)));
}
const w = live.rejection;
assert.equal(w.before, hash(file('workspace.cjs')));
assert.equal(
  w.proposed,
  hash(file('workspace.cjs').toString().replace('Markdown or web', 'Markdown or website')),
);
assert.ok(w.timeline.some((e) => e.seen && e.controls.includes('Reject all') && e.onDisk === 'edit'));
assert.equal(w.timeline.at(-1).onDisk, 'original');
assert.ok(!w.timeline.at(-1).controls.includes('Reject all'));
assert.equal(w.before, w.after);
assert.ok(
  live.review.knowledge.reopened &&
    live.review.knowledge.verified &&
    live.cleanup.originalFilesIdentical &&
    live.cleanup.grants === 0,
);
assert.ok(review.scm && review.before && review.after && review.unavailable === 2);
for (const n of ['Claude Code', 'Antigravity'])
  assert.ok(review[n].explicit && review[n].off && review[n].modelUnverified);
console.log('PASS frozen source, T05 receipts, T15 deltas, review and cleanup receipts');
for (const stage of ['index', 'write', 'mode']) {
  const r = read('recovery-' + stage);
  assert.ok(
    r.stopped && r.reopened.previous === 1 && r.reopened.proposals === 0 && r.reopened.integrity === 'ok',
  );
  if (stage === 'mode') assert.ok(r.trigger.navigation || r.trigger.mode);
  else assert.ok(r.writerBusy);
}
const v = read('recovery-verify');
assert.ok(
  v.matched === 12013 &&
    v.final.integrity === 'ok' &&
    v.final.previous === 1 &&
    v.roundTrip &&
    v.unavailable === 2 &&
    v.manualPrompt &&
    v.busyBefore &&
    v.busyAfter,
);
assert.equal(read('desktop').length, 6);
const interruption = read('repeat-recovery-index');
const restored = read('repeat-recovery-reconcile');
assert.ok(interruption.stopped && interruption.writerBusy && interruption.pid !== restored.pid);
assert.equal(interruption.reopened.updated, restored.prior.updated);
assert.ok(
  restored.matched === 12013 && restored.reconciled.previous === 1 && restored.reconciled.integrity === 'ok',
);
const counters = read('repeat-progress');
assert.ok(
  counters.every((s) => s.pid === restored.extensionHost) && counters.at(-1).readOps > counters[0].readOps,
);
assert.equal(read('index').runs.length, 3);
assert.ok(read('soak').elapsedMs >= 90000);
assert.equal(read('pipes').checks.length, 7);
const sig = read('signature');
assert.equal(sig.tests.length, 8);
assert.equal(sig.tests[0].code, 'Success');
assert.ok(sig.tests.slice(1).every((t) => t.code !== 'Success'));
if (process.argv.includes('--fixture'))
  assert.equal(hash(fs.readFileSync('registry/open-vsx-sign/verify.mjs')), sig.adapter);
console.log('PASS recovery, measurements, scope and signature receipts');
if (process.argv.includes('--fixture')) {
  const { root, storage } = require('./m3-fixture.cjs');
  const before = JSON.parse(fs.readFileSync(path.join(root, '../m5-live/before.json')));
  for (const [p, digest] of Object.entries(before))
    assert.equal(hash(fs.readFileSync(path.join(root, p))), digest);
  for (const p of Object.keys(frozen.foundation))
    assert.equal(
      hash(fs.readFileSync(path.join(root, 'foundation', p))),
      live.review.hashes[p]?.after || hash(file(p)),
    );
  assert.ok(!fs.readdirSync(storage).some((p) => p.startsWith('integration-')));
  console.log('PASS original fixture hashes, all 20 final source hashes, no grants');
}
