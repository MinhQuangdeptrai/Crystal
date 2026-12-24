// Benchmark sources are read-only. Only the generated replica is modified.
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { Brain } = require('../extensions/crystal-foundation/brain/store.cjs');
const { query } = require('../extensions/crystal-foundation/brain/query.cjs');
const cases = require('./m2-cases.json');
const { execFileSync } = require('node:child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crystal-bench-'));
const storage = path.join(tmp, 'index');
const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..');
const name = path.basename(root);
const opts = { root, storage, trusted: true };
const git = (...args) =>
  execFileSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', root, ...args], {
    encoding: 'utf8',
    windowsHide: true,
  }).trim();
const start = performance.now();
let b = new Brain(opts);
const cold = b.scan();
const coldMs = performance.now() - start;
b.close();
const warmStart = performance.now();
b = new Brain(opts);
const warm = b.scan();
const warmMs = performance.now() - warmStart;
const inventory = query(b, 'get_knowledge_status').items[0];
const checks = cases[name].map(([q, file]) => {
  const items = query(b, 'search_project', { query: q, budget: 18000 }).items;
  const rank = items.findIndex((r) => r.path === file) + 1;
  return { query: q, rank: rank || null, hit: rank > 0 && rank <= 5 };
});
const times = [];
for (let i = 0; i < 40; i++) {
  const t = performance.now();
  query(b, 'build_task_context', { query: cases[name][i % 10][0], budget: 6000 });
  times.push(performance.now() - t);
}
times.sort((a, b) => a - b);
const files = b.db.prepare("SELECT path FROM files WHERE kind!='excluded'").all();
b.close();
const replica = path.join(tmp, 'snapshot');
fs.mkdirSync(replica);
for (const { path: p } of files) {
  const out = path.join(replica, p);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.copyFileSync(path.join(root, p), out);
}
execFileSync('git', ['-C', replica, 'init', '--quiet', '--template=', '-b', 'benchmark'], {
  windowsHide: true,
});
const changed = cases[name][0][1];
const copy = new Brain({ root: replica, storage, trusted: true });
copy.scan();
fs.appendFileSync(path.join(replica, changed), '\n' + (name === 'Under' ? '#' : '//') + ' changed\n');
const delta = copy.scan({ paths: [changed] });
copy.close();
const result = {
  name,
  revision: git('rev-parse', 'HEAD'),
  dirty: !!git('status', '--porcelain'),
  node: process.version,
  coldMs,
  warmMs,
  cold,
  warm,
  inventory,
  delta,
  contextMedianMs: times[19],
  contextP95Ms: times[37],
  peakRssKiB: process.resourceUsage().maxRSS,
  dbBytes: fs.statSync(b.file).size,
  checks,
  top5: checks.filter((x) => x.hit).length,
};
for (const field of [cold, warm, delta]) {
  delete field.config;
  delete field.branch;
  delete field.revision;
}
console.log(JSON.stringify(result, (_, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v), 2));
fs.rmSync(tmp, { recursive: true, force: true });
