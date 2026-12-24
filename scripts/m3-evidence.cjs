'use strict';
// Strict allowlist. Never export chat content, file paths, grants, or fixture values.
const { run } = require('./m3-fixture.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const records = [],
  scopes = new Set();
for (const agent of ['claude', 'antigravity']) {
  for (const stage of ['control', 'enabled', 'updated', 'rule', 'repeat','confirmed', 'stale']) {
    const file = path.join(run, agent + '-' + stage + '.json');
    if (!fs.existsSync(file)) continue;
    const r = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(r.agent, agent);
    assert.equal(r.stage, stage);
    assert.match(r.scope, /^[0-9a-f]{64}$/);
    scopes.add(r.scope);
    const events = (r.events || []).map((e) => {
      assert.equal(e.agent, agent);
      if (e.scope) assert.equal(e.scope, r.scope);
      assert.ok(e.at >= r.submittedAt && e.at <= (r.finishedAt ?? Date.now()));
      assert.ok(['mcp', 'hook'].includes(e.mode));
      assert.ok(['retrieved', 'empty', 'tools-listed', 'unavailable'].includes(e.status));
      const { mode, status, count, stale, excluded, bytes, elapsedMs } = e;
      return { mode, status, count, stale, excluded, bytes, elapsedMs, offsetMs: e.at - r.submittedAt };
    });
    assert.ok(Number.isSafeInteger(r.serial));
    assert.ok(
      r.models.every((m) =>
        ['Default (recommended)', 'High', 'Auto', 'Gemini Hydrogen Medium'].includes(m),
      ),
    );
    const complete = !!(r.seen && r.complete && !r.pending && !r.busy && !r.hasError);
    if (complete) assert.equal(r.finishedAt - r.submittedAt, r.elapsedMs);
    const answer = !complete ? 'not verified' : r.matched ? 'exact' : r.absent ? 'null' : 'other';
    records.push({
      agent,
      stage,
      serial: r.serial,
      models: r.models,
      submittedAt: r.submittedAt,
      elapsedMs: r.elapsedMs,
      answer,
      events,
      verifiedUse: answer === 'exact' && events.some((e) => e.status === 'retrieved' && e.count > 0),
    });
  }
}
assert.equal(scopes.size, 1);
assert.equal(new Set(records.map((r) => r.serial)).size, records.length);
console.log(JSON.stringify({ scope: [...scopes][0], records }, null, 2));
