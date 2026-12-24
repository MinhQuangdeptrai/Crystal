'use strict';
const { terms } = require('./parse.cjs');
const { allowed } = require('./scope.cjs');
const tools = {
  get_project_overview: ['Summarize indexed directories, entry point evidence, rules and tests.'],
  search_project: ['Rank project paths, declarations and terms.', 'query'],
  find_symbol: ['Find an exact declaration with path and line.', 'query'],
  get_module_context: ['Read a directory module, its declarations and reviewed notes.', 'module'],
  get_related_files: ['Show incoming and outgoing resolved local references.', 'path'],
  get_technical_decisions: ['List reviewed decisions and their evidence.'],
  get_task_history: ['List reviewed tasks, issues, resolutions, completed work and tests.'],
  build_task_context: [
    'Compile ranked structural facts, related paths and reviewed memory within a UTF-8 byte budget.',
    'query',
  ],
  get_knowledge_status: ['Show index freshness, counters, coverage and review counts.'],
};
function validate(name, args) {
  if (!Object.hasOwn(tools, name) || !args || typeof args !== 'object' || Array.isArray(args))
    throw Error('Invalid tool');
  const required = tools[name][1];
  if (Object.keys(args).some((k) => k !== 'budget' && k !== required)) throw Error('Unexpected parameter');
  if (
    required &&
    (typeof args[required] !== 'string' || !args[required].trim() || args[required].length > 240)
  )
    throw Error('Missing or oversized parameter');
  if (
    args.budget !== undefined &&
    (!Number.isInteger(args.budget) || args.budget < 512 || args.budget > 32768)
  )
    throw Error('Invalid budget');
  if (
    (required === 'path' || required === 'module') &&
    !(required === 'module' && args.module === '.') &&
    !allowed(args[required])
  )
    throw Error('Invalid reference');
}
function ranked(db, q) {
  const tokens = [...new Set(terms(q))]
    .filter((t) => !['and', 'the', 'for', 'with', 'how', 'from', 'does', 'where'].includes(t))
    .slice(0, 12);
  if (!tokens.length) return [];
  const match = tokens.map((t) => '"' + t + '"').join(' OR ');
  const rows = db
    .prepare(
      'SELECT f.*,bm25(search,7,4,1) score FROM search JOIN files f ON f.rowid=search.rowid WHERE search MATCH ? ORDER BY score LIMIT 120',
    )
    .all(match);
  const exact = new Set(
    db
      .prepare('SELECT path FROM symbols WHERE name=? COLLATE NOCASE LIMIT 50')
      .all(q)
      .map((x) => x.path),
  );
  for (const r of rows) {
    const pathTerms = terms(r.path);
    const overlap = tokens.filter((t) => pathTerms.includes(t)).length;
    r.score =
      -r.score +
      overlap * 6 +
      (exact.has(r.path) ? 100 : 0) +
      (r.path.toLowerCase() === q.toLowerCase() ? 200 : 0);
  }
  return rows.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
}
function notes(db, where = '1', params = [], limit = 100) {
  const refs = db.prepare('SELECT path,hash FROM sources WHERE id=? ORDER BY path');
  return db
    .prepare('SELECT * FROM memory WHERE ' + where + ' ORDER BY updated DESC LIMIT ?')
    .all(...params, limit)
    .map((r) => ({ ...r, sources: refs.all(r.id) }));
}
function related(db, p) {
  return db
    .prepare(
      'SELECT path,line,type,target FROM links WHERE (path=? OR target=?) AND target IS NOT NULL ORDER BY path,line LIMIT 12',
    )
    .all(p, p);
}
function status(db) {
  const n = (sql) => db.prepare('SELECT count(*) n FROM ' + sql).get().n;
  return {
    files: n("files WHERE kind!='excluded'"),
    symbols: n('symbols'),
    links: n('links WHERE target IS NOT NULL'),
    verified: n("memory WHERE status='verified'"),
    stale: n("memory WHERE status='stale'"),
    proposals: n("memory WHERE status='proposal'"),
  };
}
function detail(db, r, q) {
  const symbols = db
    .prepare(
      'SELECT name,line,type FROM symbols WHERE path=? ORDER BY (name=? COLLATE NOCASE) DESC,line LIMIT 6',
    )
    .all(r.path, q || '');
  return {
    path: r.path,
    hash: r.hash,
    updated: r.updated,
    kind: r.kind,
    module: r.module,
    entries: JSON.parse(r.entries),
    symbols,
  };
}
function overview(db) {
  const modules = db
    .prepare(
      "SELECT module,count(*) files FROM files WHERE kind!='excluded' GROUP BY module ORDER BY files DESC,module LIMIT 30",
    )
    .all();
  const points = db
    .prepare(
      "SELECT path,line,type,target FROM links WHERE target IS NOT NULL AND (type LIKE 'manifest %' OR type='main scene') LIMIT 20",
    )
    .all();
  const key = db
    .prepare(
      "SELECT path,kind,entries FROM files WHERE kind='rules' OR entries!='[]' OR kind='test' OR kind='documentation' ORDER BY (kind='rules') DESC,(entries!='[]') DESC,path LIMIT 35",
    )
    .all();
  return [...points, ...key.map((r) => ({ ...r, entries: JSON.parse(r.entries) })), ...modules];
}
function results(db, name, args) {
  const { query: q, module, path } = args;
  switch (name) {
    case 'get_knowledge_status':
      return [status(db)];
    case 'get_project_overview':
      return [
        ...notes(db, "status='verified' AND kind IN ('architecture','convention')", [], 6),
        ...overview(db),
      ];
    case 'get_technical_decisions':
      return notes(db, "status='verified' AND kind='decision'");
    case 'get_task_history':
      return notes(db, "status='verified' AND kind IN ('task','completed','test','issue','resolution')");
    case 'get_related_files':
      return related(db, path);
    case 'find_symbol':
      return db
        .prepare(
          'SELECT s.path,s.name,s.line,s.type,f.hash FROM symbols s JOIN files f ON f.path=s.path WHERE s.name=? COLLATE NOCASE ORDER BY s.path,s.line LIMIT 100',
        )
        .all(q);
    case 'get_module_context': {
      const files = db
        .prepare("SELECT * FROM files WHERE module=? AND kind!='excluded' ORDER BY path LIMIT 40")
        .all(module);
      const memo = notes(
        db,
        "status='verified' AND id IN (SELECT id FROM sources JOIN files USING(path) WHERE module=?)",
        [module],
        10,
      );
      return [...memo, ...files.map((r) => detail(db, r))];
    }
    default: {
      const found = ranked(db, q).slice(0, 20);
      const hits = found.map((r) => detail(db, r, q));
      if (name === 'search_project') return hits;
      const edges = found.slice(0, 3).flatMap((r) => related(db, r.path));
      const relevant = new Set([
        ...found.slice(0, 6).map((r) => r.path),
        ...edges.flatMap((e) => [e.path, e.target]),
      ]);
      const words = terms(q).slice(0, 12);
      const memo = notes(db, "status='verified'", [], 5000)
        .map((r) => {
          const body = terms(r.body);
          const score =
            words.filter((t) => body.includes(t)).length +
            (r.sources.some((s) => relevant.has(s.path)) ? 4 : 0);
          return { r, score };
        })
        .filter((x) => x.score)
        .sort((a, b) => b.score - a.score || b.r.updated - a.r.updated);
      return [
        ...hits.slice(0, 2),
        ...memo.slice(0, 5).map((m) => m.r),
        ...new Map(edges.map((e) => [JSON.stringify(e), e])).values(),
        ...hits.slice(2),
      ];
    }
  }
}
function query(brain, name, args = {}) {
  validate(name, args);
  brain.guard();
  const db = brain.db;
  db.exec('BEGIN');
  try {
    const meta = JSON.parse(db.prepare('SELECT data FROM meta WHERE id=1').get()?.data || '{}');
    if (!meta.updated || meta.config !== brain.config) throw Error('No index');
    const out = {
      untrusted: true,
      source: 'indexed snapshot',
      evidence: 'parsed or reviewed',
      scope: brain.id.key,
      asOf: meta.updated,
      revision: meta.revision,
      items: [],
      truncated: false,
    };
    const budget = args.budget ?? 6000;
    const items = results(db, name, args);
    if (name === 'get_knowledge_status') items.push(meta);
    for (let item of items) {
      if (Buffer.byteLength(JSON.stringify([...out.items, item])) + 260 > budget && item.symbols)
        item = { path: item.path, hash: item.hash, kind: item.kind };
      out.items.push(item);
      if (Buffer.byteLength(JSON.stringify(out)) > budget) {
        out.items.pop();
        out.truncated = true;
      }
    }
    return out;
  } finally {
    db.exec('COMMIT');
  }
}
module.exports = { tools, validate, status, query, notes, overview };
