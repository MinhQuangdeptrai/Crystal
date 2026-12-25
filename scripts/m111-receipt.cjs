'use strict';
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const hash = (data) => require('node:crypto').createHash('sha256').update(data).digest('hex');
const lab = path.resolve('.crystal-local/m111'),
  root = path.join(lab, 'final');
const shared = (n) => fs.readFileSync(path.join(lab, n), 'utf8').trim();
const load = (n) => fs.readFileSync(path.join(root, n), 'utf8').trim();
const dir = load('profile.txt'),
  project = path.join(dir, 'BlinkTest');
const exe = path.resolve('.crystal-local/m7/package-c-33/Crystal.exe'),
  store = root;

function sessions(name) {
  const uid = fs.readFileSync(path.join(store, name + '.uid'), 'utf8');
  const stat = fs.statSync(project, { bigint: true });
  const scope = hash(JSON.stringify([fs.realpathSync.native(project), String(stat.dev), String(stat.ino)]));
  const storage = path.join(dir, 'data/User/globalStorage/crystal.crystal-foundation/jcode', scope);
  const { stateDirectory } = require(
    path.join(path.dirname(exe), 'resources/app/extensions/crystal-foundation/jcode/runtime.cjs'),
  );
  return path.join(stateDirectory(storage, uid), 'sessions');
}
function receipt(phase, offline) {
  const uid = load(phase + '.uid');
  const folder = offline || sessions(phase);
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
      if (c.name === 'find_symbol') row.verified = text.includes('quote.py') && text.includes('pack_total');
      if (c.name === 'read_page') row.verified = text.includes('Batch ' + hash(dir).slice(0, 10));
      if (c.name === 'open_url')
        row.verified = text.includes('openedInCrystal') && text.includes('127.0.0.1');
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
    returnedBatchId:
      phase === 'code'
        ? blocks
            .filter((b) => b.type === 'text')
            .at(-1)
            ?.text.includes(hash(dir).slice(0, 10))
        : undefined,
    reasoning: blocks.some((b) => b.type === 'reasoning'),
    calls,
  };
}

const dest = path.resolve('evidence/m111');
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
const events = (phase, name) => desktop.filter((r) => r[1] === 'c-33' && r[2] === phase && r[3] === name);

const rows = ['code', 'compile'].map((n) => receipt(n));
for (const r of rows) {
  assert.equal(events(r.phase, 'session').length, 1);
  assert.equal(events(r.phase, 'session')[0][4], r.uid);
  assert.equal(events(r.phase, 'turn').length, 1);
  assert(events(r.phase, 'turn')[0][6].updates > 1);
  assert(r.calls.every((c) => c.result));
  assert(fs.existsSync(path.join(root, r.phase + '.submitted')));
}
const commands = rows[0].calls.filter((c) => c.name === 'powershell');
assert.equal(commands.length, 2);
assert.equal(commands[0].failure, 'FAILED (failures=2)');
assert.equal(commands[1].ok, true);
assert.equal(events('code', 'turn')[0][4], 'Complete · retry passed');
assert.equal(
  events('code', 'approved').filter((r) => r[4].startsWith('Run PowerShell'))[0][6],
  events('code', 'approved').filter((r) => r[4].startsWith('Run PowerShell'))[1][6],
);
const names = ['label.py', 'quote.py'];
for (const phase of ['code', 'restart', 'recover']) {
  const count = phase === 'code' ? 1 : events(phase, 'session open').length;
  assert(count > 0);
  for (const file of names) {
    assert(rows[0].calls.some((c) => c.name === 'edit_file' && c.path === file && !c.error));
    assert.equal(events(phase, 'native diff').filter((r) => r[4] === file).length, count);
  }
  const reviews = events(phase, 'review');
  assert.equal(reviews.length, count);
  assert(reviews.every((r) => r[4] === events('code', 'review')[0][4] && r[5] === 4 && r[6].every(Boolean)));
}
const mcp = rows[0].calls.filter((c) => ['find_symbol', 'open_url', 'read_page'].includes(c.name));
assert.deepEqual(
  mcp.map((c) => c.name),
  ['find_symbol', 'open_url', 'read_page'],
);
assert(mcp.every((c) => c.verified && !c.error));
// The assistant may format "Batch" separately from the ID. Verify the actual ID
// in the final persisted response and the full page in read_page above.
assert(rows[0].returnedBatchId);
assert(rows[1].calls.some((c) => c.name === 'compile_firmware'));
assert(
  events('compile', 'compile active')[0][4].some(([n]) =>
    ['avr-g++.exe', 'avr-gcc.exe', 'cc1plus.exe', 'arduino-cli.exe'].includes(n),
  ),
);
assert(events('compile', 'turn')[0][4].startsWith('Cancelled'));
assert(events('compile', 'compile tree gone')[0][4].includes('compile_firmware · cancelled'));
const opened = events('windows', 'session open').slice(-3);
assert.equal(opened[0][5], 'Restored');
assert(opened[1][5].startsWith('Session is active') && opened[1][8] === 0);
assert.equal(opened[2][5], 'Restored');
assert(events('windows', 'transfer complete').length);
assert(events('windows', 'two windows').at(-1)[5].length === 2);
const restored = [
  ...events('restart', 'session open'),
  ...events('recover', 'session open'),
  opened[0],
  opened[2],
];
assert(restored.every((r) => r[5] === 'Restored' && r[4] === rows[0].uid && r[7] === restored[0][7]));
const snapshots = fs
  .readdirSync(root)
  .filter((n) => n.startsWith('offline-'))
  .map((d) => receipt('code', path.join(root, d)).messagesSha256);
