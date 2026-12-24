'use strict';
const { generate } = require('./m5-index.cjs');
const { dir } = require('./m3-fixture.cjs');
const { Client } = require(dir + '/client.cjs');
const { base, dump } = require('./m5-desktop.cjs');
const fs = require('node:fs'),
  path = require('node:path');
const assert = require('node:assert/strict');
async function main() {
  const home = fs.mkdtempSync(path.join(base, 'soak-')),
    root = path.join(home, 'root'),
    storage = path.join(home, 'store');
  fs.mkdirSync(root);
  fs.mkdirSync(storage);
  const files = 12000,
    bytes = generate(root, files),
    cycles = [];
  const client = new Client({ root, storage, trusted: true });
  const start = performance.now();
  let peakMiB = 0,
    lagMax = 0,
    last = start;
  const timer = setInterval(() => {
    const now = performance.now();
    lagMax = Math.max(lagMax, now - last - 100);
    last = now;
    peakMiB = Math.max(peakMiB, Math.round(process.memoryUsage.rss() / 1048576));
  }, 100);
  try {
    do {
      const cpu = process.cpuUsage();
      const scan = client.call('scan', { force: true });
      const t = performance.now();
      const probe = client.call('deliver', { query: 'ledgerItem0' });
      const { meta } = await scan;
      assert.equal(meta.parsed, files);
      const result = await probe;
      assert.ok(result.result.items.some((r) => r.path === 'group0/entry0.ts'));
      const used = process.cpuUsage(cpu);
      cycles.push({
        scanMs: meta.elapsedMs,
        queuedReadMs: Math.round(performance.now() - t),
        cpuMs: Math.round((used.user + used.system) / 1000),
        rssMiB: Math.round(process.memoryUsage.rss() / 1048576),
      });
      const report = {
        files,
        bytes,
        elapsedMs: Math.round(performance.now() - start),
        peakMiB,
        maxTimerLagMs: Math.round(lagMax),
        cycles,
      };
      console.log(cycles.length, report.elapsedMs);
      dump('soak', report);
    } while (performance.now() - start < 90000);
  } finally {
    clearInterval(timer);
    await client.dispose();
  }
}
main().catch((e) => {
  console.error(
    e.name,
    e.stack.split('\n').find((l) => l.includes('m5-soak')),
  );
  process.exitCode = 1;
});
