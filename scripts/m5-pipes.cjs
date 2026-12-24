'use strict';
const { dir } = require('./m3-fixture.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  net = require('node:net');
const { once } = require('node:events');
const { execFileSync } = require('node:child_process');
const { createInterface } = require('node:readline');
const assert = require('node:assert/strict');
const { Client } = require(dir + '/client.cjs');
const { configure } = require(dir + '/configure.cjs');
const { descriptor, connect } = require(dir + '/integration.cjs');
const { endpoint } = require(dir + '/mcp.cjs');
const { base, dump } = require('./m5-desktop.cjs');
const home = fs.mkdtempSync(path.join(base, 'pipes-'));
const storage = path.join(home, 'storage');
fs.mkdirSync(storage);
const canary = 'FAKE_PRIVATE_VALUE_M5';
const checks = [],
  cleanup = [];
const passed = (s) => {
  console.log(s);
  checks.push(s);
};
async function fixture(id, agent) {
  const root = path.join(home, id);
  fs.mkdirSync(root);
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { windowsHide: true });
  const write = (p, s) => fs.writeFileSync(path.join(root, p), s);
  write('ledger.ts', 'export const ledger=1');
  write('.env', canary);
  write('unsafe.ts', 'const password="' + canary + '"');
  git('init', '-q', '--template=', '-b', 'main');
  git('add', 'ledger.ts');
  git(
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=test@example.invalid',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'fixture',
  );
  const opts = { root, storage, agent, trusted: true };
  const grant = (enable) => configure({ ...opts, node: process.execPath, enable, mcpOnly: true });
  grant(true);
  const client = new Client(opts);
  let server,
    active = true,
    ready = true;
  const file = descriptor(storage, root, agent);
  const open = async () => {
    server = await connect({ ...opts, client, active: () => active, ready: () => ready, observe: () => {} });
    return JSON.parse(fs.readFileSync(file + '.live')).mcp;
  };
  cleanup.push(async () => {
    server?.dispose();
    await client.dispose();
    if (fs.existsSync(file)) grant(false);
  });
  await client.call('scan');
  const body = 'Reviewed ledger decision for ' + id;
  const panel = await client.call('write', {
    action: 'create',
    kind: 'decision',
    body,
    paths: ['ledger.ts'],
  });
  await client.call('write', { action: 'verify', id: panel.notes[0].id });
  return {
    client,
    git,
    write,
    body,
    open,
    grant,
    stop: () => server.dispose(),
    active: (v) => (active = v),
    ready: (v) => (ready = v),
  };
}
async function wire(key) {
  const socket = net.connect(endpoint(key));
  socket.setTimeout(8000, () => socket.destroy());
  await once(socket, 'connect');
  cleanup.push(() => socket.destroy());
  const lines = createInterface({ input: socket })[Symbol.asyncIterator]();
  let i = 0;
  async function send(method, params = {}) {
    socket.write(JSON.stringify({ jsonrpc: '2.0', id: ++i, method, params }) + '\n');
    const r = JSON.parse((await lines.next()).value);
    assert.equal(r.id, i);
    assert.ok(!JSON.stringify(r).includes(canary));
    return r;
  }
  await send('initialize');
  const call = async (query = 'ledger') =>
    (await send('tools/call', { name: 'build_task_context', arguments: { query } })).result;
  const read = async () => {
    const r = await call();
    assert.ok(!r.isError);
    return r.content[0].text;
  };
  const denied = async () => assert.equal((await call()).isError, true);
  return { socket, read, denied, call };
}
async function main() {
  const a = await fixture('north', 'claude'),
    b = await fixture('south', 'antigravity');
  const key = await a.open(),
    second = await b.open();
  assert.notEqual(key, second);
  let x = await wire(key);
  const y = await wire(second);
  const [one, two] = await Promise.all([x.read(), y.read()]);
  assert.ok(one.includes(a.body) && !one.includes(b.body) && two.includes(b.body) && !two.includes(a.body));
  passed('concurrent overlapping repos and scoped capabilities');
  await x.call(canary);
  a.ready(false);
  await x.denied();
  a.ready(true);
  a.active(false);
  await x.denied();
  a.active(true);
  passed('index pending and inactive workspace withhold results');
  const closed = once(x.socket, 'close');
  a.stop();
  await closed;
  await assert.rejects(wire(key));
  const fresh = await a.open();
  assert.notEqual(key, fresh);
  x = await wire(fresh);
  assert.ok((await x.read()).includes(a.body));
  passed('disconnect closes socket, old capability refused and fresh capability retrieves');
  a.git('switch', '-q', '-c', 'other');
  await x.denied();
  a.git('switch', '-q', 'main');
  assert.ok((await x.read()).includes(a.body));
  passed('branch drift denied, original branch recovers');
  a.write('ledger.ts', 'export const ledger=22');
  assert.ok(!(await x.read()).includes(a.body));
  const state = await a.client.call('scan');
  assert.equal(state.notes[0].status, 'stale');
  assert.ok(!(await x.read()).includes(a.body));
  passed('stale decision absent before and after reconcile');
  a.grant(false);
  await x.denied();
  assert.ok((await y.read()).includes(b.body));
  b.grant(false);
  await y.denied();
  passed('both grants revoked on established pipes with unaffected neighbor');
  for (const f of fs.readdirSync(storage))
    assert.ok(!fs.readFileSync(path.join(storage, f)).includes(canary));
  passed('synthetic sensitive data absent in storage, logs and wire responses');
  dump('pipes', { at: Date.now(), checks });
}
main()
  .finally(async () => {
    for (const fn of cleanup.reverse()) await fn();
  })
  .catch((e) => {
    console.error(
      e.name,
      e.stack.split('\n').find((l) => l.includes('m5-pipes')),
    );
    process.exitCode = 1;
  });
