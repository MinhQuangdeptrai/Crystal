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
