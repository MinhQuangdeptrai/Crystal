'use strict';
// Strict allowlist. Never export chat content, file paths, grants, or fixture values.
const trial = process.argv.includes('--reliability');
const run = trial ? require('./m3-reliability.cjs').folder : require('./m3-fixture.cjs').run;
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const records = [],
  scopes = new Set();
const stages = trial
  ? ['blind', 'first', 'rotation']
  : ['control', 'enabled', 'updated', 'rule', 'repeat', 'confirmed', 'stale'];
const receipts = trial
  ? fs
      .readFileSync(path.join(run, 'stdout.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
  : [];
for (const agent of ['claude', 'antigravity']) {
  for (const stage of stages) {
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
      r.models.every((m) => ['Default (recommended)', 'High', 'Auto', 'Gemini Hydrogen Medium'].includes(m)),
    );
    const complete = !!(
      r.seen &&
      r.complete &&
      !r.pending &&
      !r.busy &&
      !r.hasError &&
      (!trial || (r.fresh && r.declarations === 1))
    );
    if (complete) assert.equal(r.finishedAt - r.submittedAt, r.elapsedMs);
    const answer = !complete ? 'not verified' : r.matched ? 'exact' : r.absent ? 'null' : 'other';
    const extra = {};
    if (trial) {
      assert.ok(Number.isSafeInteger(r.launcherPid));
      Object.assign(extra, {
        launcherPid: r.launcherPid,
        fresh: !!r.fresh,
        declarations: r.declarations,
        answerHasCurrentValue: !!r.answerHasTag,
      });
      if (agent === 'claude' && stage !== 'blind') {
        const hits = receipts.filter((e) => e.at >= r.submittedAt && e.at <= r.finishedAt);
        if (hits.length === 1) {
          const { exit, eventValid, currentValue, bytes, flushed, at } = hits[0];
          extra.stdout = { exit, eventValid, currentValue, bytes, flushed, offsetMs: at - r.submittedAt };
        }
      }
    }
    records.push({
      agent,
      stage,
      serial: r.serial,
      models: r.models,
      submittedAt: r.submittedAt,
      elapsedMs: r.elapsedMs,
      answer,
      events,
      ...extra,
      verifiedUse:
        answer === 'exact' &&
        events.some((e) => e.status === 'retrieved' && e.count > 0) &&
        (!trial ||
          (r.answerHasTag &&
            (agent !== 'claude' ||
              (extra.stdout?.exit === 0 &&
                extra.stdout.eventValid &&
                extra.stdout.currentValue &&
                extra.stdout.flushed)))),
    });
  }
}
assert.equal(scopes.size, 1);
assert.equal(new Set(records.map((r) => r.serial)).size, records.length);
const evidence = { scope: [...scopes][0], records };
if (trial) {
  evidence.transitions = ['blind', 'first', 'rotation', 'revoke', 'done'].map((stage) => {
    const { at, geminiSha256, sameDecision, rotated, modularRule } = JSON.parse(
      fs.readFileSync(path.join(run, stage + '.json')),
    );
    assert.match(geminiSha256, /^[a-f0-9]{64}$/);
    return { stage, at, geminiSha256, sameDecision, rotated, modularRule };
  });
  assert.equal(new Set(evidence.transitions.map((t) => t.geminiSha256)).size, 1);
  assert.equal(evidence.transitions[2].rotated, true);
  const { timestamp, pid, current, verified, copyOffered, warning, bytes, cancelled, grants } = JSON.parse(
    fs.readFileSync(path.join(run, 'manual-ui.json')),
  );
  const { previewReady, historicalHook, historicalMcp, unverified } = JSON.parse(
    fs.readFileSync(path.join(run, 'inspector-preview.json')),
  );
  evidence.manual = {
    timestamp,
    pid,
    current,
    verified,
    copyOffered,
    warning,
    bytes,
    cancelled,
    grants,
    previewReady,
    historicalHook,
    historicalMcp,
    unverified,
  };
  evidence.inspector = ['first', 'rotation'].map((stage) => {
    const {
      manual,
      automatic,
      agentDriven,
      prepared,
      unverified,
      evidence: currentValue,
    } = JSON.parse(fs.readFileSync(path.join(run, 'inspector-' + stage + '.json')));
    return { stage, manual, automatic, agentDriven, prepared, unverified, currentValue };
  });
}
console.log(JSON.stringify(evidence, null, 2));
