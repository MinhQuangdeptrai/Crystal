'use strict';
// Verify the saved evidence without another model call. Never copy transcripts or environment snapshots.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const hash = (data) => createHash('sha256').update(data).digest('hex');
const root = path.resolve('.crystal-local/jcode-lab'),
  out = path.resolve('evidence/jcode');
const desktop = fs
  .readFileSync(path.join(root, 'desktop.jsonl'), 'utf8')
  .trim()
  .split(/\r?\n/)
  .map(JSON.parse);
const load = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const save = (file, data) => {
  if (process.env.VILAO_API_KEY && data.includes(process.env.VILAO_API_KEY))
    throw Error('Credential in evidence');
  fs.writeFileSync(path.join(out, file), data.replaceAll('\r\n', '\n').replace(/[ \t]+$/gm, '').trimEnd() + '\n');
};
fs.mkdirSync(out, { recursive: true });
const verified = JSON.parse(load('verified.json')),
  archive = JSON.parse(load('archive.json'));
const rows = desktop.filter((r) => r[1] === verified.stage);
const restored = rows.find((r) => r[2] === 'resume' && r[3] === 'restored');
const cancelled = rows.find((r) => r[2] === 'cancel' && r[3] === 'result' && r[4] === 'Cancelled');
assert(restored.at(-1) && cancelled[7] > 0);
const profile = load('profile.txt'),
  fixture = path.join(profile, 'BlinkTest', 'BlinkTest.ino');
const homes = path.join(process.env.LOCALAPPDATA, 'Crystal', 'Jcode');
const storage = path.join(profile, 'data', 'User', 'workspaceStorage');
const state = require('../extensions/crystal-foundation/jcode/runtime.cjs').stateDirectory;
const project = hash(path.dirname(fixture));
const home = fs
  .readdirSync(storage)
  .map((d) => state(path.join(storage, d, 'crystal.crystal-foundation', 'jcode', project), restored[4]))
  .find((d) => fs.existsSync(d));
assert(home && path.dirname(home) === homes);
const folder = path.join(home, 'sessions');
const file = fs.readdirSync(folder).find((f) => f.endsWith('.journal.jsonl'));
const journal = fs.readFileSync(path.join(folder, file), 'utf8');
const session = JSON.parse(
  fs.readFileSync(path.join(folder, file.replace('.journal.jsonl', '.json')), 'utf8'),
);
assert.equal(session.provider_key, 'openai-compatible');
assert.equal(session.model, 'deepseek-v4.1-flash');
const blocks = journal
  .trim()
  .split(/\r?\n/)
  .flatMap((row) => JSON.parse(row).append_messages || [])
  .flatMap((m) => m.content);
const calls = blocks.filter((b) => b.type === 'tool_use');
assert.deepEqual(
  calls.map((c) => c.name),
  ['read_file', 'write_file', 'powershell', 'compile_firmware'],
);
const results = calls.map(
  (c) => blocks.find((b) => b.type === 'tool_result' && b.tool_use_id === c.id).content,
);
const original = fs.readFileSync(fixture, 'utf8');
assert.equal(results[0], original);
assert.equal(calls[1].input.text, original.replace('delay(120)', 'delay(240)'));
assert.equal(calls[2].input.command, 'Write-Output CRYSTAL_JCODE_OK');
assert.equal(results[2].trim(), 'CRYSTAL_JCODE_OK');
const compiled = JSON.parse(results[3]);
assert(
  compiled.success && compiled.fqbn === 'arduino:avr:uno' && compiled.source === hash(calls[1].input.text),
);
assert(rows.some((r) => r[3] === 'restored exact original' && r[4] === hash(original)));
assert(rows.some((r) => r[3] === 'diff contains both delay values'));
assert(rows.some((r) => r[3] === 'provider discovery'));
const receipt = {
  verified,
  archive,
  sessionHash: hash(session.id),
  journalDigest: hash(journal),
  model: session.model,
  toolCalls: calls.map((c) => c.name),
  terminalOutput: results[2].trim(),
  compile: compiled,
  restoredSha256: hash(original),
  restartMarker: true,
  cancelledDuringStream: true,
};
save('acceptance.json', JSON.stringify(receipt, null, 2));
for (const [name, target] of [
  ['trial1.log', 'sdk.txt'],
  ['test.log', 'source-tests.txt'],
  ['packaged-test.log', 'packaged-tests.txt'],
  ['desktop.jsonl', 'desktop.jsonl'],
])
  save(target, load(name));
console.log('Verified session, calls, compiler result, rollback, restart, cancellation and discovery.');
