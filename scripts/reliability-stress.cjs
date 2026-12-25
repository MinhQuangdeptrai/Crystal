'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const stage = process.argv[2] || 'c-39';
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('.crystal-local/m7/package-' + stage + '/resources/app/extensions/crystal-foundation');
const runtime = require(path.join(ext, 'jcode/runtime.cjs'));
const outDir = path.resolve('.crystal-local/reliability');
fs.mkdirSync(outDir, { recursive: true });

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
function countRuntime() {
  try {
    const out = cp.execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', "Get-Process | Where-Object { $_.Name -match '^(jcode|bridge)$' } | Select-Object -ExpandProperty Id"],
      { encoding: 'utf8', windowsHide: true, timeout: 8000 },
    ).trim();
    return out ? out.split(/\r?\n/).filter(Boolean).length : 0;
  } catch {
    return -1;
  }
}

async function rapidCycles() {
  const before = countRuntime();
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'crystal-stress-'));
  const homes = [];
  const timings = [];
  try {
    for (let i = 0; i < 8; i++) {
      const home = runtime.stateDirectory(base, crypto.randomUUID());
      homes.push(home);
      fs.mkdirSync(home, { recursive: true });
      const t0 = performance.now();
      const s = await runtime.open({
        home,
        profile: { base: 'https://api.vilao.ai/v1' },
        model: 'deepseek-v4.1-flash',
        key: 'offline-stress-dummy-key',
        tools: [],
        valid: () => true,
      });
      const openMs = Math.round(performance.now() - t0);
      await s.cancel();
      await s.close();
      // Confirm SQLite owner lock was released immediately.
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(path.join(home, 'owner.sqlite'));
      try {
        db.exec('PRAGMA busy_timeout=0; BEGIN EXCLUSIVE; ROLLBACK;');
      } finally {
        db.close();
      }
      timings.push({ cycle: i + 1, openMs, totalMs: Math.round(performance.now() - t0) });
    }
    await delay(300);
    const after = countRuntime();
    assert.equal(after, before, `Process leak detected: before=${before}, after=${after}`);
    return { cycles: 8, beforeProcesses: before, afterProcesses: after, timings };
  } finally {
    fs.rmSync(base, { recursive: true, force: true, maxRetries: 6, retryDelay: 150 });
    for (const h of homes) fs.rmSync(h, { recursive: true, force: true, maxRetries: 6, retryDelay: 150 });
  }
}

async function main() {
  const t0 = performance.now();
  const cycles = await rapidCycles();
  const report = {
    stage,
    timestamp: new Date().toISOString(),
    durationMs: Math.round(performance.now() - t0),
    rapidCycles: cycles,
  };
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
