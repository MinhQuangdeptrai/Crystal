'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {
  claude,
  projectKey,
  parseList,
  resumeOptions,
} = require(require('node:path').join(process.env.CRYSTAL_TEST_EXTENSION || require('node:path').resolve(__dirname,'../extensions/crystal-foundation'), 'catalog.cjs'));
const dir = path.resolve('test-a');
const id = '00000000-0000-4000-8000-000000000000';

test('Claude metadata is scoped to the exact directory and strips unrelated fields', async () => {
  const entry = { sessionId: id, summary: 'Unit test', lastModified: 42, cwd: dir, firstPrompt: 'excluded' };
  const rows = await claude(dir, {
    listSessions: async (opts) => {
      assert.deepEqual(opts, { dir, includeWorktrees: false });
      return [
        entry,
        { ...entry, cwd: dir + '-other' },
        { ...entry, archived: true },
        { ...entry, cwd: undefined },
        { ...entry, sessionId: '--help' },
      ];
    },
  });
  assert.deepEqual(rows, [
    { id, title: 'Unit test', provider: 'claude', time: 42, project: projectKey(dir) },
  ]);
});
test('CLI columns preserve activity and title but never assume workspace ownership', () => {
  const header = 'ID  SIZE MODIFIED STATUS TITLE\r\n';
  const line = id + '  1.1 MB  2026-01-02 12:34  active  Test with spaces';
  const rows = parseList(header + line + '\n' + line);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].busy, true);
  assert.equal(rows[0].title, 'Test with spaces');
  assert.equal(rows[0].project, undefined);
  assert.throws(() => parseList(line));
  assert.throws(() => parseList(header + id + ' other format'));
});
test('resume rejects cross-project bindings, malformed IDs and unknown providers', () => {
  const row = { provider: 'claude', project: projectKey(dir), id, title: 'Test' };
  assert.throws(() => resumeOptions(row, dir + '-other'));
  assert.throws(() => resumeOptions({ ...row, id: '--help' }, dir));
  assert.throws(() => resumeOptions({ ...row, provider: 'constructor' }, dir));
});
