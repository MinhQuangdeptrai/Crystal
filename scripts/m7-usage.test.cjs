'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { aggregate, parseEvents, renderUsage } = require(require('node:path').join(process.env.CRYSTAL_TEST_EXTENSION || require('node:path').resolve(__dirname,'../extensions/crystal-foundation'), 'usage.cjs'));

test('usage counts only bounded completed MCP results and filters by scope and window', () => {
  const a = 'a'.repeat(64);
  const b = 'b'.repeat(64);
  const windowId = '13532776-ff98-4e95-a114-22fe54fd9ab7';
  const base = { agent: 'claude', at: 123, mode: 'mcp', status: 'retrieved', scope: a, bytes: 70, windowId };
  const text = [
    base,
    { ...base, agent: 'antigravity', scope: b, bytes: 31 },
    { ...base, agent: 'jcode', scope: b, bytes: 45 },
    { ...base, status: 'empty', windowId: undefined, bytes: 22 },
    { ...base, mode: 'hook' },
    { ...base, status: 'unavailable' },
    { ...base, bytes: -1 },
    { ...base, bytes: 1000000 },
    { ...base, scope: '../sensitive' },
    { ...base, at: 99999 },
  ].map(JSON.stringify).join('\n') + '\n';
  const events = parseEvents(text, false, 999);
  assert.equal(events.length, 4);
  assert.deepEqual(aggregate(events, { windowId, scope: b }), {
    calls: 2, bytes: 76, rows: [
      { day: '1970-01-01', agent: 'antigravity', calls: 1, bytes: 31 },
      { day: '1970-01-01', agent: 'jcode', calls: 1, bytes: 45 },
    ],
  });
  assert.equal(aggregate(events, { scope: a }).bytes, 92);
  assert.equal(parseEvents(text, true, 999).length, 3);
  assert.equal(parseEvents(JSON.stringify(base)).length, 0);
});

test('provider reporting never projects local counts into costs or tokens', () => {
  const html = renderUsage({
    refreshed: 123,
    history: {
      calls: 2,
      bytes: 251,
      rows: [{ day: '1970-01-01', agent: 'jcode', calls: 1, bytes: 45 }],
    },
    current: 2, threshold: 1, currentWindow: true,
  });
  assert.equal((html.match(/Last provider refresh unavailable/g) || []).length, 3);
  assert.match(html, /<td>Custom Provider \(Jcode\)<\/td>/);
  assert.match(html, /2<\/strong><span>Completed local MCP calls/);
  assert.match(html, /251<\/strong><span>Context response bytes/);
  assert.match(html, /reached the 1-call threshold/);
  const failed = renderUsage({ failed: true, history: { calls: 0, bytes: 0, rows: [] } });
  assert.match(failed, /Local activity unavailable/);
  assert.doesNotMatch(failed, /0<\/strong>/);
});
