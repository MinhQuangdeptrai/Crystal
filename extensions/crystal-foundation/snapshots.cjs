'use strict';
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const scope = require('./brain/scope.cjs');
const { restore } = require('./snapshot-restore.cjs');

function install(context, opts = {}) {
  const idleMs = Number.isFinite(opts.idleMs) && opts.idleMs >= 0 ? opts.idleMs : 60000;
  const v = require('vscode');
  const { workspace: ws, window: w, commands } = v;
  const changed = new v.EventEmitter();
  const issued = new WeakSet();
  let current,
    summary,
    message,
    restoring = false;
  const latestChanged = new v.EventEmitter();
  context.subscriptions.push(latestChanged);
  let latest;
  const publish = (text, data) => {
    summary = data;
    message = text;
    changed.fire();
    const batch = data?.rows[0]?.batch;
    if (latest && latest.batch === batch && latest.key === data?.key) return;
    latest = undefined;
    if (batch) {
      const rows = data.rows.filter((r) => r.batch === batch);
      const item = (latest = {
        batch,
        key: data.key,
        count: rows.length,
        file: rows.length === 1 ? rows[0].file : undefined,
      });
      current
        .call({ key: data.key, batch, counts: true })
        .then((counts) => {
          if (latest !== item) return;
          item.counts = counts;
          latestChanged.fire();
        })
        .catch(() => {});
    }
    latestChanged.fire();
  };
  function start() {
    current?.dispose();
    const folder = ws.workspaceFolders?.[0];
    if (
      !ws.isTrusted ||
      ws.workspaceFolders?.length !== 1 ||
      folder.uri.scheme !== 'file' ||
      v.env.remoteName ||
      context.storageUri?.scheme !== 'file'
    )
      return publish('Open one trusted local folder');
    if (!ws.getConfiguration('crystal.snapshots').get('enabled', true))
      return publish('Snapshots disabled in Settings');
    const root = scope.canonical(folder.uri.fsPath);
    const exclude = ws.getConfiguration('crystal.brain', folder.uri).get('exclude', []);
    const storage = path.join(context.storageUri.fsPath, 'snapshots');
    if (!path.relative(root, storage).startsWith('..') && !path.isAbsolute(path.relative(root, storage)))
      return publish('Snapshot storage must be outside the project');
    const watcher = ws.createFileSystemWatcher(new v.RelativePattern(folder, '**/*'));
    const waiting = new Map(),
      created = new Set();
    let worker,
      idleTimer,
      lastKey,
      id = 0,
      timer,
      running = false,
      pending = false;
    const clearIdle = () => {
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = undefined;
      }
    };
    const scheduleIdle = () => {
      clearIdle();
      if (current !== client || !worker || waiting.size > 0 || timer || running || idleMs <= 0) return;
      idleTimer = setTimeout(() => {
        idleTimer = undefined;
        if (current !== client || !worker || waiting.size > 0 || timer || running) return;
        const w = worker;
        worker = undefined;
        void w.terminate().catch(() => {});
      }, idleMs);
      idleTimer.unref?.();
    };
    function ensureWorker() {
      if (worker) return worker;
      const w = new Worker(path.join(__dirname, 'snapshot-store.cjs'), {
        workerData: { snapshots: true, root, storage, exclude, resumeKey: lastKey },
      });
      worker = w;
      const onStop = () => {
        if (worker !== w) return;
        failed();
      };
      w.on('error', onStop);
      w.on('exit', onStop);
      w.on('message', (m) => {
        if (worker !== w) return;
        const task = waiting.get(m.id);
        if (!task) return;
        waiting.delete(m.id);
        if (m.error) task.reject(Error('Unavailable'));
        else task.resolve(m.result);
        if (waiting.size === 0) scheduleIdle();
      });
      return w;
    }
    const client = (current = { root, exclude, call, scan, dispose, created, hasWorker: () => !!worker });
    function dispose() {
      if (current !== client) return;
      current = undefined;
      clearIdle();
      clearTimeout(timer);
      watcher.dispose();
      for (const task of waiting.values()) task.reject(Error('Stopped'));
      waiting.clear();
      const w = worker;
      worker = undefined;
      return w ? w.terminate() : Promise.resolve(0);
    }
    function failed() {
      if (current === client) {
        dispose();
        publish('Snapshots stopped · refresh to retry');
      }
    }
    function call(query) {
      return new Promise((resolve, reject) => {
        if (current !== client) return reject(Error('Stopped'));
        clearIdle();
        let w;
        try {
          w = ensureWorker();
        } catch {
          return reject(Error('Unavailable'));
        }
        waiting.set(++id, { resolve, reject });
        w.postMessage({ id, query, created: query ? [] : [...created] });
        if (!query) created.clear();
      });
    }
    function schedule() {
      if (!timer)
        timer = setTimeout(() => {
          timer = undefined;
          void scan();
        }, 500);
    }
    async function scan(force = false) {
      if (running && !force) {
        pending = true;
        return;
      }
      if (!force) running = true;
      try {
        const data = await call();
        if (current === client) {
          if (data?.key) lastKey = data.key;
          publish(
            data.count +
              (data.count === 1 ? ' file tracked' : ' files tracked') +
              (data.skipped ? ' · ' + data.skipped + ' skipped' : ''),
            data,
          );
        }
        return data;
      } catch {
        if (current === client) publish('Snapshot scan failed · refresh to retry');
      } finally {
        if (!force) running = false;
        if (pending && current === client) {
          pending = false;
          schedule();
        } else if (current === client && waiting.size === 0) {
          scheduleIdle();
        }
      }
    }
    function watch(uri, add) {
      const file = scope.normalize(path.relative(root, uri.fsPath));
      if (!scope.allowed(file, exclude) && !file.endsWith('.gitignore') && file !== '.git/HEAD') return;
      if (add) created.add(file);
      schedule();
    }
    watcher.onDidCreate((uri) => watch(uri, true));
    watcher.onDidDelete((uri) => watch(uri, false));
    watcher.onDidChange((uri) => watch(uri, false));
    publish('Preparing snapshots…');
    void scan();
  }
  function safeStart() {
    try {
      start();
    } catch {
      current?.dispose();
      publish('Snapshots unavailable');
    }
  }
  function item(label, icon, group = false) {
    const row = new v.TreeItem(label, group ? v.TreeItemCollapsibleState.Collapsed : 0);
    row.iconPath = new v.ThemeIcon(icon);
    return row;
  }
  function entry(batch, rows, single) {
    const r = rows[0];
    const row = single
      ? item(r.file, r.added ? 'diff-added' : r.removed ? 'diff-removed' : 'diff-modified')
      : item(new Date(r.at).toLocaleString(), 'history', true);
    row.contextValue = 'snapshot';
    row.id = batch + (single ? '/' + r.file : '');
    row.query = { key: summary.key, batch, file: single ? r.file : undefined };
    row.description = single
      ? r.added
        ? 'Added'
        : r.removed
          ? 'Deleted'
          : 'Modified'
      : rows.length + ' file' + (rows.length === 1 ? '' : 's');
    row.tooltip = single
      ? 'Compare saved versions of ' + r.file
      : 'Expand to compare files or restore this entire change';
    if (single) row.command = { title: 'Compare', command: 'crystal.snapshots.diff', arguments: [row.query] };
    issued.add(row);
    return row;
  }
  const tree = {
    onDidChangeTreeData: changed.event,
    getTreeItem: (row) => row,
    getChildren(parent) {
      if (parent)
        return (summary?.rows || [])
          .filter((r) => r.batch === parent.query.batch)
          .map((r) => entry(r.batch, [r], true));
      const groups = new Map();
      for (const row of summary?.rows || []) {
        if (!groups.has(row.batch)) groups.set(row.batch, []);
        groups.get(row.batch).push(row);
      }
      return [
        item(message, summary ? 'shield' : 'info'),
        ...Array.from(groups, ([batch, rows]) => entry(batch, rows, false)),
      ];
    },
  };
  const scheme = 'crystal-snapshot';
  function valid(query) {
    return (
      current &&
      summary &&
      query?.key === summary.key &&
      summary.rows.some((r) => r.batch === query.batch && (!query.file || r.file === query.file))
    );
  }
  async function diff(query) {
    if (!valid(query) || !query.file) return;
    const side = (which) =>
      v.Uri.from({ scheme, path: '/' + query.file, query: JSON.stringify({ ...query, which }) });
    await commands.executeCommand(
      'vscode.diff',
      side('old'),
      side('current'),
      query.file + ' (Before ↔ After)',
    );
  }
  async function rollback(row) {
    if (row?.scheme === scheme || !row) {
      const uri = w.activeTextEditor?.document.uri;
      if (uri?.scheme !== scheme) return;
      let q;
      try {
        q = JSON.parse(uri.query);
      } catch {
        return;
      }
      if (row && (row.path !== uri.path || JSON.parse(row.query).batch !== q.batch)) return;
      if (!valid(q) || !q.file) return;
      const selected = summary.rows.find((r) => r.batch === q.batch && r.file === q.file);
      row = entry(q.batch, [selected], true);
    }
    if (restoring || !issued.has(row) || !valid(row.query)) return;
    const client = current;
    restoring = true;
    try {
      const rows = await client.call({ ...row.query, restore: true });
      if (client !== current || !valid(row.query)) throw Error('Stale');
      const dirty = new Set(
        ws.textDocuments
          .filter((d) => d.isDirty && d.uri.scheme === 'file')
          .map((d) => d.uri.fsPath.toLowerCase()),
      );
      restore(client.root, rows, (file) => dirty.has(file.toLowerCase()), client.exclude);
      for (const row of rows) if (row.current === null) client.created.add(row.file);
      w.setStatusBarMessage('Restored ' + rows.length + ' file(s) · undo from Snapshots', 5000);
    } catch (e) {
      w.showWarningMessage(
        e.message === 'Interrupted'
          ? 'Restore interrupted. Check project files and any .crystal-*.bak backups.'
          : 'Restore blocked. Check unsaved edits, newer changes, folder and branch. Refresh Snapshots.',
      );
    } finally {
      await client.scan(true);
      restoring = false;
    }
  }
  context.subscriptions.push(
    changed,
    w.registerTreeDataProvider('crystal.snapshots', tree),
    ws.registerTextDocumentContentProvider(scheme, {
      async provideTextDocumentContent(uri) {
        const q = JSON.parse(uri.query);
        if (!valid(q) || !q.file || !['old', 'current'].includes(q.which)) throw Error('Expired snapshot');
        const [row] = await current.call(q);
        return row[q.which] === require('./snapshot-store.cjs').directory
          ? 'Directory · ' + q.file
          : (row[q.which] ?? '');
      },
    }),
    commands.registerCommand('crystal.snapshots.diff', diff),
    commands.registerCommand('crystal.snapshots.restore', rollback),
    commands.registerCommand('crystal.snapshots.refresh', () => (current ? current.scan() : safeStart())),
    ws.onDidGrantWorkspaceTrust(safeStart),
    ws.onDidChangeWorkspaceFolders(safeStart),
    ws.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('crystal.brain.exclude') || e.affectsConfiguration('crystal.snapshots'))
        safeStart();
    }),
    { dispose: () => current?.dispose() },
  );
  safeStart();
  // Crystal entry points await a fresh on-disk baseline before agent handoff.
  // Already open vendor tabs continue to use the rolling filesystem baseline.
  const checkpoint = async () => {
    if (!current) return;
    const data = await current.scan(true);
    if (!data || data.skipped) w.setStatusBarMessage('Snapshot coverage incomplete · see Snapshots', 8000);
  };
  checkpoint.commit = async (rows, live) => {
    const client = current;
    if (!client || restoring) throw Error('Snapshots unavailable');
    const baseline = await client.scan(true);
    if (!baseline || !live() || client !== current || restoring) throw Error('Stale snapshot');
    const dirty = ws.textDocuments
      .filter((d) => d.isDirty && d.uri.scheme === 'file')
      .map((d) => d.uri.fsPath.toLowerCase());
    const batch = await client.call({ apply: { key: baseline.key, rows, dirty } });
    await client.scan(true);
    return batch;
  };
  checkpoint.review = async (batch, file, action) => {
    if (!summary) return;
    const rows = summary.rows.filter((r) => r.batch === batch);
    if (!rows.some((r) => r.file === file)) return w.showWarningMessage('Snapshot expired or unavailable.');
    if (action === 'diff') return diff({ key: summary.key, batch, file });
    if (
      (await w.showWarningMessage(
        'Restore this change?',
        { modal: true, detail: rows.map((r) => r.file).join('\n') },
        'Restore',
      )) === 'Restore'
    )
      return rollback(entry(batch, rows, rows.length === 1));
  };
  checkpoint.onChange = latestChanged.event;
  checkpoint.latest = () => latest;
  checkpoint.act = async (batch, action) => {
    if (!latest || batch !== latest.batch || !valid(latest)) return;
    const rows = summary.rows.filter((r) => r.batch === batch);
    const row = entry(batch, rows, rows.length === 1);
    if (action === 'rollback') return rollback(row);
    if (rows.length === 1) return diff(row.query);
    return commands.executeCommand('crystal.snapshots.focus');
  };
  return checkpoint;
}
module.exports = { install };
