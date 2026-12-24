'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { cliOptions, projectKey, resumeOptions } = require(
  path.join(
    process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation'),
    'catalog.cjs',
  ),
);
const dir = process.cwd();
test('one click toggles CLI edits without a prompt, resets on folder change and never persists consent', async (t) => {
  const Module = require('node:module');
  const load = Module._load;
  const events = [],
    bar = { show() {} },
    noop = () => {},
    handlers = {};
  const warnings = [];
  const api = {
    StatusBarAlignment: { Left: 1 },
    ThemeColor: class {},
    env: {},
    workspace: {
      isTrusted: true,
      workspaceFolders: [{ uri: { scheme: 'file', fsPath: dir } }],
      onDidChangeWorkspaceFolders: (fn) => events.push(fn),
      onDidGrantWorkspaceTrust: noop,
    },
    window: {
      createStatusBarItem: () => bar,
      showWarningMessage: (...args) => warnings.push(args),
      onDidCloseTerminal: noop,
      tabGroups: { onDidChangeTabs: noop },
      onDidChangeActiveTerminal: noop,
      registerWebviewViewProvider: noop,
      onDidChangeActiveTextEditor: noop,
      onDidChangeWindowState: noop,
      setStatusBarMessage: () => assert.fail('unexpected notification'),
    },
  };
  const ctx = { subscriptions: [], globalState: { update: () => assert.fail('no persisted permission') } };
  try {
    Module._load = function (name, ...args) {
      return name === 'vscode' ? api : load.call(this, name, ...args);
    };
    require(
      path.join(
        process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation'),
        'sidebar.cjs',
      ),
    ).install(ctx, { claude: {}, antigravity: {} }, noop, noop, (key, fn) => (handlers[key] = fn), noop);
  } finally {
    Module._load = load;
  }
  t.after(() => ctx.subscriptions.forEach((s) => s?.dispose?.()));
  assert.match(bar.text, /Off$/);
  await handlers.toggleAutoEdits();
  assert.match(bar.text, /On$/);
  await handlers.toggleAutoEdits();
  assert.match(bar.text, /Off$/);
  await handlers.toggleAutoEdits();
  events[0]();
  assert.match(bar.text, /Off$/);
  assert.deepEqual(warnings, []);
  api.workspace.isTrusted = false;
  await handlers.toggleAutoEdits();
  assert.match(bar.text, /Off$/);
  assert.equal(warnings.length,1);
});
for (const [provider, mode, resume] of [
  ['claude', ['--permission-mode', 'acceptEdits'], '--resume'],
  ['antigravity', ['--mode', 'accept-edits'], '--conversation'],
]) {
  test(provider + ' launch and resume only pass the explicit edit preset', () => {
    const row = {
      provider,
      project: projectKey(dir),
      id: '00000000-0000-4000-8000-000000000001',
      title: 'example',
    };
    const launch = cliOptions(provider, dir, true);
    if (!launch) throw Error('Required CLI unavailable');
    assert.deepEqual(launch.shellArgs, mode);
    assert.deepEqual(resumeOptions(row, dir, true).shellArgs, [...mode, resume, row.id]);
    assert.deepEqual(resumeOptions(row, dir, false).shellArgs, [resume, row.id]);
    assert.deepEqual(cliOptions(provider, dir, 'true').shellArgs, []);
    assert.throws(() => resumeOptions(row, dir + '-other', true));
    for (const opts of [launch, resumeOptions(row, dir, true)]) {
      const result = spawnSync(opts.shellPath, [...opts.shellArgs, '--help'], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 10000,
      });
      assert.equal(result.status, 0);
      assert.ok((result.stdout + result.stderr).includes(mode[1]));
    }
  });
}
