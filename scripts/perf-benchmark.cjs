'use strict';

const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');

const stage = process.argv[2];
if (!/^c-\d+$/.test(stage || '')) {
  throw Error('Usage: node scripts/perf-benchmark.cjs c-<N>');
}

if (!process.env.PLAYWRIGHT_BROWSERS_PATH) {
  const localCache = path.resolve('.crystal-local/c13/browsers');
  if (fs.existsSync(localCache)) process.env.PLAYWRIGHT_BROWSERS_PATH = localCache;
}
process.env.PLAYWRIGHT_SKIP_BROWSER_GC = '1';

const { _electron, chromium } = require('../.crystal-local/m1-code-oss/node_modules/playwright');

const lab = path.resolve('.crystal-local/m7');
const exe = path.join(lab, 'package-' + stage, 'Crystal.exe');
const ext = path.join(lab, 'package-' + stage, 'resources/app/extensions/crystal-foundation');
if (!fs.existsSync(exe)) throw Error('Missing package executable: ' + exe);

const perfRoot = path.resolve('.crystal-local/perf');
fs.mkdirSync(perfRoot, { recursive: true });

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.ELECTRON_RUN_AS_NODE;
  for (const k of Object.keys(env)) {
    if (/^(ANTHROPIC|CLAUDE|ANTIGRAVITY|GOOGLE|GEMINI|AGY|VILAO|JCODE)_/i.test(k)) delete env[k];
    if (/^GIT_CONFIG_(COUNT|(KEY|VALUE)_\d+)$/i.test(k)) delete env[k];
  }
  return env;
}

function makeProfile(base, folder) {
  const dir = fs.mkdtempSync(path.join(base, 'prof-'));
  for (const sub of ['data/User', 'extensions', 'agent-config']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'data/User/settings.json'),
    JSON.stringify({
      'telemetry.telemetryLevel': 'off',
      'extensions.autoUpdate': false,
      'extensions.autoCheckUpdates': false,
      'workbench.tips.enabled': false,
      'window.restoreWindows': 'none',
      'workbench.startupEditor': 'none',
      'security.workspace.trust.startupPrompt': 'never',
      'window.confirmBeforeClose': 'never',
    }),
  );
  if (folder) {
    fs.writeFileSync(
      path.join(dir, 'data/User/workspaceTrust.json'),
      JSON.stringify({}),
    );
  }
  return dir;
}

function privateMemoryMiB(pids) {
  if (!pids.length) return 0;
  try {
    const out = cp.execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `Get-Process -Id ${pids.join(',')} -ErrorAction SilentlyContinue | Measure-Object -Property PrivateMemorySize64 -Sum | Select-Object -ExpandProperty Sum`,
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 10000 },
    ).trim();
    return out ? round(Number(out) / 1048576, 1) : 0;
  } catch {
    return 0;
  }
}

function countRuntimeProcesses() {
  try {
    const out = cp.execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "Get-Process | Where-Object { $_.Name -match '^(jcode|bridge)$' } | Select-Object -ExpandProperty Id",
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 8000 },
    ).trim();
    return out ? out.split(/\r?\n/).filter(Boolean).length : 0;
  } catch {
    return -1;
  }
}

async function runDesktopLaunch(dir, extraArgs = []) {
  const start = performance.now();
  const app = await _electron.launch({
    executablePath: exe,
    cwd: path.dirname(exe),
    env: cleanEnv({ CLAUDE_CONFIG_DIR: path.join(dir, 'agent-config') }),
    timeout: 45000,
    args: ['--user-data-dir', path.join(dir, 'data'), '--extensions-dir', path.join(dir, 'extensions'), ...extraArgs],
  });
  try {
    const page = await app.firstWindow();
    await page.locator('.monaco-workbench').waitFor({ timeout: 25000 });
    const workbenchMs = Math.round(performance.now() - start);
    const samples = [];
    for (let i = 0; i < 8; i++) {
      const m = await app.evaluate(({ app }) => {
        const list = app.getAppMetrics();
        return {
          count: list.length,
          pids: list.map((x) => x.pid),
          cpu: list.reduce((s, x) => s + (x.cpu?.percentCPUUsage || 0), 0),
          workingSetMiB: list.reduce((s, x) => s + (x.memory?.workingSetSize || 0) / 1024, 0),
        };
      });
      samples.push(m);
      if (i < 7) await delay(1000);
    }
    const last = samples.slice(-3);
    const lastSample = last.at(-1);
    return {
      workbenchMs,
      processCount: lastSample.count,
      workingSetMiB: round(last.reduce((s, x) => s + x.workingSetMiB, 0) / last.length, 1),
      privateMiB: privateMemoryMiB(lastSample.pids),
      idleCpuPercent: round(last.reduce((s, x) => s + x.cpu, 0) / last.length, 2),
    };
  } finally {
    await app.close();
  }
}

