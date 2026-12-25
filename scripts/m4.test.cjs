'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { compatible, leaves } = require(require('node:path').join(process.env.CRYSTAL_TEST_EXTENSION || require('node:path').resolve(__dirname,'../extensions/crystal-foundation'), 'workspace.cjs'));

test('geometry restoration never merges existing groups or recreates closed ones', () => {
  const single = { groups: [{}] };
  const split = { orientation: 0, groups: [{ size: 0.4 }, { size: 0.6 }] };
  const stacked = { orientation: 1, groups: [{}, {}] };
  const nested = { groups: [{}, stacked] };
  assert.equal(leaves(nested), 3);
  assert.ok(compatible(split, stacked));
  for (const saved of [undefined, {}, single, nested, { groups: [] }]) assert.ok(!compatible(split, saved));
  assert.ok(!compatible(undefined, undefined));
});

test('both workspace surfaces and the explicit attachment command are contributed', () => {
  const { contributes } = require(require('node:path').join(process.env.CRYSTAL_TEST_EXTENSION || require('node:path').resolve(__dirname,'../extensions/crystal-foundation'), 'package.json'));
  const views = contributes.views['crystal-vibe'];
  assert.ok(contributes.viewsContainers.activitybar.some(v=>v.id==='crystal-arduino'&&v.icon==='arduino.svg'));
  assert.ok(contributes.views['crystal-arduino'].some(v=>v.id==='crystal.embedded'&&!v.when&&v.type==='webview'));
  assert.deepEqual(
    views.map((v) => v.id),
    ['crystal.sessions'],
  );
  assert.equal(views[0].type, 'webview');
  assert.ok(views.every((v) => v.when === 'crystal.vibeMode'));
  assert.deepEqual(
    contributes.views['crystal-review'].map((v) => v.id),
    ['crystal.snapshots', 'crystal.review', 'crystal.permissions', 'crystal.contextInspector'],
  );
  assert.equal(contributes.viewsContainers.secondarySidebar[0].id, 'crystal-review');
  assert.ok(contributes.views.explorer.some((v) => v.id === 'crystal.brain'));
  const commands = contributes.commands.map((c) => c.command);
  assert.equal(new Set(commands).size, commands.length);
  for (const name of [
    'switch',
    'developer',
    'vibe',
    'claude',
    'claudeSessions',
    'antigravity',
    'antigravitySessions',
    'review',
    'preview',
  ])
    assert.ok(commands.includes('crystal.workspace.' + name));
  assert.ok(
    contributes.menus['view/title'].some(
      (m) => m.command === 'crystal.brain.manual' && m.when === 'view == crystal.contextInspector',
    ),
  );
});
