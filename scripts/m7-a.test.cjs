'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { projectNameError } = require('../extensions/crystal-foundation/workspace.cjs');
const { renderHome } = require('../extensions/crystal-foundation/home.cjs');

test('the project creator rejects paths and reserved Windows file names', () => {
  for (const name of ['..', 'A/B', 'A\\B', 'A:', 'CON.txt', 'com¹', 'C:\\tmp', 'blank ', 'name.'])
    assert.ok(projectNameError(name), name);
  assert.equal(projectNameError('Crystal demo'), undefined);
});

test('project labels are escaped and Restricted Mode offers Workspace Trust', () => {
  const html = renderHome({
    project: '<section>project</section>',
    clients: [{ key: 'claude', label: 'Claude Code', status: 'Restricted Mode', restricted: true }],
  });
  assert.ok(html.includes('&lt;section&gt;project&lt;/section&gt;'));
  assert.ok(html.includes('Review Workspace Trust'));
  assert.ok(!html.includes('Find Claude Code') && !html.includes('Install from VSIX'));
});
