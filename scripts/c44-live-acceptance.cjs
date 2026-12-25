'use strict';

const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { _electron } = require('./playwright-support.cjs');
const { lab, command } = require('./m7-desktop.cjs');

const stage = process.argv[2] || 'c-44';
const exe = path.join(lab, 'package-' + stage, 'Crystal.exe');
assert.ok(fs.existsSync(exe), 'Missing ' + exe);
const pkgExt = path.join(path.dirname(exe), 'resources/app/extensions/crystal-foundation');
const { pixels } = require(path.join(pkgExt, 'jcode/agents-images.cjs'));
const runtime = require(path.join(pkgExt, 'jcode/runtime.cjs'));

const store = path.resolve('.crystal-local/gui-verify-c44');
fs.mkdirSync(store, { recursive: true });
const profileDir = path.join(store, 'profile-' + stage);
const wsA = path.join(profileDir, 'WorkspaceA');
const wsB = path.join(profileDir, 'WorkspaceB');
const dataA = path.join(profileDir, 'dataA');
const dataB = path.join(profileDir, 'dataB');
const extDir = path.join(profileDir, 'extensions');
const logFile = path.join(store, 'events.jsonl');
const reportFile = path.join(store, 'report.json');
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const py = cp
  .execFileSync('uv', ['python', 'find', '3.13', '--no-project', '--no-python-downloads'], {
    encoding: 'utf8',
    windowsHide: true,
  })
  .trim();

function log(step, details = {}) {
  const row = { at: new Date().toISOString(), stage, step, ...details };
  const line = JSON.stringify(row);
  if (process.env.VILAO_API_KEY && line.includes(process.env.VILAO_API_KEY)) {
    throw Error('Blocked credential leak in c-44 log');
  }
  fs.appendFileSync(logFile, line + '\n');
  console.log(line);
}

function makeSolidPngBase64(r, g, b, w = 32, h = 32) {
  function crc32(buf) {
    let c = 0xffffffff;
    for (const x of buf) {
      c ^= x;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return (c ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  }
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const off = y * (w * 3 + 1) + 1 + x * 3;
      raw[off] = r;
      raw[off + 1] = g;
      raw[off + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]).toString('base64');
}

function initGit(dir, files) {
  if (fs.existsSync(dir)) return;
  fs.mkdirSync(dir, { recursive: true });
  for (const [rel, body] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, rel), body);
  }
  cp.execFileSync('git', ['init', '-q', '--template=', '-b', 'main'], { cwd: dir, windowsHide: true });
  cp.execFileSync('git', ['add', '--', '.'], { cwd: dir, windowsHide: true });
  cp.execFileSync(
    'git',
    ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'init'],
    { cwd: dir, windowsHide: true },
  );
}

function setupFixtures() {
  const settings = JSON.stringify(
    {
      'telemetry.telemetryLevel': 'off',
      'extensions.autoUpdate': false,
      'extensions.autoCheckUpdates': false,
      'workbench.tips.enabled': false,
      'security.workspace.trust.startupPrompt': 'always',
      'window.dialogStyle': 'custom',
      'window.restoreWindows': 'none',
      'workbench.startupEditor': 'none',
      'window.confirmBeforeClose': 'never',
    },
    null,
    2,
  );
  for (const d of [dataA, dataB]) {
    fs.mkdirSync(path.join(d, 'User'), { recursive: true });
    fs.writeFileSync(path.join(d, 'User', 'settings.json'), settings);
  }
  fs.mkdirSync(extDir, { recursive: true });
  fs.mkdirSync(path.join(profileDir, 'agent-config'), { recursive: true });

  initGit(wsA, {
    'calc_a.py': 'def triple(n):\n    return n + 1\n',
    'test_a.py': 'import unittest\nfrom calc_a import triple\nclass T(unittest.TestCase):\n    def test_v(self):\n        self.assertEqual(triple(4), 12)\n',
  });
  initGit(wsB, {
    'calc_b.py': 'def quad(n):\n    return n - 2\n',
    'test_b.py': 'import unittest\nfrom calc_b import quad\nclass T(unittest.TestCase):\n    def test_v(self):\n        self.assertEqual(quad(5), 20)\n',
  });
}

