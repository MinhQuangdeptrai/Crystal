'use strict';
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const hash = (data) => require('node:crypto').createHash('sha256').update(data).digest('hex');
const root = path.resolve('.crystal-local/m11');
const load = (n) => fs.readFileSync(path.join(root, n), 'utf8').trim();
const dir = load('profile.txt'),
  project = path.join(dir, 'BlinkTest');
const state = require('../extensions/crystal-foundation/jcode/runtime.cjs').stateDirectory;
const storage = path.join(dir, 'data/User/workspaceStorage');
function receipt(phase) {
  const uid = load(phase + '.uid');
  const home = fs
    .readdirSync(storage)
    .map((d) => state(path.join(storage, d, 'crystal.crystal-foundation', 'jcode', hash(project)), uid))
    .find((d) => fs.existsSync(d));
  assert(home);
  const folder = path.join(home, 'sessions');
  const journal = fs.readdirSync(folder).find((s) => s.endsWith('.journal.jsonl'));
  const data = journal ? fs.readFileSync(path.join(folder, journal), 'utf8') : '';
  const session = JSON.parse(
    fs.readFileSync(
      path.join(
        folder,
        journal
          ? journal.replace('.journal.jsonl', '.json')
          : fs.readdirSync(folder).find((f) => f.endsWith('.json')),
      ),
      'utf8',
    ),
  );
  assert.equal(session.model, 'deepseek-v4.1-flash');
  assert.equal(session.provider_key, 'openai-compatible');
  const blocks = [
    ...session.messages,
    ...data
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .flatMap((s) => JSON.parse(s).append_messages || []),
  ].flatMap((m) => m.content);
  const calls = blocks
    .filter((b) => b.type === 'tool_use')
    .map((c) => {
      const result = blocks.find((b) => b.type === 'tool_result' && b.tool_use_id === c.id);
      const text = result?.content || '';
      const row = {
        name: c.name,
        path: c.input.path,
        result: result ? hash(text) : null,
        error: result?.is_error,
      };
      if (c.name === 'powershell') {
        row.exit = text.match(/Exit \d+/)?.[0];
        row.tests = text.match(/Ran \d+ tests?/i)?.[0];
        row.failure = text.includes('ModuleNotFoundError')
          ? 'ModuleNotFoundError'
          : text.match(/FAILED \(.+\)/)?.[0];
        row.ok = /\bOK\b/.test(text);
      }
      if (c.name === 'compile_firmware' && text.startsWith('{')) {
        const { success, source, fqbn } = JSON.parse(text);
        Object.assign(row, { success, source, fqbn });
      }
      return row;
    });
  return {
    uid,
    phase,
    model: session.model,
    provider: session.provider_key,
    messagesSha256: hash(JSON.stringify(blocks)),
    reasoning: blocks.some((b) => b.type === 'reasoning'),
    calls,
  };
}

const dest = path.resolve('evidence/m11');
fs.mkdirSync(dest, { recursive: true });
const save = (p, v) => {
  const s =
    (typeof v === 'string' ? v : JSON.stringify(v, null, 2))
      .trimEnd()
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+$/gm, '') + '\n';
  if (process.env.VILAO_API_KEY && s.includes(process.env.VILAO_API_KEY)) throw Error('Unsafe evidence');
  fs.writeFileSync(path.join(dest, p), s);
};
const desktop = load('desktop.jsonl').split(/\r?\n/).map(JSON.parse);
const events = (phase, name) => desktop.filter((r) => r[2] === phase && r[3] === name);
const rows = ['A', 'B', 'C'].map(receipt);
for (const r of rows) {
  assert(events(r.phase, 'session').some((e) => e[4] === r.uid));
  assert(events(r.phase, 'result').some((e) => e.at(-1).stream));
  assert(r.calls.every((c) => c.result));
}
const run = (i) => rows[i].calls.filter((c) => c.name === 'powershell');
assert(run(0)[0].failure === 'ModuleNotFoundError' && run(0).at(-1).ok);
for (const p of ['inventory.py', 'report.py', 'README.md', 'test_inventory.py'])
  assert(rows[0].calls.some((c) => c.path === p && c.name === 'create_file'));
