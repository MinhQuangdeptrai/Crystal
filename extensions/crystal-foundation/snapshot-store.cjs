'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { isMainThread, parentPort, workerData } = require('node:worker_threads');
const scope = require('./brain/scope.cjs');
const MiB = 1024 * 1024;
function content(root, file, patterns) {
  const info = scope.safeFile(root, file, patterns);
  if (!info) return;
  const text = scope.read(root, file, info, patterns);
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
  constructor({ root, storage, exclude = [] }) {
    this.root = root;
    this.exclude = exclude;
    this.storage = storage;
    fs.mkdirSync(storage, { recursive: true, mode: 0o700 });
  }
  open() {
    const id = scope.identity(this.root);
    if (this.id?.key === id.key) return;
    this.db?.close();
    this.id = null;
    this.started = false;
    const { DatabaseSync } = require('node:sqlite');
    const db = (this.db = new DatabaseSync(path.join(this.storage, id.key + '.sqlite')));
    db.exec(
      'PRAGMA busy_timeout=2000; PRAGMA secure_delete=ON; ' +
        'CREATE TABLE IF NOT EXISTS baseline(file TEXT PRIMARY KEY, stamp TEXT, body TEXT, size INTEGER);' +
        'CREATE TABLE IF NOT EXISTS changes(batch TEXT, at INTEGER, file TEXT, old TEXT, current TEXT, size INTEGER, PRIMARY KEY(batch,file));',
    );
    this.id = id;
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
        const info = scope.safeFile(root, file, exclude);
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
        if (!scope.allowed(file, exclude) || (!inventory.has(file) && !absent(root, file))) purge.run(file);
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
module.exports = { History, content, absent };
