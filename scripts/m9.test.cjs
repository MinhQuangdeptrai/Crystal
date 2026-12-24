'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { execFileSync } = require('node:child_process');
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { History } = require(path.join(ext, 'snapshot-store.cjs'));
const { restore } = require(path.join(ext, 'snapshot-restore.cjs'));
function fixture(t) {
  const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'crystal-m9-')));
  const root = path.join(tmp, 'project'),
    storage = path.join(tmp, 'history');
  fs.mkdirSync(root);
  const cleanup = [];
  t.after(async () => {
    for (const release of cleanup) await release();
    if (
      path.dirname(tmp) === fs.realpathSync.native(os.tmpdir()) &&
      path.basename(tmp).startsWith('crystal-m9-')
    )
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
  });
  const file = (name) => path.join(root, name);
  const write = (name, body) => fs.writeFileSync(file(name), body);
  const read = (name) => fs.readFileSync(file(name), 'utf8');
  const git = (...args) => execFileSync('git', args, { cwd: root, windowsHide: true });
  return { root, storage, file, write, read, git, cleanup };
}
const clean = () => false;
test('M9 real Git worktree preserves pre-existing uncommitted edits, groups changes and supports inverse rollback', (t) => {
  const f = fixture(t);
  f.git('init', '-q');
  f.write('a.js', 'index');
  f.write('b.ino', 'deleted');
  f.git('add', '.');
  f.write('a.js', 'local\r\n');
  const h = new History(f);
  f.cleanup.push(() => h.close());
  assert.equal(h.scan().count, 2);
  f.write('a.js', 'changed');
  fs.unlinkSync(f.file('b.ino'));
  f.write('c.h', 'new');
  const { rows, key } = h.scan(['c.h']);
  assert.equal(rows.length, 3);
  const query = { key, batch: rows[0].batch };
  const diff = h.get(query);
  assert.equal(diff.length, 3);
  assert.throws(() => restore(f.root, diff, (p) => p === f.file('b.ino')));
  f.write('a.js', 'later');
  assert.throws(() => restore(f.root, diff, clean));
  assert.equal(f.read('c.h'), 'new');
  f.write('a.js', 'changed');
  restore(f.root, diff, clean);
  assert.equal(f.read('a.js'), 'local\r\n');
  assert.equal(f.read('b.ino'), 'deleted');
  assert.equal(fs.existsSync(f.file('c.h')), false);
  assert.equal(f.git('show', ':a.js').toString(), 'index');
  const inverse = h.scan(['b.ino']).rows[0];
  restore(f.root, h.get({ key, batch: inverse.batch }), clean);
  assert.equal(f.read('a.js'), 'changed');
  assert.equal(f.read('c.h'), 'new');
  assert.equal(fs.existsSync(f.file('b.ino')), false);
  f.git('symbolic-ref', 'HEAD', 'refs/heads/other');
  assert.throws(() => h.get(query));
  assert.equal(h.scan().rows.length, 0);
});
test('M9 plain folder restart, exclusions, invalid text, hard links and expired snapshots', (t) => {
  const f = fixture(t);
  f.write('ok.cpp', 'before');
  f.write('secret.js', 'hidden');
  f.write('ignore.js', 'excluded');
  f.write('.gitignore', 'ignore.js\n');
  f.write('bad.py', 'api_key = "example_value"');
  f.write('data.txt', Buffer.from([0xff]));
  f.write('big.txt', 'x'.repeat(524289));
  f.write('blocked.js', 'private');
  const options = { ...f, exclude: ['blocked.js'] };
  const h = new History(options);
  try {
    assert.equal(h.scan().count, 1);
    f.write('ok.cpp', 'after');
    assert.equal(h.scan().rows.length, 1);
  } finally {
    h.close();
  }
  const h2 = new History(options);
  f.cleanup.push(() => h2.close());
  const { key, rows } = h2.scan();
  const q = { key, batch: rows[0].batch, file: 'ok.cpp' };
  const diff = h2.get(q);
  assert.equal(diff[0].old, 'before');
  assert.throws(() => restore(f.root, [{ file: '../escape.js', old: 'x', current: null }], clean));
  fs.linkSync(f.file('ok.cpp'), f.file('alias.cpp'));
  assert.throws(() => restore(f.root, diff, clean));
  assert.equal(h2.scan().rows.length, 0);
  assert.throws(() => h2.get(q));
});
test('M9 host harness, real worker and external write, native diff arguments and inline rollback', async (t) => {
  const f = fixture(t);
  f.write('main.js', 'one');
  const Module = require('node:module'),
    original = Module._load;
  const commands = {},
    context = { subscriptions: [], storageUri: { scheme: 'file', fsPath: f.storage } };
  let tree, watch, docs, opened, checkpoint;
  const noop = () => {};
  const api = {
    TreeItem: class {
      constructor(label) {
        this.label = label;
      }
    },
    ThemeIcon: class {},
    TreeItemCollapsibleState: { Collapsed: 1 },
    Uri: { from: (q) => q },
    env: {},
    RelativePattern: class {},
    EventEmitter: class {
      fire() {}
    },
    workspace: {
      isTrusted: true,
      workspaceFolders: [{ uri: { scheme: 'file', fsPath: f.root } }],
      textDocuments: [],
      getConfiguration: () => ({ get: (k, d) => d }),
      onDidChangeConfiguration: noop,
      onDidChangeWorkspaceFolders: noop,
      onDidGrantWorkspaceTrust: noop,
      registerTextDocumentContentProvider: (scheme, d) => {
        docs = d;
      },
      createFileSystemWatcher: () => ({
        onDidChange: (fn) => {
          watch = fn;
        },
        onDidCreate: noop,
        onDidDelete: noop,
        dispose: noop,
      }),
    },
    commands: {
      registerCommand: (key, fn) => {
        commands[key] = fn;
      },
      executeCommand: (...args) => {
        opened = args;
      },
    },
    window: {
      registerTreeDataProvider: (name, view) => {
        tree = view;
      },
      setStatusBarMessage: noop,
      showWarningMessage: assert.fail,
    },
  };
  f.cleanup.push(() => Promise.all(context.subscriptions.map((x) => x?.dispose?.())));
  try {
    Module._load = function (name, ...rest) {
      return name === 'vscode' ? api : original.call(this, name, ...rest);
    };
    checkpoint = require(path.join(ext, 'snapshots.cjs')).install(context);
  } finally {
    Module._load = original;
  }
  async function until(predicate) {
    for (let n = 0; n < 150; n++) {
      if (predicate(tree.getChildren())) return;
      await new Promise((done) => setTimeout(done, 100));
    }
    assert.fail(tree.getChildren()[0].label);
  }
  await until((rows) => rows[0].label.startsWith('1 file'));
  f.write('main.js', 'local edit');
  await checkpoint();
  execFileSync(process.execPath, ['-e', "require('fs').writeFileSync('main.js','two')"], {
    cwd: f.root,
    windowsHide: true,
  });
  watch({ fsPath: f.file('main.js') });
  await until((rows) => rows.length === 3);
  const group = tree.getChildren()[1],
    child = tree.getChildren(group)[0];
  await commands[child.command.command](...child.command.arguments);
  assert.equal(opened[0], 'vscode.diff');
  assert.equal(await docs.provideTextDocumentContent(opened[1]), 'local edit');
  assert.equal(await docs.provideTextDocumentContent(opened[2]), 'two');
  await commands['crystal.snapshots.restore'](group);
  assert.equal(f.read('main.js'), 'local edit');
  assert.equal(tree.getChildren().length, 4);
  const inverse = tree.getChildren(tree.getChildren()[1])[0];
  await commands[inverse.command.command](...inverse.command.arguments);
  api.window.activeTextEditor = { document: { uri: opened[2] } };
  await commands['crystal.snapshots.restore'](opened[2]);
  assert.equal(f.read('main.js'), 'two');
  if (checkpoint.latest) {
    const latest = checkpoint.latest();
    assert.equal(latest.file, 'main.js');
    await checkpoint.act(group.query.batch, 'rollback');
    assert.equal(f.read('main.js'), 'two', 'stale card has no authority');
    await checkpoint.act(latest.batch, 'compare');
    assert.equal(opened[0], 'vscode.diff');
    assert.equal(await docs.provideTextDocumentContent(opened[2]), 'two');
    await checkpoint.act(latest.batch, 'rollback');
    assert.equal(f.read('main.js'), 'local edit');
  }
});
