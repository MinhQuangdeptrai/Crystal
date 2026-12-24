'use strict';
// Isolated M3 fixture only. Run each transition with the desktop closed.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { run, root, storage, expected, setup, dir } = require('./m3-fixture.cjs');
const { agents, descriptor } = require(dir + '/integration.cjs');
const folder = path.join(run, 'reliability');
const gemini = path.join(root, 'GEMINI.md');
const instructions = Buffer.from(
  '# Repository conventions\r\nKeep existing source comments. Use JavaScript for examples.\r\n',
);
const rule = path.join(root, '.agents/rules/crystal-brain.md');
const local = path.join(root, '.claude/settings.local.json');
const digest = (data) => createHash('sha256').update(data).digest('hex');
const receipt = (stage) => path.join(folder, stage + '.json');
function checkRules() {
  if (!fs.readFileSync(gemini).equals(instructions)) throw Error('Unexpected instruction change');
  return digest(instructions);
}
function settings(probe) {
  const command = [
    process.execPath,
    ...(probe ? [__filename] : []),
    path.join(dir, 'agent.cjs'),
    'hook',
    descriptor(storage, root, 'claude'),
  ]
    .map((x) => '"' + x.replaceAll('\\', '/') + '"')
    .join(' ');
  return (
    JSON.stringify(
      { hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command, timeout: 8 }] }] } },
      null,
      2,
    ) + '\n'
  );
}
function swap(probe) {
  if (fs.readFileSync(local, 'utf8') !== settings(!probe)) throw Error('Unexpected hook settings');
  fs.writeFileSync(local, settings(probe));
}
function transition(stage) {
  const order = ['blind', 'first', 'rotation', 'revoke', 'done'];
  if (!order.includes(stage) || order.find((s) => !fs.existsSync(receipt(s))) !== stage)
    throw Error('Wrong fixture phase or transition already recorded');
  if (fs.realpathSync.native(root) !== root || fs.realpathSync.native(storage) !== storage)
    throw Error('Unexpected fixture redirect');
  if (stage === 'blind') {
    for (const file of [local, rule, gemini, path.join(root, 'packing.cjs')]) assert.ok(!fs.existsSync(file));
    fs.mkdirSync(folder);
    fs.writeFileSync(gemini, instructions, { flag: 'wx' });
    setup('control', true);
  }
  const geminiSha256 = checkRules();
  const before = expected();
  if (stage === 'first') {
    setup('enabled', true);
    assert.match(fs.readFileSync(rule, 'utf8'), /^---\ntrigger: always_on\n---/);
    swap(true);
  }
  if (stage === 'rotation') setup('updated', true);
  const after = expected();
  assert.equal(before.scope, after.scope);
  assert.equal(before.id, after.id);
  assert.equal(after.status, 'verified');
  assert.equal(before.tag !== after.tag, stage === 'rotation');
  if (stage === 'revoke') {
    swap(false);
    for (const agent of agents)
      require(dir + '/configure.cjs').configure({ root, storage, agent, enable: false });
  }
  if (stage === 'revoke' || stage === 'done') {
    for (const agent of agents) {
      const file = descriptor(storage, root, agent);
      assert.ok(!fs.existsSync(file) && !fs.existsSync(file + '.live'));
    }
    assert.ok(!fs.existsSync(rule) && !fs.existsSync(local));
  }
  if (stage === 'done') {
    setup('stale', true);
    setup('cleanup', true);
  }
  checkRules();
  const result = {
    stage,
    at: Date.now(),
    geminiSha256,
    sameDecision: before.id === after.id,
    rotated: before.tag !== after.tag,
    modularRule: fs.existsSync(rule),
  };
  fs.writeFileSync(receipt(stage), JSON.stringify(result), { flag: 'wx' });
  console.log(result);
  if (stage === 'done') fs.unlinkSync(gemini); // synthetic file exclusively created above
}
// Observe only our own command's stdout, never vendor transcripts. Pass bytes through unchanged.
function probe() {
  const args = process.argv.slice(2);
  assert.deepEqual(
    args.map((p) => path.normalize(p)),
    [path.join(dir, 'agent.cjs'), 'hook', descriptor(storage, root, 'claude')],
  );
  const child = require('node:child_process').spawnSync(process.execPath, args, {
    windowsHide: true,
    stdio: ['inherit', 'pipe', 'ignore'],
    timeout: 6500,
  });
  if (child.status !== 0) throw Error('Adapter did not exit successfully');
  const { hookSpecificOutput: out } = JSON.parse(child.stdout);
  const { tag } = expected();
  const text = out?.additionalContext || '';
  const event = {
    exit: child.status,
    eventValid: out?.hookEventName === 'UserPromptSubmit',
    bytes: Buffer.byteLength(text),
    currentValue: text.includes(tag),
  };
  process.stdout.write(child.stdout, (err) => {
    fs.appendFileSync(
      path.join(folder, 'stdout.jsonl'),
      JSON.stringify({ ...event, flushed: !err, at: Date.now() }) + '\n',
    );
  });
}
module.exports = { folder, checkRules };
if (require.main === module) {
  if (process.argv[3] === 'hook') probe();
  else transition(process.argv[2]);
}
