'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { dir } = require('./m3-fixture.cjs');
const { base, dump } = require('./m5-desktop.cjs');
const { Client } = require(dir + '/client.cjs');
const assert = require('node:assert/strict');
function generate(root, n) {
  if (!fs.existsSync(path.join(root, '.git')))
    require('node:child_process').execFileSync('git', ['-C', root, 'init', '-q', '--template=', '-b', 'main']);
  let bytes = 0;
  for (let i = 0; i < n; i++) {
    const folder = path.join(root, 'group' + Math.floor(i / 100));
    if (i % 100 === 0) fs.mkdirSync(folder);
    const text =
      'export function ledgerItem' +
      i +
      '(){return ' +
      i +
      ';}\n' +
      '// calendar details for processing a ledger entry in this project\n'.repeat(12);
    fs.writeFileSync(path.join(folder, 'entry' + i + '.ts'), text, { flag: 'wx' });
    bytes += text.length;
  }
  return bytes;
}
async function bench() {
  const home = fs.mkdtempSync(path.join(base, 'index-'));
  const root = path.join(home, 'root'),
    n = 6000;
  fs.mkdirSync(root);
  const bytes = generate(root, n),
    runs = [];
  const report = { n, bytes, runs };
  for (let k = 0; k < 3; k++) {
    const storage = path.join(home, 'storage' + k);
    fs.mkdirSync(storage);
    const client = new Client({ storage, root, trusted: true });
    let peak = 0;
    const rss = () => Math.round(process.memoryUsage.rss() / 1048576);
    const before = rss();
    const timer = setInterval(() => (peak = Math.max(peak, rss())), 100);
    try {
      const cpu = process.cpuUsage(),
        start = performance.now();
      const { meta } = await client.call('scan');
      const wall = performance.now() - start,
        used = process.cpuUsage(cpu);
      assert.equal(meta.parsed, n);
      clearInterval(timer);
      const paths = ['group0/entry0.ts'];
      const body = 'Reviewed ledgerItem0 audit policy';
      const p = await client.call('write', { action: 'create', kind: 'decision', body, paths });
      await client.call('write', { action: 'verify', id: p.notes[0].id });
      const times = [];
      for (let j = 0; j < 31; j++) {
        const t = performance.now();
        const data = await client.call('deliver', { query: 'ledgerItem0 audit policy' });
        if (j) times.push(+(performance.now() - t).toFixed(2));
        assert.ok(data.result.items.some((r) => r.verified === body));
      }
      fs.appendFileSync(path.join(root, 'group1/entry100.ts'), '// edit\n');
      const update = (await client.call('scan', { paths: ['group1/entry100.ts'] })).meta;
      assert.equal(update.parsed, 1);
      times.sort((a, b) => a - b);
      const record = {
        at: Date.now(),
        wallMs: Math.round(wall),
        scanMs: meta.elapsedMs,
        cpuMs: Math.round((used.user + used.system) / 1000),
        beforeMiB: before,
        peakMiB: peak,
        warmMedianMs: times[14],
        warmP95Ms: times[28],
        oneFileMs: update.elapsedMs,
        parsed: update.parsed,
      };
      console.log(record);
      runs.push(record);
      dump('index', report);
    } finally {
      clearInterval(timer);
      await client.dispose();
    }
  }
}
module.exports = { generate };
if (require.main === module)
  bench().catch((e) => {
    console.error(e.message.slice(0, 120), e.stack.split('\n')[1]);
    process.exitCode = 1;
  });
