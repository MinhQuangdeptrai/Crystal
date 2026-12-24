'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { profile, launch, webview } = require('./m7-desktop.cjs');

async function main() {
  const result = { stage: 'installed', limits: { startupMs: 10000, peakMiB: 3072, idleCpuPercent: 10 }, runs: [] };
  for (let i = 0; i < 3; i++) {
    const dir = profile();
    const start = performance.now();
    const { app, page } = await launch('installed', dir);
    const startupMs = Math.round(performance.now() - start);
    try {
      await webview(page).getByRole('heading', { name: 'An IDE that understands your project.' }).waitFor({ timeout: 15000 });
      const homeMs = Math.round(performance.now() - start);
      const samples = [];
      for (let mark = 0; mark < 13; mark++) {
        samples.push(await app.evaluate(({ app }) => app.getAppMetrics().reduce(
          (totals, metric) => ({
            cpu: totals.cpu + metric.cpu.percentCPUUsage,
            miB: totals.miB + metric.memory.workingSetSize / 1024,
          }), { cpu: 0, miB: 0 },
        )));
        if (mark !== 12) await page.waitForTimeout(1000);
      }
      const idle = samples.slice(-3);
      result.runs.push({
        startupMs, homeMs,
        peakMiB: Math.round(Math.max(...samples.map((item) => item.miB))),
        idleMiB: idle.map((item) => Math.round(item.miB)),
        idleCpuPercent: +(idle.reduce((total, item) => total + item.cpu, 0) / idle.length).toFixed(3),
      });
    } finally {
      await app.close();
    }
  }
  fs.writeFileSync('evidence/m7/performance.json', JSON.stringify(result, null, 2) + '\n');
  assert.ok(result.runs.every((run) => run.startupMs <= result.limits.startupMs &&
    run.peakMiB <= result.limits.peakMiB && run.idleCpuPercent < result.limits.idleCpuPercent));
  console.log(result);
}
main().catch((error) => {
  console.error(error.message.slice(0, 300));
  process.exitCode = 1;
});