async function benchDesktop() {
  const coldRuns = [];
  for (let i = 0; i < 3; i++) {
    const dir = makeProfile(perfRoot);
    try {
      coldRuns.push(await runDesktopLaunch(dir));
    } finally {
      await delay(300);
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
  const warmDir = makeProfile(perfRoot);
  const warmFolder = path.join(warmDir, 'WarmProject');
  fs.mkdirSync(warmFolder);
  fs.writeFileSync(path.join(warmFolder, 'index.js'), 'export const answer = 42;\n');
  cp.execFileSync('git', ['init', '-q', '--template=', warmFolder], { windowsHide: true });
  const warmRuns = [];
  try {
    // Prime profile once (excluded from warm timings)
    await runDesktopLaunch(warmDir, [warmFolder]);
    for (let i = 0; i < 3; i++) {
      warmRuns.push(await runDesktopLaunch(warmDir, [warmFolder]));
    }
  } finally {
    await delay(300);
    fs.rmSync(warmDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return {
    cold: {
      runs: coldRuns,
      medianWorkbenchMs: median(coldRuns.map((r) => r.workbenchMs)),
      medianWorkingSetMiB: median(coldRuns.map((r) => r.workingSetMiB)),
      medianPrivateMiB: median(coldRuns.map((r) => r.privateMiB)),
      medianIdleCpuPercent: median(coldRuns.map((r) => r.idleCpuPercent)),
    },
    warm: {
      runs: warmRuns,
      medianWorkbenchMs: median(warmRuns.map((r) => r.workbenchMs)),
      medianWorkingSetMiB: median(warmRuns.map((r) => r.workingSetMiB)),
      medianPrivateMiB: median(warmRuns.map((r) => r.privateMiB)),
      medianIdleCpuPercent: median(warmRuns.map((r) => r.idleCpuPercent)),
    },
  };
}

async function benchChatHtml() {
  const html = fs.readFileSync(path.join(ext, 'jcode/chat.html'), 'utf8').replaceAll('%nonce%', 'dGVzdG5vbmNl');
  const browser = await chromium.launch({ headless: true });
  const streamRuns = [];
  const historyRuns = [];
  try {
    const chunkUnit = [
      '## Analysis ',
      'Checking `module.js` and **configuration** ',
      'values before edit.\n',
      '```js\n',
      'export function calc(x) {\n',
      '  const value = x * 42;\n',
      '  return value > 0 ? value : 0;\n',
      '}\n```\n',
      '- Verified branch scope and output\n',
    ];
    for (let run = 0; run < 3; run++) {
      const page = await browser.newPage();
      await page.evaluate(() => {
        window.acquireVsCodeApi = () => ({ postMessage: () => {} });
      });
      await page.setContent(html);
      const metrics = await page.evaluate(async (units) => {
        const lags = [];
        let mutations = 0;
        let last = performance.now();
        const timer = setInterval(() => {
          const now = performance.now();
          lags.push(Math.max(0, now - last - 16));
          last = now;
        }, 16);
        const obs = new MutationObserver((records) => { mutations += records.length; });
        obs.observe(document.querySelector('#thread'), { childList: true, subtree: true, characterData: true });
        const start = performance.now();
        const totalChunks = 1200;
        for (let i = 0; i < totalChunks; i++) {
          window.postMessage({ type: 'text_delta', messageId: 'm1', text: units[i % units.length] }, '*');
          if (i % 8 === 0) await new Promise((r) => setTimeout(r, 0));
        }
        window.postMessage({ type: 'status', text: 'Complete' }, '*');
        await new Promise((r) => setTimeout(r, 40));
        const streamTotalMs = performance.now() - start;
        clearInterval(timer);
        obs.disconnect();
        lags.sort((a, b) => a - b);
        const p50 = lags.length ? lags[Math.floor(lags.length * 0.5)] : 0;
        const p95 = lags.length ? lags[Math.floor(lags.length * 0.95)] : 0;
        const max = lags.length ? lags.at(-1) : 0;
        return {
          streamTotalMs: Math.round(streamTotalMs),
          lagP50Ms: Math.round(p50 * 10) / 10,
          lagP95Ms: Math.round(p95 * 10) / 10,
          lagMaxMs: Math.round(max * 10) / 10,
          mutations,
          chars: document.querySelector('.assistant')?.textContent.length || 0,
        };
      }, chunkUnit);
      streamRuns.push(metrics);
      await page.close();
    }

    const historyRows = [];
    for (let i = 0; i < 160; i++) {
      historyRows.push({
        role: i % 2 === 0 ? 'user' : 'assistant',
        content: i % 2 === 0
          ? `Inspect module_${i}.js and explain the state transitions.`
          : `### Module ${i}\nReviewed **state** handling in \`src/module_${i}.js\`.\n\`\`\`js\nexport function run_${i}(n) {\n  const total = n + ${i};\n  return total;\n}\n\`\`\`\n- Checked bounds and cleanup path.\n`.repeat(3),
      });
    }
    for (let run = 0; run < 3; run++) {
      const page = await browser.newPage();
      await page.evaluate(() => {
        window.acquireVsCodeApi = () => ({ postMessage: () => {} });
      });
      await page.setContent(html);
      const res = await page.evaluate((rows) => {
        const start = performance.now();
        window.postMessage({ type: 'history', rows }, '*');
        return new Promise((resolve) => {
          setTimeout(() => {
            const elapsed = performance.now() - start;
            const thread = document.querySelector('#thread');
            resolve({
              historyRenderMs: Math.round(elapsed),
              renderedMessages: document.querySelectorAll('article').length,
              scrollHeight: thread.scrollHeight,
            });
          }, 0);
        });
      }, historyRows);
      historyRuns.push(res);
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return {
    streaming: {
      runs: streamRuns,
      medianStreamTotalMs: median(streamRuns.map((r) => r.streamTotalMs)),
      medianLagP95Ms: median(streamRuns.map((r) => r.lagP95Ms)),
      medianLagMaxMs: median(streamRuns.map((r) => r.lagMaxMs)),
      medianMutations: median(streamRuns.map((r) => r.mutations)),
    },
    largeHistory: {
      runs: historyRuns,
      medianRenderMs: median(historyRuns.map((r) => r.historyRenderMs)),
    },
  };
}

function benchBrain() {
  const { Brain } = require(path.join(ext, 'brain/store.cjs'));
  const { query } = require(path.join(ext, 'brain/query.cjs'));
  const tmp = fs.mkdtempSync(path.join(perfRoot, 'brain-'));
  const root = path.join(tmp, 'repo');
  const storage = path.join(tmp, 'store');
  fs.mkdirSync(root);
  fs.mkdirSync(storage);
  try {
    for (let i = 0; i < 400; i++) {
      const sub = path.join(root, 'pkg_' + (i % 10));
      fs.mkdirSync(sub, { recursive: true });
      fs.writeFileSync(
        path.join(sub, `mod_${i}.js`),
        `const dep = require('./mod_${i > 0 ? i - 1 : 0}.js');\nexport function computeItem${i}(value) { return value + ${i}; }\n`,
      );
    }
    cp.execFileSync('git', ['init', '-q', '--template=', '-b', 'main', root], { windowsHide: true });
    const brain = new Brain({ root, storage, trusted: true });
    try {
      const t0 = performance.now();
      const cold = brain.scan();
      const coldScanMs = round(performance.now() - t0, 1);

      fs.writeFileSync(
        path.join(root, 'pkg_0/mod_0.js'),
        'export function computeItem0(value) { return value + 999; }\n',
      );
      const t1 = performance.now();
      const warm = brain.scan({ paths: ['pkg_0/mod_0.js'] });
      const warmScanMs = round(performance.now() - t1, 1);

      const t2 = performance.now();
      const ctx = query(brain, 'build_task_context', { query: 'computeItem42', budget: 6000 });
      const queryMs = round(performance.now() - t2, 2);
      return {
        files: 400,
        coldScanMs,
        warmScanMs,
        warmParsed: warm.parsed,
        queryMs,
        queryHits: ctx.items.length,
        coldElapsedInternalMs: cold.elapsedMs,
      };
    } finally {
      brain.close();
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

async function benchConcurrentJcode() {
  const runtime = require(path.join(ext, 'jcode/runtime.cjs'));
  const beforeCount = countRuntimeProcesses();
  const base = fs.mkdtempSync(path.join(perfRoot, 'jcode-'));
  const h1 = runtime.stateDirectory(base, crypto.randomUUID());
  const h2 = runtime.stateDirectory(base, crypto.randomUUID());
  fs.mkdirSync(h1, { recursive: true });
  fs.mkdirSync(h2, { recursive: true });
  const opts = (home) => ({
    home,
    profile: { base: 'https://api.vilao.ai/v1' },
    model: 'deepseek-v4.1-flash',
    key: 'offline-benchmark-dummy-key',
    tools: [],
    valid: () => true,
  });
  let s1, s2;
  try {
    const t0 = performance.now();
    s1 = await runtime.open(opts(h1));
    const firstOpenMs = Math.round(performance.now() - t0);
    const t1 = performance.now();
    s2 = await runtime.open(opts(h2));
    const secondOpenMs = Math.round(performance.now() - t1);
    const openTwoTotalMs = Math.round(performance.now() - t0);

    const tClose = performance.now();
    await Promise.all([s1.close(), s2.close()]);
    s1 = s2 = undefined;
    const cleanupMs = Math.round(performance.now() - tClose);
    await delay(300);
    const afterCount = countRuntimeProcesses();
    return {
      firstOpenMs,
      secondOpenMs,
      openTwoTotalMs,
      cleanupMs,
      runtimeProcessesBefore: beforeCount,
      runtimeProcessesAfter: afterCount,
    };
  } finally {
    await s1?.close().catch(() => {});
    await s2?.close().catch(() => {});
    fs.rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    fs.rmSync(h1, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    fs.rmSync(h2, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

async function main() {
  const desktop = await benchDesktop();
  const chat = await benchChatHtml();
  const brain = benchBrain();
  const jcode = await benchConcurrentJcode();
  const report = {
    stage,
    timestamp: new Date().toISOString(),
    node: process.version,
    desktop,
    chat,
    brain,
    jcode,
  };
  const outFile = path.join(perfRoot, stage + '.json');
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