assert(run(1)[0].failure && run(1).at(-1).ok);
for (const p of ['price.py', 'receipt.py']) {
  assert(rows[1].calls.some((c) => c.path === p && c.name === 'read_file'));
  assert(rows[1].calls.some((c) => c.path === p && ['edit_file', 'write_file'].includes(c.name)));
}
const compile = rows[2].calls.find((c) => c.name === 'compile_firmware');
assert(
  compile.success && compile.fqbn === 'arduino:avr:uno' && compile.source === events('C', 'sketch')[0][4],
);
assert(
  events('review', 'restored bytes').some(
    (e) => e[4] === hash(fs.readFileSync(path.join(project, 'BlinkTest.ino'))),
  ),
);
const tests = {};
for (const [kind, name] of [
  ['source', 'source30final'],
  ['packaged', 'packaged30'],
]) {
  const log = load(name + '.log');
  tests[kind] = Object.fromEntries(
    ['tests', 'pass', 'fail', 'skipped', 'cancelled'].map((n) => [
      n,
      Number(log.match(new RegExp('ℹ ' + n + ' (\\d+)'))[1]),
    ]),
  );
  assert(tests[kind].tests === tests[kind].pass && tests[kind].pass > 60);
  save(kind + '-tests.txt', log);
}
const records = desktop.map((row) => (row[3] === 'controls' ? row.slice(0, 4) : row));
save('desktop.jsonl', records.map((r) => JSON.stringify(r)).join('\n'));
const versions = ['c-25', 'c-26', 'c-27', 'c-28', 'c-29', 'c-30'].map((v) =>
  JSON.parse(load('verified-' + v + '.json')),
);
const archive = JSON.parse(load('archive30.json'));
const projectFiles = Object.fromEntries(
  fs
    .readdirSync(project)
    .filter((n) => /\.(py|md|ino)$/.test(n))
    .map((n) => [n, hash(fs.readFileSync(path.join(project, n)))]),
);

assert(events('B', 'diff check').some((e) => e[5].length === 7 && e[5].every((pair) => pair[1])));
assert(events('final', 'opened native diff').length === 2);
assert(run(0).length === 6 && run(0)[1].ok && run(0)[2].failure && run(0)[3].ok);
assert(run(0)[4].failure && run(0)[5].ok);
assert(events('value', 'session').some((e) => e[1] === 'c-28' && e[4] === rows[0].uid));
for (const name of ['inventory.py', 'test_value.py'])
  assert(events('resume', 'restored diff').some((e) => e[1] === 'c-28' && e[4] === name));
assert(rows[0].calls.some((c) => c.name === 'create_file' && c.path === 'test_value.py'));
assert(rows[0].calls.some((c) => c.name === 'edit_file' && c.path === 'inventory.py'));
const rejected = receipt('deny');
assert.deepEqual(
  rejected.calls.map((c) => [c.name, c.error]),
  [
    ['delete_file', true],
    ['powershell', true],
  ],
);
assert.equal(fs.readFileSync(path.join(project, 'unused.txt'), 'utf8'), 'keep\n');
for (const stage of ['sleep', 'stop'])
  assert(events(stage, 'result').some((r) => r[4].startsWith('Cancelled') && r.at(-1).stop));
const checks = JSON.parse(load('boundaries30.json'));
for (const [phase, event] of [
  ['crash', 'extension host terminated'],
  ['resume', 'restored diff'],
  ['tabs', 'same owner refused'],
  ['tabs', 'independent sessions'],
])
  assert(events(phase, event).some((e) => e[1] === 'c-28'));
const recovery = JSON.parse(load('recovery.json'));
assert.equal(rows[0].messagesSha256, recovery.contentHash);
assert(events('resume', 'restored').some((e) => e[1] === 'c-30' && e[4] === rows[0].uid));
recovery.recoveredContentMatches = true;
const acceptance = require('./m11-matrix.json');
const baseline = JSON.parse(load('baseline.json'));
const prompts = fs
  .readdirSync(root)
  .filter((f) => f.endsWith('.submitted'))
  .map((f) => f.split('.')[0]);
const evidence = {
  liveStages: {
    'c-25': ['A'],
    'c-26': ['B', 'C', 'deny', 'stop', 'sleep'],
    'c-27': ['final (continued A)'],
    'c-28': ['value (resumed A, live inventory valuation and tests)'],
  },
  target: 'c-30',
  recovery,
  baseline,
  versions,
  archive,
  tests,
  checks,
  projectFiles,
  paidSubmissions: prompts,
  liveProvider: 'Vilao',
  model: 'deepseek-v4.1-flash',
  sessions: [...rows, rejected],
  acceptance,
};
save('acceptance.json', evidence);
console.log('Recorded', prompts.length, 'bounded desktop submissions');
