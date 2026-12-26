'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { isMainThread, parentPort, workerData } = require('node:worker_threads');
const scope = require('./brain/scope.cjs');
const MiB = 1024 * 1024;
const directory = '\ufffdDirectory';
const limit = 4 * MiB;
function content(root, file, patterns) {
  const info = scope.safeFile(root, file, patterns, limit);
  if (!info) return;
  const text = scope.read(root, file, info, patterns, limit);
  if (/[\0\ufffd]/.test(text) || scope.secret.test(text)) return;
  return { text, stamp: info.stamp };
}
function absent(root, file) {
  try {
    fs.lstatSync(path.join(root, file));
    return false;
  } catch (e) {
    return e.code === 'ENOENT';
  }
}
class History {
  constructor({ root, storage, exclude = [], resumeKey = null }) {
    this.root = root;
    this.exclude = exclude;
    this.storage = storage;
    this.resumeKey = resumeKey;
    fs.mkdirSync(storage, { recursive: true, mode: 0o700 });
  }
  open() {
    const id = scope.identity(this.root);
    if (this.id?.key === id.key) return;
    this.db?.close();
    this.id = null;
    this.started = false;
    const { DatabaseSync } = require('node:sqlite');
    let dbPath = path.resolve(this.storage, id.key + '.sqlite');
    if (process.platform === 'win32' && dbPath.length >= 240 && !dbPath.startsWith('\\\\?\\')) {
      dbPath = dbPath.startsWith('\\\\') ? '\\\\?\\UNC\\' + dbPath.slice(2) : '\\\\?\\' + dbPath;
    }
    const db = (this.db = new DatabaseSync(dbPath));
    db.exec(
      'PRAGMA busy_timeout=2000; PRAGMA secure_delete=ON; ' +
        'CREATE TABLE IF NOT EXISTS baseline(file TEXT PRIMARY KEY, stamp TEXT, body TEXT, size INTEGER);' +
        'CREATE TABLE IF NOT EXISTS changes(batch TEXT, at INTEGER, file TEXT, old TEXT, current TEXT, size INTEGER, PRIMARY KEY(batch,file));',
    );
    this.id = id;
    if (this.resumeKey && this.resumeKey === id.key) this.started = true;
  }
  // Managed mutations and their M9 preimages share the worker queue with watcher scans.
  apply({ key, rows, dirty }) {
    const { root, id, exclude, db } = this;
    if (!this.started || key !== id.key || !scope.sameScope(root, id)) throw Error('Stale project');
    const { restore } = require('./snapshot-restore.cjs');
    const inverse = rows.map(({ file, old, current }) => ({ file, old: current, current: old }));
    const batch = randomUUID(),
      at = Date.now();
    let applied = false;
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const r of rows) {
        if (
          !scope.allowed(r.file, exclude) ||
          scope.ignoredPath(root, id, r.file + (r.current === directory ? '/' : ''), this.storage)
        )
          throw Error('Excluded');
        db.prepare('INSERT INTO changes VALUES(?,?,?,?,?,?)').run(
          batch,
          at,
          r.file,
          r.old,
          r.current,
          Buffer.byteLength(r.old || '') + Buffer.byteLength(r.current || ''),
        );
      }
      restore(root, inverse, (file) => dirty.includes(file.toLowerCase()), exclude);
      applied = true;
      for (const r of rows) {
        if (r.current === null || r.current === directory)
          db.prepare('DELETE FROM baseline WHERE file=?').run(r.file);
        else {
          const item = content(root, r.file, exclude);
          if (item?.text !== r.current) throw Error('Concurrent edit');
          db.prepare('INSERT OR REPLACE INTO baseline VALUES(?,?,?,?)').run(
            r.file,
            item.stamp,
            item.text,
            Buffer.byteLength(item.text),
          );
        }
      }
      if (!scope.sameScope(root, id)) throw Error('Project changed');
      db.exec('COMMIT');
      return batch;
    } catch (e) {
      db.exec('ROLLBACK');
      if (applied) restore(root, rows, () => false, exclude);
      throw e;
    }
  }
  scan(created = []) {
    this.open();
    const { root, id, db, exclude } = this;
    const inventory = scope.inventory(root, id, exclude, this.storage);
    const additions = new Set(created);
    const previous = new Map(
      db
        .prepare('SELECT file,stamp,size FROM baseline')
        .all()
        .map((r) => [r.file, r]),
    );
    const before = db.prepare('SELECT body FROM baseline WHERE file=?');
    const put = db.prepare('INSERT OR REPLACE INTO baseline VALUES(?,?,?,?)');
    const remove = db.prepare('DELETE FROM baseline WHERE file=?');
    const purge = db.prepare('DELETE FROM changes WHERE file=?');
    const add = db.prepare('INSERT INTO changes VALUES(?,?,?,?,?,?)');
    const batch = randomUUID(),
      at = Date.now();
    let bytes = 0,
      count = 0,
      skipped = 0;
    const capture = (file, old, current) => {
      if (!this.started || old === current) return;
      add.run(batch, at, file, old, current, Buffer.byteLength(old || '') + Buffer.byteLength(current || ''));
    };
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const file of inventory) {
        const entry = previous.get(file);
        previous.delete(file);
        // Keep the passive watcher at 512 KiB. Only explicitly managed files opt in to the larger bound.
        let info = scope.safeFile(root, file, exclude);
        if (!info && (entry?.size > MiB/2 || db.prepare('SELECT 1 FROM changes WHERE file=? AND size>? LIMIT 1').get(file,MiB/2)))
          info = scope.safeFile(root, file, exclude, limit);
        // Git still lists tracked files deleted from the working tree.
        if (!info && absent(root, file)) {
          if (entry) capture(file, before.get(file).body, null);
          remove.run(file);
          continue;
        }
        if (entry && entry.stamp === info?.stamp && bytes + entry.size <= 64 * MiB) {
          count++;
          bytes += entry.size;
          continue;
        }
        const next = info && content(root, file, exclude);
        const size = next && Buffer.byteLength(next.text);
        if (!next || bytes + size > 64 * MiB) {
          skipped++;
          remove.run(file);
          purge.run(file);
          continue;
        }
        bytes += size;
        count++;
        if (entry || additions.has(file)) capture(file, entry ? before.get(file).body : null, next.text);
        put.run(file, next.stamp, next.text, size);
      }
      for (const file of previous.keys()) {
        if (scope.allowed(file, exclude) && absent(root, file)) capture(file, before.get(file).body, null);
        else purge.run(file);
        remove.run(file);
      }
      for (const { file } of db.prepare('SELECT DISTINCT file FROM changes').all()) {
        if (
          !scope.allowed(file, exclude) ||
          (!inventory.has(file) &&
            !absent(root, file) &&
            !db.prepare('SELECT 1 FROM changes WHERE file=? AND current=?').get(file, directory))
        )
          purge.run(file);
      }
      const batches = db
        .prepare(
          'SELECT batch, sum(size) AS n FROM changes GROUP BY batch ORDER BY max(at) DESC, max(rowid) DESC',
        )
        .all();
      let used = 0;
      for (const [index, row] of batches.entries()) {
        used += row.n;
        if (index >= 100 || used > 32 * MiB) {
          if (row.batch === batch) skipped++;
          db.prepare('DELETE FROM changes WHERE batch=?').run(row.batch);
        }
      }
      if (!scope.sameScope(root, id)) throw Error('Workspace changed');
      db.exec('COMMIT');
      this.started = true;
      this.summary = { count, skipped, key: id.key };
      return {
        ...this.summary,
        rows: db
          .prepare(
            'SELECT batch,at,file,old IS NULL AS added,current IS NULL AS removed FROM changes ORDER BY at DESC,rowid DESC',
          )
          .all(),
      };
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  get({ key, batch, file }) {
    if (!this.id) this.open();
    if (key !== this.id?.key || !scope.sameScope(this.root, this.id)) throw Error('Scope changed');
    const rows = this.db
      .prepare('SELECT file,old,current FROM changes WHERE batch=? AND (? IS NULL OR file=?)')
      .all(batch, file ?? null, file ?? null);
    if (!rows.length || rows.some((r) => !scope.allowed(r.file, this.exclude))) throw Error('Unavailable');
    return rows;
  }
  close() {
    this.db?.close();
  }
}
if (!isMainThread && workerData?.snapshots) {
  const history = new History(workerData);
  parentPort.on('message', ({ id, query, created }) => {
    try {
      if (query?.apply) return parentPort.postMessage({ id, result: history.apply(query.apply) });
      if (query?.counts) {
        const result = require('./snapshot-lines.cjs').totals(history.get(query));
        return parentPort.postMessage({ id, result });
      }
      if (query?.restore) history.scan();
      parentPort.postMessage({ id, result: query ? history.get(query) : history.scan(created) });
    } catch {
      parentPort.postMessage({ id, error: true });
    }
  });
}
module.exports = { History, content, absent, directory, limit };
