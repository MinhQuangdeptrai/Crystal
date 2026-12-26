'use strict';
const { parentPort, workerData } = require('node:worker_threads');
const { Brain } = require('./store.cjs');
const { query, status, notes, overview } = require('./query.cjs');
const scope = require('./scope.cjs');
const brain = new Brain(workerData);
if (workerData?.resumeKey) brain.reopen(workerData.resumeKey);
function panel() {
  brain.guard();
  const db = brain.db;
  const meta = JSON.parse(db.prepare('SELECT data FROM meta WHERE id=1').get()?.data || 'null');
  return {
    stats: status(db),
    meta,
    overview: overview(db),
    notes: notes(db),
    symbols: db.prepare('SELECT name,line,path FROM symbols ORDER BY name LIMIT 40').all(),
    files: db.prepare("SELECT path,kind FROM files WHERE kind!='excluded' ORDER BY path LIMIT 40").all(),
  };
}
parentPort.on('message', ({ id, op, args }) => {
  try {
    let result;
    if (op === 'deliver') result = require('./delivery.cjs').deliver(brain, args);
    else if (op === 'query') {
      result = query(brain, args.name, args.params);
      // A delayed watcher must not release reviewed notes through the general read-only tools.
      const checked = new Map();
      result.items = result.items.filter((item) => {
        if (!item.sources) return true;
        return (
          item.sources.length > 0 &&
          item.sources.every(({ path, hash }) => {
            if (!checked.has(path)) {
              try {
                checked.set(path, brain.fingerprint(path));
              } catch {
                checked.set(path, null);
              }
            }
            return !!hash && hash === checked.get(path);
          })
        );
      });
      brain.guard();
    } else if (op === 'path') {
      brain.guard();
      const file = scope.safeFile(brain.root, args.path, brain.exclude);
      const row = brain.db
        .prepare("SELECT stamp FROM files WHERE path=? AND kind!='excluded'")
        .get(args.path);
      if (!file || file.stamp !== row?.stamp) throw Error('Changed source');
      result = file.full;
    } else {
      if (op === 'scan') brain.scan(args);
      else if (op === 'clear') brain.clear();
      else if (op === 'write') brain.write(args);
      else if (op !== 'panel') throw Error('Unknown operation');
      result = panel();
    }
    parentPort.postMessage({ id, result, scopeKey: brain.id?.key });
  } catch (e) {
    console.warn(
      'Crystal Brain operation failed',
      op,
      e.code || e.name,
      e.errcode,
      e.errstr,
      e.stack?.split('\n')[1]?.split('(')[0],
    );
    const msg = String(e.message);
    const error =
      /^(?:Index byte limit|Too many files|Git inventory unavailable|Workspace Trust required|Refresh sources first|Evidence changed|Invalid record|Refresh required|No index|Changed source|Unsupported Brain schema)/.test(
        msg,
      )
        ? msg
        : e.code === 'ERR_SQLITE_ERROR'
          ? 'SQLite error. Check disk space or restore a backup.'
          : 'Brain unavailable. Check Git, exclusions and workspace access.';
    parentPort.postMessage({ id, error });
  }
});
