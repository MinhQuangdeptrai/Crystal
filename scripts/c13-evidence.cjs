'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const base = path.resolve('.crystal-local/c13'),
  dest = 'evidence/c13/';
const lines = (file) =>
  fs
    .readFileSync(file, 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((x) => JSON.parse(x));
for (const n of ['baseline', 'final']) {
  const text = fs.readFileSync(path.join(base, n + '.txt'), 'utf8');
  assert.ok(text.includes('pass ' + (n === 'baseline' ? 45 : 48)) && text.includes('fail 0'));
  fs.writeFileSync(dest + n + '.txt', text.replace(/ +$/gm, ''));
}
const raw = lines(path.join(base, 'desktop.log'));
const events = [];
for (const row of raw) {
  if (row.stage) {
    events.push({ stage: row.stage, pid: row.pid, errors: row.errors.length });
    continue;
  }
  if (row.error) continue;
  const { step, result } = row;
  if (
    [
      'before',
      'first',
      'search',
      'create',
      'uno',
      'bad',
      'good',
      'reopen',
      'diff',
      'rollback',
      'browser',
      'browser-mcp',
      'prepare',
      'seed-agy',
      'check-build',
      'send-claude',
      'send-agy',
      'send-agy-second',
      'agy-rebuild',
      'agy-transport',
      'agy-proof',
    ].includes(step)
  )
    events.push({ step, result, errors: row.errors.length });
  if (step === 'agy-observe' && result?.events?.[0]?.startsWith('Stopped because the required crystal_brain'))
    events.push({ step, stopped: result.events[0] });
  if (step === 'agy-state' && result?.dialog?.some(t=>t.includes('Compile for antigravity?')))
    events.push({ step, compileApprovalPending: true, edited: result.edit });
  if (['claude-state', 'agy-state'].includes(step) && result.edit && result.pass && !result.busy)
    events.push({ step, result, errors: row.errors.length });
  if (step === 'proof-claude')
    events.push({
      step,
      calls: result.calls.filter((x) =>
        /^(Crystal Brain MCP|Board FQBN|First installed library|Failed symbol|compile_firmware:|arduino:avr|Servo|\[\{"file":"Probe)/.test(
          x,
        ),
      ),
    });
}
const toolEvents = lines(
  path.join(base, 'ui/User/globalStorage/crystal.crystal-foundation/brain-events.jsonl'),
)
  .filter((e) => e.status === 'tools-listed')
  .map(({ agent, at, count }) => ({ agent, at, count }));
const activation = [];
for (const name of fs.readdirSync(path.join(base, 'ui/logs'))) {
  const file = path.join(base, 'ui/logs', name, 'window1/exthost/exthost.log');
  if (!fs.existsSync(file)) continue;
  for (const l of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = l.match(
      /^(.{23}).*doActivateExtension (crystal\.crystal-foundation|Anthropic\.claude-code|google\.google-antigravity),/i,
    );
    if (match) activation.push({ time: match[1], extension: match[2] });
  }
}
const data = JSON.stringify({ activation, toolEvents, events }, null, 2);
assert.ok(!/Users\\|password|api_key|auth_token|Bearer /i.test(data));
fs.writeFileSync(dest + 'runtime.json', data + '\n');
