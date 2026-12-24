'use strict';
const { _electron } = require('../.crystal-local/m1-code-oss/node_modules/playwright');
const { resolve, join, dirname } = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const rc = process.argv.includes('--installed');
const base = resolve(rc ? '.crystal-local/rc1' : '.crystal-local/m5-lab');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const exe = resolve(
  rc ? '.crystal-local/rc1/installed/Crystal.exe' : '.crystal-local/VSCode-win32-x64/Crystal.exe',
);
const upstream = resolve('upstream/code-oss');
const baseline = join(upstream, '.build/electron/Code - OSS.exe');
const dump = (name, data) =>
  fs.writeFileSync(
    (rc ? 'evidence/rc1/' : 'evidence/m5/') + name + '.json',
    JSON.stringify(data, null, 2) + '\n',
  );
async function start(home, folder, oss = false, data = join(home, 'data')) {
  for (const p of [home, data, join(home, 'empty')]) {
    fs.mkdirSync(p, { recursive: true });
    assert.equal(fs.realpathSync(p).toLowerCase(), p.toLowerCase());
  }
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  if (oss) Object.assign(env, { VSCODE_DEV: '1', NODE_ENV: 'development', VSCODE_CLI: '1' });
  const started = Date.now();
  const app = await _electron.launch({
    executablePath: oss ? baseline : exe,
    cwd: oss ? upstream : dirname(exe),
    env,
    timeout: 60000,
    args: [
      ...(oss ? [upstream, '--disable-extension=vscode.vscode-api-tests'] : []),
      '--user-data-dir',
      data,
      '--extensions-dir',
      join(home, 'empty'),
      ...(folder ? [folder] : []),
    ],
  });
  try {
    const page = await app.firstWindow({ timeout: 45000 });
    await page.locator('.monaco-workbench').waitFor({ timeout: 45000 });
    page.setDefaultTimeout(6000);
    const startupMs = Date.now() - started;
    const target = await app.evaluate(({ app }) => ({
      path: app.getPath('userData'),
      exe: app.getPath('exe'),
      pid: process.pid,
    }));
    assert.equal(target.path.toLowerCase(), data.toLowerCase());
    assert.equal(target.exe.toLowerCase(), (oss ? baseline : exe).toLowerCase());
    return { app, page, startupMs, pid: target.pid };
  } catch (e) {
    await app.close();
    throw e;
  }
}
async function sample(app) {
  const data = await app.evaluate(({ app }) =>
    app.getAppMetrics().map((m) => [m.pid, m.memory.workingSetSize, m.cpu.percentCPUUsage]),
  );
  return {
    at: Date.now(),
    processes: data.length,
    wsMiB: Math.round(data.reduce((s, r) => s + r[1], 0) / 1024),
    cpuPercent: +data.reduce((s, r) => s + r[2], 0).toFixed(3),
  };
}
async function perf() {
  const results = [];
  for (let i = 0; i < 3; i++)
    for (const oss of rc ? [false] : i === 1 ? [false, true] : [true, false]) {
      const home = fs.mkdtempSync(join(base, 'perf-'));
      const { app, page, pid, startupMs } = await start(home, null, oss);
      try {
        const samples = [];
        for (let n = 0; n < 13; n++) {
          samples.push(await sample(app));
          await wait(1000);
        }
        const r = {
          product: oss ? 'upstream-dev' : 'Crystal',
          pid,
          startupMs,
          peakSampleMiB: Math.max(...samples.map((s) => s.wsMiB)),
          idle: samples.slice(-3),
        };
        console.log(r);
        results.push(r);
        dump('desktop', results);
      } finally {
        await app.close();
      }
    }
}
module.exports = { sample, start, base, wait, dump };
if (require.main === module)
  perf().catch((e) => {
    console.error(e.message.slice(0, 200));
    process.exitCode = 1;
  });