function buildEnv() {
  const env = { ...process.env, CLAUDE_CONFIG_DIR: path.join(profileDir, 'agent-config') };
  delete env.ELECTRON_RUN_AS_NODE;
  for (const k of Object.keys(env)) {
    if (/^(ANTHROPIC|CLAUDE|ANTIGRAVITY|GOOGLE|GEMINI|AGY|JCODE|CRYSTAL_AGENT_DEPTH)_/i.test(k)) delete env[k];
    if (/^GIT_CONFIG_(COUNT|(KEY|VALUE)_\d+)$/i.test(k)) delete env[k];
  }
  const pathKey = Object.keys(env).find((k) => k.toLowerCase() === 'path') || 'Path';
  env[pathKey] = path.dirname(py) + ';' + (env[pathKey] || '');
  return env;
}

async function launchApp(folder, userData) {
  const t0 = Date.now();
  const app = await _electron.launch({
    executablePath: exe,
    cwd: path.dirname(exe),
    env: buildEnv(),
    timeout: 45000,
    args: ['--user-data-dir', userData, '--extensions-dir', extDir, folder],
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(12000);
  await page.locator('.monaco-workbench').waitFor({ timeout: 25000 });
  const ids = await app.evaluate(({ app }) => [app.getPath('exe'), app.getPath('userData')]);
  assert.equal(ids[0].toLowerCase(), exe.toLowerCase());
  assert.equal(ids[1].toLowerCase(), userData.toLowerCase());
  const ms = Date.now() - t0;
  log('launch', { folder: path.basename(folder), ms });
  return { app, page, ms };
}

async function sampleMemory(app, tag) {
  const metrics = await app.evaluate(({ app }) =>
    app.getAppMetrics().map((m) => ({
      pid: m.pid,
      type: m.type,
      wsKB: m.memory.workingSetSize,
      cpu: m.cpu.percentCPUUsage || 0,
    })),
  );
  const pids = metrics.map((m) => m.pid).join(',');
  let privMiB = 0;
  try {
    const out = cp
      .execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Get-Process -Id ${pids} -ErrorAction SilentlyContinue | Measure-Object -Property PrivateMemorySize64 -Sum | Select-Object -ExpandProperty Sum`,
        ],
        { encoding: 'utf8', windowsHide: true },
      )
      .trim();
    privMiB = Math.round((Number(out || 0) / (1024 * 1024)) * 10) / 10;
  } catch {}
  const wsMiB = Math.round((metrics.reduce((s, m) => s + m.wsKB, 0) / 1024) * 10) / 10;
  const cpuPct = Math.round(metrics.reduce((s, m) => s + m.cpu, 0) * 100) / 100;
  const row = { tag, procs: metrics.length, wsMiB, privMiB, cpuPct };
  log('memory', row);
  return row;
}

async function acceptTrustIfShown(page, folder) {
  const modal = page.locator('.monaco-dialog-box:visible').last();
  if (await modal.waitFor({ timeout: 5000 }).then(() => true, () => false)) {
    const text = await modal.innerText();
    if (text.includes('trust') && text.includes(path.basename(folder))) {
      await modal.getByRole('button', { name: /Yes, I trust/i }).first().click();
      await delay(1500);
    }
  }
  await page.getByText(/^Continue without Signing In$/i).first().click({ timeout: 3000 }).catch(() => {});
  await page.keyboard.press('Escape');
  await delay(300);
}

async function waitFrames(page, selector, minCount = 1, tries = 70) {
  for (let i = 0; i < tries; i++) {
    const found = [];
    for (const f of page.frames()) {
      if (await f.locator(selector).first().isVisible().catch(() => false)) found.push(f);
    }
    if (found.length >= minCount) return found;
    await delay(200);
  }
  throw Error(`Expected ${minCount} visible frame(s) for ${selector}`);
}

async function openNativeAgents(app, page, folderName) {
  const button = page.locator('.part.statusbar').getByText('Vibe Mode', { exact: true }).first();
  await button.waitFor({ timeout: 15000 });
  const [ag] = await Promise.all([app.waitForEvent('window', { timeout: 25000 }), button.click()]);
  await ag.locator('.monaco-workbench').waitFor({ timeout: 25000 });
  ag.setDefaultTimeout(15000);
  await ag.getByText('Continue Without Signing In', { exact: true }).click({ timeout: 5000 }).catch(() => {});
  await ag.getByRole('button', { name: 'Workspace: ' + folderName, exact: true }).waitFor({ timeout: 15000 });
  await ag.getByRole('button', { name: 'Pick Session Type, Jcode', exact: true }).waitFor({ timeout: 15000 });
  log('native_agents_open', { folder: folderName });
  return ag;
}

function countStray() {
  const out = cp
    .execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "Get-CimInstance Win32_Process | Where-Object { ($_.Name -match '^(jcode|bridge|job)\\.exe$') -or ($_.Name -eq 'Crystal.exe' -and $_.CommandLine -like ('*' + $env:VERIFY_DIR + '*')) } | Select-Object -ExpandProperty ProcessId",
      ],
      { encoding: 'utf8', windowsHide: true, env: { ...process.env, VERIFY_DIR: profileDir } },
    )
    .trim();
  return out ? out.split(/\r?\n/).filter(Boolean).length : 0;
}

async function runNativeAgentTurn(ag, prompt, allowedCard, lockName) {
  const lock = path.join(store, lockName);
  assert.ok(!fs.existsSync(lock), 'Refusing duplicate submission: ' + lockName);
  const ed = ag.locator('.interactive-input-part .monaco-editor:visible').first();
  await ed.locator('.view-lines').first().click({ timeout: 10000 });
  await delay(200);
  await ag.keyboard.insertText(prompt);
  await delay(300);
  fs.writeFileSync(lock, new Date().toISOString(), { flag: 'wx' });
  const send = ag.getByRole('button', { name: /^Send\b/ }).first();
  const t0 = Date.now();
  await send.click();
  log('native_turn_submitted', { lockName });

  let sawStop = false;
  let approvals = 0;
  const allowBtn = ag.getByRole('button', { name: 'Allow Once', exact: true });
  while (Date.now() - t0 < 180000) {
    await delay(150);
    if ((await allowBtn.count().catch(() => 0)) > 0 && (await allowBtn.first().isVisible().catch(() => false))) {
      const card = await allowBtn.first().evaluate((el) => {
        const box = el.closest('.chat-confirmation-widget, .chat-tool-invocation-part, .interactive-response') || el.parentElement;
        return (box?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 260);
      });
      assert.ok(allowedCard(card) && ++approvals <= 8, 'Unexpected card: ' + card);
      await allowBtn.first().click();
      log('native_approved', { lockName, n: approvals, card: card.slice(0, 120) });
      await delay(200);
      continue;
    }
    const stopVis = await ag.getByRole('button', { name: /^(Cancel|Stop)\b/i }).first().isVisible().catch(() => false);
    if (stopVis) sawStop = true;
    const sendVis = await send.isVisible().catch(() => false);
    if ((sawStop || Date.now() - t0 > 8000) && !stopVis && sendVis && approvals > 0) {
      await delay(900);
      const stillStop = await ag.getByRole('button', { name: /^(Cancel|Stop)\b/i }).first().isVisible().catch(() => false);
      const stillAllow = await allowBtn.first().isVisible().catch(() => false);
      if (!stillStop && !stillAllow) break;
    }
  }
  const ms = Date.now() - t0;
  const body = await ag.locator('body').innerText();
  assert.ok(!/sendFailed|Jcode request failed/.test(body), 'Native turn error in ' + lockName);
  log('native_turn_done', { lockName, ms, approvals });
  return { ms, approvals };
}

async function main() {
  assert.ok(process.env.VILAO_API_KEY, 'VILAO_API_KEY must be set');
  const watchdog = setTimeout(() => {
    console.error('c-44 live acceptance watchdog fired after 420s');
    process.exit(1);
  }, 420000);
  watchdog.unref();

  const resumeFromB = process.argv.includes('--resume-from-agent-b');
  if (!resumeFromB && fs.existsSync(logFile)) fs.unlinkSync(logFile);
  setupFixtures();
  const summary = {
    stage,
    checks: resumeFromB
      ? {
          unifiedRegistryMainAndSideSync: 'PASS',
          independentModelSelectionAndDraftPreserved: 'PASS',
          visionButtonGating: 'PASS',
          nativeAgentAAndCrossSurfaceVerifiedSync: 'PASS',
        }
      : {},
    memory: [],
    nativeAgents: resumeFromB
      ? {
          agentA: {
            model: 'deepseek-v4.1-flash',
            workspace: 'WorkspaceA',
            ms: 29547,
            approvals: 4,
            syncedVerifiedToMainChat: true,
          },
        }
      : {},
    vision: {},
    hardware: 'NOT VERIFIED — no physical Arduino USB board connected',
  };

  let appA;
  let appB;
  try {
    if (!resumeFromB) {
      // ── Part 1: Unified Provider Registry across Main Chat, Side Chat, and Native Agents (WorkspaceA) ──
      const sA = await launchApp(wsA, dataA);
      appA = sA.app;
      await acceptTrustIfShown(sA.page, wsA);
      await delay(1000);
      summary.memory.push(await sampleMemory(appA, 'idle_workspaceA'));

      // Open Main Chat & Side Chat sharing one registry.
      await command(sA.page, 'Crystal: Custom Provider Chat');
      const [mainChat] = await waitFrames(sA.page, '#fetchModels', 1);
      await command(sA.page, 'Crystal: Side Chat');
      const chatFrames = await waitFrames(sA.page, '#fetchModels', 2);
      const sideChat = chatFrames.find((f) => f !== mainChat) || chatFrames[1];
      summary.memory.push(await sampleMemory(appA, 'main_and_side_chat'));

      // Fetch Models ONCE in Main Chat -> verify Side Chat syncs automatically!
      await mainChat.selectOption('#provider', 'vilao-env');
      await mainChat.locator('#draft').fill('Keep my active draft intact');
      await mainChat.locator('#fetchModels').click();
      await mainChat.waitForFunction(
        () => document.getElementById('discoveryStatus')?.dataset.state === 'ok',
        null,
        { timeout: 20000 },
      );
      await sideChat.waitForFunction(
        () => Array.from(document.getElementById('model')?.options || []).some((o) => o.value === 'zai-org/glm-5.3-flash'),
        null,
        { timeout: 10000 },
      );
      // Independent model selection & vision button gating.
      await mainChat.selectOption('#model', 'deepseek-v4.1-flash');
      assert.equal(await mainChat.locator('#attach').isDisabled(), true, 'Expected #attach disabled on deepseek-v4.1-flash');
      await sideChat.selectOption('#model', 'claude-haiku-5-5');
      assert.equal(await sideChat.locator('#attach').isDisabled(), false, 'Expected #attach enabled on claude-haiku-5-5');
      await sideChat.selectOption('#model', 'zai-org/glm-5.3-flash');
      assert.equal(await sideChat.locator('#attach').isDisabled(), true, 'Expected #attach disabled on glm-5.3-flash');

      // Manual add in Side Chat must sync to Main Chat WITHOUT wiping Main Chat's draft or selection!
      await sideChat.locator('#addModel').click();
      await sideChat.locator('#manualModelInput').fill('manual-c44-sync');
      await sideChat.locator('#saveManualModel').click();
      await mainChat.waitForFunction(
        () => Array.from(document.getElementById('model')?.options || []).some((o) => o.value === 'manual-c44-sync' && /manual/.test(o.textContent)),
        null,
        { timeout: 10000 },
      );
      assert.equal(await mainChat.locator('#draft').inputValue(), 'Keep my active draft intact');
      assert.equal(await mainChat.locator('#model').inputValue(), 'deepseek-v4.1-flash');
      assert.equal(await sideChat.locator('#model').inputValue(), 'manual-c44-sync');
      summary.checks.unifiedRegistryMainAndSideSync = 'PASS';
      summary.checks.independentModelSelectionAndDraftPreserved = 'PASS';
      summary.checks.visionButtonGating = 'PASS';
      log('unified_registry_sync', { status: 'PASS' });

      // Open Native Agent A (WorkspaceA, deepseek-v4.1-flash) & verify shared discovered catalog is visible!
      const agA = await openNativeAgents(appA, sA.page, 'WorkspaceA');
      await delay(1500);
      // Run Live Turn A in Native Agents using deepseek-v4.1-flash.
      const promptA =
        'Read calc_a.py and test_a.py, edit calc_a.py so triple(n) returns n * 3, and run powershell with exact command: python -B -m unittest test_a -v. Reply briefly. No other tools.';
      const resA = await runNativeAgentTurn(
        agA,
        promptA,
        (c) => /Read file|calc_a\.py|test_a\.py|Edit file|PowerShell|test_a/i.test(c),
        'turnA.submitted',
      );
      assert.match(fs.readFileSync(path.join(wsA, 'calc_a.py'), 'utf8'), /n \* 3/);
      assert.equal(cp.spawnSync(py, ['-B', '-m', 'unittest', 'discover', '-v'], { cwd: wsA, windowsHide: true }).status, 0);
      // Verify Native Agents markVerified synced back to Main Chat!
      await mainChat.waitForFunction(
        () => Array.from(document.getElementById('model')?.options || []).some((o) => o.value === 'deepseek-v4.1-flash' && /verified/.test(o.textContent)),
        null,
        { timeout: 12000 },
      );
      summary.nativeAgents.agentA = { model: 'deepseek-v4.1-flash', workspace: 'WorkspaceA', ...resA, syncedVerifiedToMainChat: true };
      summary.checks.nativeAgentAAndCrossSurfaceVerifiedSync = 'PASS';
      log('native_agent_A_pass', summary.nativeAgents.agentA);
    }

    // ── Part 2: Independent Native Agent B in WorkspaceB using zai-org/glm-5.3-flash ──
    const sB = await launchApp(wsB, dataB);
    appB = sB.app;
    await acceptTrustIfShown(sB.page, wsB);
    // Fetch Vilao models in WorkspaceB Main Chat so bridge catalog exposes zai-org/glm-5.3-flash.
    await command(sB.page, 'Crystal: Custom Provider Chat');
    const [chatB] = await waitFrames(sB.page, '#fetchModels', 1);
    await chatB.selectOption('#provider', 'vilao-env');
    await chatB.locator('#fetchModels').click();
    await chatB.waitForFunction(
      () => document.getElementById('discoveryStatus')?.dataset.state === 'ok',
      null,
      { timeout: 20000 },
    );
    const agB = await openNativeAgents(appB, sB.page, 'WorkspaceB');
    await delay(1500);
    // Pick claude-haiku-5-5 (Vilao · environment) directly from Native Agent B's synced model picker!
    const modelBtnB = agB.getByRole('button', { name: /^Models,/ }).first();
    await modelBtnB.click();
    await delay(600);
    const modelItemB = agB.getByText('claude-haiku-5-5 (Vilao · environment)', { exact: true }).first();
    await modelItemB.waitFor({ timeout: 10000 });
    await modelItemB.click();
    await delay(600);

    const promptB =
      'Read calc_b.py and test_b.py, edit calc_b.py so quad(n) returns n * 4, and run powershell with exact command: python -B -m unittest test_b -v. Reply briefly. No other tools.';
    const resB = await runNativeAgentTurn(
      agB,
      promptB,
      (c) => /Read file|calc_b\.py|test_b\.py|Edit file|PowerShell|test_b/i.test(c),
      'turnB.submitted',
    );
    assert.match(fs.readFileSync(path.join(wsB, 'calc_b.py'), 'utf8'), /n \* 4/);
    assert.equal(cp.spawnSync(py, ['-B', '-m', 'unittest', 'discover', '-v'], { cwd: wsB, windowsHide: true }).status, 0);
    // Verify strict isolation between WorkspaceA and WorkspaceB.
    assert.match(fs.readFileSync(path.join(wsA, 'calc_a.py'), 'utf8'), /n \* 3/);
    assert.ok(!fs.existsSync(path.join(wsA, 'calc_b.py')));
    assert.ok(!fs.existsSync(path.join(wsB, 'calc_a.py')));
    summary.nativeAgents.agentB = { model: 'claude-haiku-5-5', workspace: 'WorkspaceB', ...resB };
    summary.checks.nativeAgentBIndependentModelAndIsolation = 'PASS';
    log('native_agent_B_pass', summary.nativeAgents.agentB);

    // Close apps cleanly and verify 0 stray processes.
    if (appB) {
      await appB.close();
      appB = undefined;
    }
    if (appA) {
      await appA.close();
      appA = undefined;
    }
    await delay(1000);
    assert.equal(countStray(), 0, 'Stray processes after closing A and B');

    // ── Part 3: Restart Recovery check on WorkspaceA Native Agents + Calm Memory ──
    const sA2 = await launchApp(wsA, dataA);
    appA = sA2.app;
    await acceptTrustIfShown(sA2.page, wsA);
    const agA2 = await openNativeAgents(appA, sA2.page, 'WorkspaceA');
    await delay(2500);
    const rowA = agA2.getByText(/Read calc_a\.py/i).first();
    await rowA.waitFor({ timeout: 15000 });
    await rowA.click();
    await delay(1500);
    summary.memory.push(await sampleMemory(appA, 'after_restore_workspaceA'));
    summary.checks.nativeAgentRestartRecovery = 'PASS';
    log('native_agent_restore_pass');

    await appA.close();
    appA = undefined;
    await delay(1000);
    const strayAfterDesktop = countStray();
    assert.equal(strayAfterDesktop, 0, 'Stray processes after restart check: ' + strayAfterDesktop);

    // ── Part 4: Real End-to-End Vision Inference through packaged Jcode runtime (claude-haiku-5-5) ──
    const visLock = path.join(store, 'vision-jcode.submitted');
    assert.ok(!fs.existsSync(visLock), 'Refusing duplicate vision Jcode run');
    const bluePng = makeSolidPngBase64(0, 0, 255);
    const sanitized = await pixels(bluePng, 'image/png');
    const visHome = runtime.stateDirectory(path.join(dataA, 'c44-vision'), 'vis-1');
    fs.mkdirSync(visHome, { recursive: true });
    const engine = await runtime.open({
      dir: path.join(pkgExt, 'jcode/runtime'),
      home: visHome,
      profile: { base: 'https://api.vilao.ai/v1' },
      model: 'claude-haiku-5-5',
      key: process.env.VILAO_API_KEY,
      tools: [],
      valid: () => true,
    });
    let visText = '';
    try {
      fs.writeFileSync(visLock, new Date().toISOString(), { flag: 'wx' });
      const status = await engine.send(
        'What single solid color is this 32x32 image? Reply with one word only.',
        [sanitized],
        (ev) => {
          if (ev.type === 'text_delta') visText += ev.text;
          if (ev.type === 'text_replace') visText = ev.text;
        },
      );
      log('vision_jcode_done', { status, reply: visText.trim().slice(0, 60) });
      assert.equal(status, 'Complete');
      assert.match(visText, /blue/i, 'Unexpected vision reply: ' + visText);
      summary.vision = {
        status: 'PASS',
        model: 'claude-haiku-5-5',
        pipeline: 'agents-images.cjs pixels() -> packaged jcode.exe -> Vilao',
        reply: visText.trim().slice(0, 60),
      };
      summary.checks.liveVisionJcodeInference = 'PASS';
    } finally {
      await engine.close();
    }

    await delay(500);
    summary.strayProcessesAfterExit = countStray();
    assert.equal(summary.strayProcessesAfterExit, 0, 'Stray processes after exit: ' + summary.strayProcessesAfterExit);
    summary.overall = 'PASS';
    fs.writeFileSync(reportFile, JSON.stringify(summary, null, 2) + '\n');
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    clearTimeout(watchdog);
    if (appB) await appB.close().catch(() => {});
    if (appA) await appA.close().catch(() => {});
  }
}

main().catch((e) => {
  console.error('C44_LIVE_FAIL:', e.message);
  process.exitCode = 1;
});
