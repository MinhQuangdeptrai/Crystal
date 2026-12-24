'use strict';
const { query, status } = require('./query.cjs');
const { secret, allowed } = require('./scope.cjs');
const { terms } = require('./parse.cjs');
const budget = 3584;
const ignore = new Set(
  'what when which have does your where should please this these could would based that there with project from using file code read task make given answer'.split(
    ' ',
  ),
);
function deliver(brain, { query: text, budget: limit = budget }) {
  if (typeof text !== 'string' || !text.trim() || secret.test(text)) throw Error('No eligible query');
  const keywords = [...new Set(terms(text).filter((t) => !ignore.has(t)))].slice(0, 12);
  const stale = status(brain.db).stale;
  const data = query(brain, 'build_task_context', {
    query: keywords.join(' ').slice(0, 240) || '__',
    budget: 24576,
  });
  const result = { untrusted: true, asOf: data.asOf, revision: data.revision, items: [] };
  let excluded = 0;
  // Re-read only the candidate evidence. A delayed watcher must not release a stale note.
  const verified = new Map();
  function current(src) {
    if (!src.hash || !allowed(src.path, brain.exclude)) return false;
    if (!verified.has(src.path)) {
      try {
        verified.set(src.path, brain.fingerprint(src.path));
      } catch {
        verified.set(src.path, null);
      }
    }
    return verified.get(src.path) === src.hash;
  }
  const add = (item) => {
    result.items.push(item);
    if (Buffer.byteLength(JSON.stringify(result)) > Math.min(limit, budget)) result.items.pop();
  };
  const relevant = (value) => terms(value).some((t) => keywords.includes(t));
  for (const note of data.items.filter((r) => r.status === 'verified' && r.sources)) {
    if (!relevant(note.body + ' ' + note.sources.map((s) => s.path).join(' ')) || secret.test(note.body))
      continue;
    if (!note.sources.every(current)) {
      excluded++;
      continue;
    }
    add({
      kind: note.kind,
      verified: note.body,
      sources: note.sources.map((s) => s.path),
      updated: note.updated,
    });
  }
  for (const r of data.items.filter((r) => r.hash && r.symbols)) {
    if (!relevant(r.path + ' ' + r.symbols.map((s) => s.name).join(' '))) continue;
    if (!current(r)) {
      excluded++;
      continue;
    }
    add({ path: r.path, declarations: r.symbols.slice(0, 4).map((s) => [s.name, s.line]) });
  }
  brain.guard();
  return { result, scope: data.scope, stale, excluded };
}
module.exports = { deliver, budget };
