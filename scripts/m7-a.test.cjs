'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { projectNameError } = require(require('node:path').join(process.env.CRYSTAL_TEST_EXTENSION || require('node:path').resolve(__dirname,'../extensions/crystal-foundation'), 'workspace.cjs'));
const { counts } = require(require('node:path').join(process.env.CRYSTAL_TEST_EXTENSION || require('node:path').resolve(__dirname,'../extensions/crystal-foundation'), 'review.cjs'));

test('the project creator rejects paths and reserved Windows file names', () => {
  for (const name of ['..', 'A/B', 'A\\B', 'A:', 'CON.txt', 'com¹', 'C:\\tmp', 'blank ', 'name.'])
    assert.ok(projectNameError(name), name);
  assert.equal(projectNameError('Crystal demo'), undefined);
});

test('changed-file counts preserve file names and identify binary changes', () => {
  assert.deepEqual([...counts(['12\t3\ta b.js', '-\t-\timage.png', '2\t1\twith\ttab.c'].join('\0'))], [
    ['a b.js', '+12 −3'], ['image.png', 'Binary'], ['with\ttab.c', '+2 −1'],
  ]);
});