assert(snapshots.length >= 2 && snapshots.every((h) => h === rows[0].messagesSha256));
for (const agent of ['antigravity', 'claude']) {
  const view = events(agent, 'vendor view').at(-1);
  assert(view[5] > 0 && view[6] === false);
}
const regression = {};
for (const file of ['source33.log', 'packaged-c-33.log']) {
  const output = shared(file);
  assert(/pass 69\b/.test(output) && /fail 0\b/.test(output) && /skipped 0\b/.test(output));
  regression[file] = 69;
  save(file.replace('.log', '.txt'), output);
}
const sorted = (a) => [...a].sort((a, b) => a - b);
const stats = (a) => {
  const v = sorted(a);
  return {
    n: v.length,
    min: v[0],
    median: (v[Math.floor((v.length - 1) / 2)] + v[Math.floor(v.length / 2)]) / 2,
    max: v.at(-1),
  };
};
const perf = {
  workbenchMs: stats(events('restart', 'workbench').map((r) => r[5])),
  chatReadyMs: stats(events('restart', 'chat ready').map((r) => r[4])),
  restoredMs: stats(events('restart', 'session open').map((r) => r[6])),
  composerRoundTripMs: stats(events('restart', 'composer round trips ms').flatMap((r) => r[4])),
  workingSetMiB: stats(events('restart', 'windows memory sample').map((r) => r[5])),
  privateCommitMiB: stats(events('restart', 'windows memory sample').map((r) => r[6])),
  live: rows.map(({ phase }) => {
    const [, , , , status, elapsedMs, stream, usage] = events(phase, 'turn')[0];
    return { phase, status, elapsedMs, stream, usage };
  }),
};
assert(perf.restoredMs.n >= 3 && perf.composerRoundTripMs.n >= 36);
const report = {
  stage: 'c-33',
  product: '01a54c7',
  baseline: '19e0dcd',
  verified: JSON.parse(shared('verified-c-33.json')),
  zip: JSON.parse(shared('archive33.json')),
  regression,
  paidUserTurns: rows.length,
  rows,
  perf,
  snapshots,
  restoredBodySHA256: restored[0][7],
  normalRestarts: events('restart', 'session open').length,
  interruptedSnapshotFixtures: events('recover', 'session open').length,
  stopToCancelledMs: events('compile', 'cancel ms')[0][4],
};
save('acceptance.json', report);
save('desktop.jsonl', load('desktop.jsonl'));
save('interim-desktop.jsonl', shared('desktop.jsonl'));
console.log(JSON.stringify(perf));
