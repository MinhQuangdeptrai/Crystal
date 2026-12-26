'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { randomUUID } = require('node:crypto');
const scope = require('./scope.cjs');
const { parse, targets, terms } = require('./parse.cjs');
const schema = 1;
const types = [
  'architecture',
  'decision',
  'hardware',
  'firmware',
  'convention',
  'issue',
  'resolution',
  'task',
  'completed',
  'test',
];
function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}
// SQLite can return BUSY immediately while two brand-new connections switch to WAL.
// This wait runs in the indexing worker, never on the editor thread. No writes are replayed.
function open(file) {
  const until = Date.now() + 8000;
  for (;;) {
    try {
      return initialize(file);
    } catch (e) {
      if (e.errcode !== 5 || Date.now() >= until) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
}
function initialize(file) {
  const db = new DatabaseSync(file);
  try {
    db.exec(
      'PRAGMA busy_timeout=8000;PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA secure_delete=ON;PRAGMA max_page_count=131072;PRAGMA cache_size=-8192;PRAGMA journal_size_limit=8388608;',
    );
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > schema) throw Error('Unsupported Brain schema');
    if (!version)
      transaction(db, () =>
        db.exec(`
 CREATE TABLE IF NOT EXISTS meta (id INTEGER PRIMARY KEY, data TEXT);
 CREATE TABLE IF NOT EXISTS files (path TEXT PRIMARY KEY, stamp TEXT, hash TEXT, kind TEXT, module TEXT, entries TEXT, updated INTEGER);
 CREATE TABLE IF NOT EXISTS symbols (path TEXT,name TEXT,line INTEGER,type TEXT);
 CREATE INDEX IF NOT EXISTS names ON symbols(name COLLATE NOCASE);
 CREATE INDEX IF NOT EXISTS symbol_path ON symbols(path);
 CREATE TABLE IF NOT EXISTS links (path TEXT,spec TEXT,line INTEGER,type TEXT,target TEXT);
 CREATE INDEX IF NOT EXISTS outgoing ON links(path);
 CREATE INDEX IF NOT EXISTS incoming ON links(target);
 CREATE VIRTUAL TABLE IF NOT EXISTS search USING fts5(path, names, words, tokenize="porter unicode61");
 CREATE TABLE IF NOT EXISTS memory(id TEXT PRIMARY KEY,kind TEXT,body TEXT,origin TEXT,status TEXT,updated INTEGER,revision TEXT);
 CREATE TABLE IF NOT EXISTS sources(id TEXT,path TEXT,hash TEXT,PRIMARY KEY(id,path));
 CREATE INDEX IF NOT EXISTS evidence ON sources(path);
 PRAGMA user_version=1;`),
      );
    return db;
  } catch (e) {
    db.close();
    throw e;
  }
}
class Brain {
  constructor({ root, storage, trusted, exclude = [] }) {
    if (trusted !== true) throw Error('Workspace Trust required');
    this.root = scope.canonical(root);
    this.exclude = exclude;
    this.config = scope.hash(JSON.stringify(exclude));
    fs.mkdirSync(storage, { recursive: true, mode: 0o700 });
    this.storage = scope.canonical(storage);
    const rel = path.relative(this.root, this.storage);
    if (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel))
      throw Error('Store must be outside repository');
  }
  close() {
    this.db?.close();
    this.db = null;
    this.ready = false;
  }
  reopen(resumeKey) {
    if (this.db || !resumeKey) return false;
    try {
      const id = scope.identity(this.root);
      if (id.key !== resumeKey) return false;
      const file = path.join(this.storage, id.key + '.sqlite');
      if (!fs.existsSync(file)) return false;
      const db = open(file);
      const snapshot = db.prepare('SELECT data FROM meta WHERE id=1').get();
      const previous = snapshot ? JSON.parse(snapshot.data) : null;
      if (!previous || previous.config !== this.config || previous.revision !== id.revision) {
        db.close();
        return false;
      }
      this.id = id;
      this.file = file;
      this.db = db;
      this.last = previous.updated;
      this.ready = true;
      return true;
    } catch {
      this.close();
      return false;
    }
  }
  guard() {
    if (!this.ready || !scope.sameScope(this.root, this.id)) throw Error('Refresh required');
    const snapshot = this.db.prepare('SELECT data FROM meta WHERE id=1').get();
    if (snapshot && JSON.parse(snapshot.data).config !== this.config) throw Error('Refresh required');
  }
  scan({ force = false, paths } = {}) {
    this.ready = false;
    const start = performance.now();
    const id = scope.identity(this.root);
    if (!this.db || this.id.key !== id.key) {
      this.close();
      this.id = id;
      this.file = path.join(this.storage, id.key + '.sqlite');
      this.db = open(this.file);
    }
    const db = this.db;
    const result = transaction(db, () => {
      const previous = JSON.parse(db.prepare('SELECT data FROM meta WHERE id=1').get()?.data || '{}');
      const config = this.config;
      const targeted =
        !force &&
        paths?.length &&
        previous.revision === id.revision &&
        previous.config === config &&
        this.last === previous.updated &&
        paths.length <= 100 &&
        paths.every((p) => scope.allowed(p, this.exclude) && !p.endsWith('.gitignore'));
      const all = scope.inventory(this.root, id, this.exclude, this.storage);
      const info = {
        branch: id.branch,
        revision: id.revision,
        config,
        inspected: 0,
        parsed: 0,
        updatedFiles: 0,
        skipped: 0,
        invalidated: 0,
        removed: 0,
        read: 0,
        targeted: !!targeted,
      };
      const old = new Map(
        db
          .prepare('SELECT path,stamp,hash,kind FROM files')
          .all()
          .map((r) => [r.path, r]),
      );
      const stale = db.prepare(
        "UPDATE memory SET status='stale',updated=? WHERE status!='stale' AND id IN (SELECT id FROM sources WHERE path=?)",
      );
      const deletes = ['symbols', 'links', 'files'].map((t) =>
        db.prepare('DELETE FROM ' + t + ' WHERE path=?'),
      );
      const eraseSearch = db.prepare(
        'DELETE FROM search WHERE rowid=(SELECT rowid FROM files WHERE path=?)',
      );
      const remove = (p, invalidate) => {
        if (invalidate) info.invalidated += Number(stale.run(Date.now(), p).changes);
        eraseSearch.run(p);
        for (const s of deletes) s.run(p);
      };
      const add = db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?)');
      const index = db.prepare('INSERT INTO search(rowid,path,names,words) VALUES(?,?,?,?)');
      const sym = db.prepare('INSERT INTO symbols VALUES(?,?,?,?)');
      const link = db.prepare('INSERT INTO links VALUES(?,?,?,?,NULL)');
      const stamp = db.prepare('UPDATE files SET stamp=? WHERE path=?');
      const dirty = new Set(paths);
      // A targeted batch still reconciles the name set, including old rename paths.
      const purge = db.prepare('DELETE FROM memory WHERE id IN (SELECT id FROM sources WHERE path=?)');
      const dropPrivate = (p) => {
        purge.run(p);
        db.exec('DELETE FROM sources WHERE id NOT IN (SELECT id FROM memory)');
      };
      for (const p of old.keys())
        if (!all.has(p)) {
          remove(p, true);
          info.removed++;
          if (!scope.allowed(p, this.exclude) || fs.existsSync(path.join(this.root, p))) dropPrivate(p);
        }
      let bytes = 0;
      for (const p of all) {
        const prior = old.get(p);
        if (targeted && prior && !dirty.has(p) && !paths.some((dir) => p.startsWith(dir + '/'))) continue;
        info.inspected++;
        const stat = scope.safeFile(this.root, p, this.exclude);
        if (!stat) {
          if (prior) {
            remove(p, true);
            info.removed++;
            dropPrivate(p);
          }
          info.skipped++;
          continue;
        }
        if (!force && prior?.stamp === stat.stamp) {
          info.skipped++;
          continue;
        }
        const text = scope.read(this.root, p, stat, this.exclude);
        info.read++;
        bytes += Buffer.byteLength(text);
        if (bytes > 256 * 1024 * 1024) throw Error('Index byte limit. Configure exclusions.');
        const digest = scope.hash(text);
        if (!force && prior?.hash === digest) {
          stamp.run(stat.stamp, p);
          info.skipped++;
          continue;
        }
        if (prior) remove(p, prior.hash !== digest);
        if (text.includes('\0') || scope.secret.test(text)) {
          if (prior) dropPrivate(p);
          // Only a fingerprint is retained so unchanged rejected files are never reopened.
          add.run(p, stat.stamp, digest, 'excluded', '', '[]', Date.now());
          info.skipped++;
          continue;
        }
        const facts = parse(p, text);
        info.parsed++;
        const module = path.posix.dirname(p);
        const rid = add.run(
          p,
          stat.stamp,
          digest,
          facts.kind,
          module,
          JSON.stringify(facts.entries),
          Date.now(),
        ).lastInsertRowid;
        index.run(
          rid,
          terms(p).join(' '),
          terms(facts.symbols.map((s) => s.name).join(' ')).join(' '),
          facts.words,
        );
        for (const s of facts.symbols) sym.run(p, s.name, s.line, s.type);
        for (const d of facts.imports) link.run(p, d.spec, d.line, d.type);
        info.updatedFiles++;
      }
      if (info.updatedFiles || info.removed || info.read || force) {
        const files = new Set(
          db
            .prepare("SELECT path FROM files WHERE kind!='excluded'")
            .all()
            .map((x) => x.path),
        );
        const set = db.prepare('UPDATE links SET target=? WHERE rowid=?');
        for (const edge of db.prepare('SELECT rowid,* FROM links').iterate()) {
          const target = targets(edge.path, edge).find((candidate) => files.has(candidate)) || null;
          if (target !== edge.target) set.run(target, edge.rowid);
        }
      }
      const current = scope.identity(this.root);
      if (current.key !== id.key || current.revision !== id.revision)
        throw Error('Branch changed during index');
      info.elapsedMs = Math.round((performance.now() - start) * 10) / 10;
      info.updated = Math.max(Date.now(), (previous.updated || 0) + 1);
      db.prepare('INSERT OR REPLACE INTO meta VALUES(1,?)').run(JSON.stringify(info));
      return info;
    });
    this.id = id;
    this.ready = true;
    this.last = result.updated;
    return result;
  }
  clear() {
    this.guard();
    transaction(this.db, () =>
      this.db.exec(
        "DELETE FROM search;DELETE FROM files;DELETE FROM links;DELETE FROM symbols;DELETE FROM meta;UPDATE memory SET status='stale'",
      ),
    );
    this.last = null;
  }
  write({ action, id, kind, body, paths, origin = 'human' }) {
    this.guard();
    const db = this.db;
    return transaction(db, () => {
      const existing = id && db.prepare('SELECT * FROM memory WHERE id=?').get(id);
      if (action !== 'create' && !existing) throw Error('Unknown record');
      if (action === 'delete') {
        db.prepare('DELETE FROM sources WHERE id=?').run(id);
        db.prepare('DELETE FROM memory WHERE id=?').run(id);
        return id;
      }
      if (action === 'invalidate') {
        db.prepare("UPDATE memory SET status='stale',updated=? WHERE id=?").run(Date.now(), id);
        return id;
      }
      if (action === 'verify') {
        const refs = db.prepare('SELECT path,hash FROM sources WHERE id=?').all(id);
        if (!refs.length || refs.some((r) => this.fingerprint(r.path) !== r.hash))
          throw Error('Evidence changed. Revise first.');
        db.prepare("UPDATE memory SET status='verified',updated=? WHERE id=?").run(Date.now(), id);
        return id;
      }
      if (
        !['create', 'update'].includes(action) ||
        !types.includes(kind) ||
        !['human', 'agent'].includes(origin) ||
        typeof body !== 'string' ||
        !body.trim() ||
        body.length > 2000 ||
        scope.secret.test(body) ||
        !Array.isArray(paths) ||
        !paths.length ||
        paths.length > 12
      )
        throw Error('Invalid record');
      if (action === 'create') id = randomUUID();
      if (db.prepare('SELECT count(*) n FROM memory').get().n >= 5000 && action === 'create')
        throw Error('Note limit');
      db.prepare('INSERT OR REPLACE INTO memory VALUES(?,?,?,?,?,?,?)').run(
        id,
        kind,
        body,
        origin,
        'proposal',
        Date.now(),
        this.id.revision,
      );
      db.prepare('DELETE FROM sources WHERE id=?').run(id);
      for (const p of new Set(paths))
        db.prepare('INSERT INTO sources VALUES(?,?,?)').run(id, p, this.fingerprint(p));
      return id;
    });
  }
  fingerprint(p) {
    const st = scope.safeFile(this.root, p, this.exclude);
    const file = this.db.prepare("SELECT hash,stamp FROM files WHERE path=? AND kind!='excluded'").get(p);
    if (
      !st ||
      !file ||
      st.stamp !== file.stamp ||
      scope.hash(scope.read(this.root, p, st, this.exclude)) !== file.hash
    )
      throw Error('Refresh sources first');
    return file.hash;
  }
}
module.exports = { Brain, types };
