'use strict';
const { base, candidate } = require('./rc1-build.cjs');
const { generate } = require('./m5-index.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { once } = require('node:events'),
  net = require('node:net');
const dir = path.join(candidate, 'resources/app/extensions/crystal-foundation/brain');
const { Client, indexing } = require(dir + '/client.cjs');
const { configure } = require(dir + '/configure.cjs');
const { descriptor, connect } = require(dir + '/integration.cjs');
const { endpoint } = require(dir + '/mcp.cjs');
const home = fs.mkdtempSync(path.join(base, 'load-')),
  root = path.join(home, 'repo'),
  storage = path.join(home, 'data');
fs.mkdirSync(root);
fs.mkdirSync(storage);
const count = 12000,
  bytes = generate(root, count);
const opts = { root, storage, agent: 'claude', trusted: true };
const client = new Client(opts);
const grant = (enable) => configure({ ...opts, enable, node: process.execPath, mcpOnly: true });
const source = 'group0/entry0.ts',
  query = 'ledgerItem0 policy',
  body = 'Reviewed ledgerItem0 policy';
const call = () => client.call('deliver', { query });
const notes = () => client.call('query', { name: 'get_technical_decisions' });
const report = { at: Date.now(), count, bytes, rounds: [] };
let server,
  socket,
  peak = 0;
const sample = setInterval(
  () => (peak = Math.max(peak, Math.round(process.memoryUsage.rss() / 1048576))),
  100,
);
async function main() {
  grant(true);
  server = await connect({ ...opts, client, active: () => true, observe: () => {} });
  const key = JSON.parse(fs.readFileSync(descriptor(storage, root, 'claude') + '.live')).mcp;
  socket = net.connect(endpoint(key));
  await once(socket, 'connect');
  const lines = require('node:readline').createInterface({ input: socket })[Symbol.asyncIterator]();
  let id = 0;
  async function wire(method = 'tools/call') {
    socket.write(
      JSON.stringify({
        id: ++id,
        jsonrpc: '2.0',
        method,
        params: { name: 'build_task_context', arguments: { query } },
      }) + '\n',
    );
    const r = JSON.parse((await lines.next()).value);
    assert.equal(r.id, id);
    return r.result;
  }
  await wire('initialize');
  for (let k = 0; k < 3; k++) {
    const scan = client.call('scan', { force: true });
    const times = [];
    for (let i = 0; i < 8; i++) {
      const start = performance.now();
      await Promise.all([
        assert.rejects(call(), { message: indexing }),
        assert.rejects(notes(), { message: indexing }),
        wire().then((r) => {
          assert.equal(r.isError, true);
          assert.equal(r.content[0].text, indexing);
        }),
      ]);
      times.push(+(performance.now() - start).toFixed(2));
      await new Promise((r) => setTimeout(r, 65));
    }
    const { meta } = await scan;
    assert.equal(meta.parsed, count);
    if (!k) {
      const p = await client.call('write', { action: 'create', body, kind: 'decision', paths: [source] });
      await client.call('write', { action: 'verify', id: p.notes[0].id });
    }
    assert.ok((await wire()).content[0].text.includes(body));
    const warm = [];
    for (let i = 0; i < 30; i++) {
      const t = performance.now();
      assert.ok((await call()).result.items.some((x) => x.verified === body));
      warm.push(+(performance.now() - t).toFixed(2));
    }
    warm.sort((a, b) => a - b);
    fs.appendFileSync(path.join(root, 'group1/entry100.ts'), '// append\n');
    const update = await client.call('scan', { paths: ['group1/entry100.ts'] });
    assert.equal(update.meta.parsed, 1);
    const row = {
      scanMs: meta.elapsedMs,
      maxBusyMs: Math.max(...times),
      groups: times.length,
      warmP95: warm[28],
      updateMs: update.meta.elapsedMs,
    };
    report.rounds.push(row);
    console.log(row);
  }
  const inFlight = notes();
  const invalidate = client.call('scan');
  await assert.rejects(inFlight, { message: indexing });
  await invalidate;
  assert.equal((await notes()).items.length, 1);
  fs.appendFileSync(path.join(root, source), '// new evidence\n');
  for (let i = 0; i < 2; i++) {
    assert.equal((await notes()).items.length, 0);
    assert.ok(!(await wire()).content[0].text.includes(body));
    assert.ok(!JSON.stringify(await call()).includes(body));
    if (!i) assert.equal((await client.call('scan')).notes[0].status, 'stale');
  }
  report.staleWithheld = true;
  report.inFlightDenied = true;
  report.peakMiB = peak;
  report.budgets =
    peak <= 512 &&
    report.rounds.every(
      (r) => r.scanMs <= 120000 && r.maxBusyMs <= 500 && r.warmP95 <= 250 && r.updateMs <= 2000,
    );
  fs.writeFileSync('evidence/rc1/load.json', JSON.stringify(report, null, 2) + '\n');
  assert.ok(report.budgets);
}
main()
  .finally(async () => {
    clearInterval(sample);
    socket?.destroy();
    server?.dispose();
    grant(false);
    await client.dispose();
  })
  .catch((e) => {
    console.error(
      e.name,
      e.stack.split('\n').find((s) => s.includes('rc1-load')),
    );
    process.exitCode = 1;
  });
