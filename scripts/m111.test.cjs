'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  path = require('node:path');
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { Turn } = require(path.join(ext, 'jcode/turn.cjs'));
const bad = { error: 'Exit 1\nfailed' },
  good = 'Exit 0\nOK';
const run = (t, command, result) => t.finish(t.begin('powershell', { command }), result);
test('M11.1 only a later verified success for the exact failed command resolves it', () => {
  const t = new Turn();
  run(t, 'test A', bad);
  run(t, 'test B', good);
  assert.equal(t.summary([bad]), 'Completed with tool errors');
  run(t, 'test A', good);
  assert.equal(t.summary([bad]), 'Complete · retry passed');
  run(t, 'test A', bad);
  assert.equal(t.summary([bad, bad]), 'Completed with tool errors');
  assert.equal(new Turn().summary([]), 'Complete');
});
test('M11.1 unresolved, overlapping, uncorrelated and denied operations remain visible', () => {
  const t = new Turn(),
    overlap = t.begin('powershell', { command: 'test A' });
  run(t, 'test A', bad);
  t.finish(overlap, good);
  assert.equal(t.summary([bad]), 'Completed with tool errors');
  run(t, 'test A', good);
  assert.equal(t.summary([bad, bad]), 'Completed with tool errors');
  run(t, 'test A', { error: 'Denied' });
  run(t, 'test A', good);
  assert.equal(t.summary([bad, bad]), 'Completed with tool errors');
});
test('M11.1 attach requires both identity fields and never runs a turn on an incomplete channel', async () => {
  const { attach } = require(path.join(ext, 'jcode/runtime.cjs'));
  const client = (working_dir, session_id = 'saved') => ({
    attachSession: async () => ({ session_id, working_dir }),
  });
  await attach(client('work'), 'saved', 'work');
  await assert.rejects(attach(client(undefined), 'saved', 'work'), /attachment interrupted/);
  await assert.rejects(attach(client('elsewhere'), 'saved', 'work'), /identity mismatch/);
  await assert.rejects(attach(client('work', 'other'), 'saved', 'work'), /identity mismatch/);
  for (const [message, pattern] of [['permission denied', /permission denied/], ['closed', /interrupted/]]) {
    const failed = { attachSession: async () => { throw Error(message); } };
    await assert.rejects(attach(failed, 'saved', 'work'), pattern);
  }
});
