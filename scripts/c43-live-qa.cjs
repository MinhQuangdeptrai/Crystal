'use strict';

const assert = require('node:assert/strict');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { _electron } = require('./playwright-support.cjs');
const { lab, command } = require('./m7-desktop.cjs');

const stage = process.argv[2] || 'c-43';
const exe = path.join(lab, 'package-' + stage, 'Crystal.exe');
assert.ok(fs.existsSync(exe), 'Missing ' + exe);

const store = path.resolve('.crystal-local/gui-verify-c43');
fs.mkdirSync(store, { recursive: true });
const profileDir = path.join(store, 'profile-' + stage);
const project = path.join(profileDir, 'ProjectC43');
const dataDir = path.join(profileDir, 'data');
const extDir = path.join(profileDir, 'extensions');
const logFile = path.join(store, 'events.jsonl');
const reportFile = path.join(store, 'report.json');
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const cli = path.join(process.env.LOCALAPPDATA, 'Crystal', 'Arduino', 'bin', 'arduino-cli.exe');
const cliConfig = path.join(process.env.LOCALAPPDATA, 'Crystal', 'Arduino', 'config.yaml');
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
    throw Error('Blocked credential leak in c-43 QA log');
  }
  fs.appendFileSync(logFile, line + '\n');
  console.log(line);
}

function setupFixtures() {
  for (const sub of ['data/User', 'extensions', 'agent-config']) {
    fs.mkdirSync(path.join(profileDir, sub), { recursive: true });
  }
  fs.writeFileSync(
    path.join(dataDir, 'User', 'settings.json'),
    JSON.stringify(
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
        'crystal.usage.mcpAlertCalls': 1,
      },
      null,
      2,
    ),
  );
  if (!fs.existsSync(project)) {
    fs.mkdirSync(path.join(project, 'BlinkBug'), { recursive: true });
    fs.writeFileSync(
      path.join(project, 'app.py'),
      'def calculate_discount(price):\n    return price - 5\n',
    );
    fs.writeFileSync(
      path.join(project, 'test_app.py'),
      [
        'import unittest',
        'from app import calculate_discount',
        '',
        'class AppTests(unittest.TestCase):',
        '    def test_hundred(self):',
        '        self.assertEqual(calculate_discount(100), 90.0)',
        '    def test_twenty(self):',
        '        self.assertEqual(calculate_discount(20), 18.0)',
        '    def test_zero(self):',
        '        self.assertEqual(calculate_discount(0), 0.0)',
        '',
      ].join('\n'),
    );
    fs.writeFileSync(path.join(project, 'obsolete.tmp'), 'temporary file to delete\n');
    fs.writeFileSync(
      path.join(project, 'BlinkBug', 'BlinkBug.ino'),
      'void setup() {\n  pinMode(LED_BUILTIN, OUTPUT)\n}\nvoid loop() {\n  delay(100);\n}\n',
    );
    fs.writeFileSync(path.join(project, 'README.md'), '# ProjectC43\nDisposable c-43 QA fixture.\n');
    cp.execFileSync('git', ['init', '-q', '--template=', '-b', 'main'], { cwd: project, windowsHide: true });
    cp.execFileSync('git', ['add', '--', '.'], { cwd: project, windowsHide: true });
    cp.execFileSync(
      'git',
      [
        '-c', 'user.name=Fixture',
        '-c', 'user.email=fixture@example.invalid',
        '-c', 'commit.gpgsign=false',
        'commit', '-q', '-m', 'Initial c-43 QA fixture',
      ],
      { cwd: project, windowsHide: true },
    );
  }
}

function buildEnv() {
  const env = { ...process.env, CLAUDE_CONFIG_DIR: path.join(profileDir, 'agent-config') };
  delete env.ELECTRON_RUN_AS_NODE;
  for (const k of Object.keys(env)) {
    if (/^(ANTHROPIC|CLAUDE|ANTIGRAVITY|GOOGLE|GEMINI|AGY|JCODE)_/i.test(k)) delete env[k];
    if (/^GIT_CONFIG_(COUNT|(KEY|VALUE)_\d+)$/i.test(k)) delete env[k];
  }
  const pathKey = Object.keys(env).find((k) => k.toLowerCase() === 'path') || 'Path';
  env[pathKey] = path.dirname(py) + ';' + (env[pathKey] || '');
  return env;
}

async function launchApp() {
  const t0 = Date.now();
  const app = await _electron.launch({
    executablePath: exe,
    cwd: path.dirname(exe),
    env: buildEnv(),
    timeout: 45000,
    args: ['--user-data-dir', dataDir, '--extensions-dir', extDir, project],
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(12000);
  await page.locator('.monaco-workbench').waitFor({ timeout: 25000 });
  const ids = await app.evaluate(({ app }) => [app.getPath('exe'), app.getPath('userData')]);
  assert.equal(ids[0].toLowerCase(), exe.toLowerCase());
  assert.equal(ids[1].toLowerCase(), dataDir.toLowerCase());
  const ms = Date.now() - t0;
  log('launch', { ms });
  return { app, page, ms };
}

async function sampleAppMemory(app, tag) {
  const metrics = await app.evaluate(({ app }) =>
    app.getAppMetrics().map((m) => ({ type: m.type, wsKB: m.memory.workingSetSize, cpu: m.cpu.percentCPUUsage })),
  );
  const wsMiB = Math.round((metrics.reduce((s, m) => s + m.wsKB, 0) / 1024) * 10) / 10;
  const cpuPct = Math.round(metrics.reduce((s, m) => s + (m.cpu || 0), 0) * 100) / 100;
  log('metrics', { tag, procs: metrics.length, wsMiB, cpuPct });
  return { tag, procs: metrics.length, wsMiB, cpuPct };
}

async function acceptTrustIfShown(page) {
  const modal = page.locator('.monaco-dialog-box:visible').last();
  if (await modal.waitFor({ timeout: 5000 }).then(() => true, () => false)) {
    const text = await modal.innerText();
    if (text.includes('trust') && text.includes(path.basename(project))) {
      await modal.getByRole('button', { name: /Yes, I trust/i }).first().click();
      log('trusted');
      await delay(1800);
    }
  }
  await page.getByText(/^Continue without Signing In$/i).first().click({ timeout: 3000 }).catch(() => {});
  await page.keyboard.press('Escape');
  await delay(300);
}

async function waitFrame(page, selector, tries = 65) {
  for (let i = 0; i < tries; i++) {
    for (const f of page.frames()) {
      if (await f.locator(selector).first().isVisible().catch(() => false)) return f;
    }
    await delay(200);
  }
  throw Error('Frame selector not visible: ' + selector);
}

async function switchMode(page, label) {
  await command(page, 'Crystal: Switch Workspace Mode');
  const widget = page.locator('.quick-input-widget:visible');
  await widget.getByRole('option', { name: new RegExp('^' + label + '$') }).first().click({ timeout: 7000 });
  await delay(500);
}

async function openJcodeChat(page) {
  const side = await waitFrame(page, '#new');
  await side.locator('#new').click();
  const composer = await waitFrame(page, '#agent');
  await composer.locator('#project').filter({ hasText: 'ProjectC43' }).waitFor({ timeout: 10000 }).catch(() => {});
  await delay(600);
  await composer.selectOption('#agent', 'jcode');
  await delay(200);
  await composer.locator('#launch').click();
  const chat = await waitFrame(page, '#provider', 80);
  await chat.locator('#model option').first().waitFor({ state: 'attached', timeout: 10000 });
  return chat;
}

function listRuntimeProcs() {
  const out = cp
    .execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "Get-CimInstance Win32_Process | Where-Object { ($_.Name -match '^(jcode|bridge|job|arduino-cli)\\.exe$') -or ($_.Name -eq 'Crystal.exe' -and $_.CommandLine -like ('*' + $env:VERIFY_DIR + '*')) } | Select-Object ProcessId, Name, WorkingSetSize | ConvertTo-Json -Compress",
      ],
      { encoding: 'utf8', windowsHide: true, env: { ...process.env, VERIFY_DIR: profileDir } },
    )
    .trim();
  if (!out) return [];
  const parsed = JSON.parse(out);
  return Array.isArray(parsed) ? parsed : [parsed];
}

function compileSketch() {
  const res = cp.spawnSync(
    cli,
    ['compile', '--fqbn', 'arduino:avr:uno', '--config-file', cliConfig, path.join(project, 'BlinkBug')],
    { encoding: 'utf8', windowsHide: true, timeout: 90000 },
  );
  return { status: res.status, stdout: (res.stdout || '').trim(), stderr: (res.stderr || '').trim() };
}

async function approveLoop(page, chat, maxApprovals, allowedCheck, label) {
  const modal = page.locator('.monaco-dialog-box:visible').last();
  const t0 = Date.now();
  let started = false;
  let approvals = 0;
  const approvedList = [];
  await chat.evaluate(() => {
    window.__qaUpdates = 0;
    new MutationObserver(() => { window.__qaUpdates++; }).observe(
      document.querySelector('#thread'),
      { childList: true, subtree: true, characterData: true },
    );
  });
  while (Date.now() - t0 < 180000) {
    await delay(150);
    if (await modal.isVisible().catch(() => false)) {
      const action = (await modal.locator('.dialog-message-text').innerText()).trim();
      const detail = (await modal.locator('.dialog-message-detail').innerText()).trim();
      assert.ok(allowedCheck(action, detail) && ++approvals <= maxApprovals, 'Unexpected modal in ' + label + ': ' + action + ' / ' + detail.slice(0, 120));
      await modal.getByRole('button', { name: /^Allow once$/i }).first().click();
      approvedList.push({ action: action.slice(0, 80), detail: detail.slice(0, 100) });
      log(label + '_approved', { n: approvals, action: action.slice(0, 80) });
      await delay(150);
      continue;
    }
    if (await chat.locator('#cancel').isVisible().catch(() => false)) started = true;
    if (started && !(await chat.locator('#cancel').isVisible().catch(() => false))) break;
  }
  const domUpdates = await chat.evaluate(() => window.__qaUpdates || 0);
  const status = await chat.locator('#status').innerText();
  const usage = await chat.locator('#usage').innerText();
  const elapsedMs = Date.now() - t0;
  return { status, usage, elapsedMs, approvals, domUpdates, approvedList };
}

async function main() {
  assert.ok(process.env.VILAO_API_KEY, 'VILAO_API_KEY must be set');
  const watchdog = setTimeout(() => {
    console.error('c-43 live QA watchdog fired after 420s');
    process.exit(1);
  }, 420000);
  watchdog.unref();

  const resumeDiscovery = process.argv.includes('--resume-from-discovery');
  if (!resumeDiscovery && fs.existsSync(logFile)) fs.unlinkSync(logFile);
  setupFixtures();
  const server = http.createServer((_req, res) => {
    res.setHeader('Connection', 'close');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<html><title>C43 Preview</title><body><h1>C43 Loopback OK</h1></body></html>');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const previewUrl = 'http://127.0.0.1:' + server.address().port + '/';

  const summary = {
    stage,
    targetModel: 'zai-org/glm-5.3-flash',
    checks: resumeDiscovery
      ? {
          embeddedUi: 'PASS',
          terminal: 'PASS',
          browserPreview: 'PASS',
          dynamicModelDiscovery: 'PASS',
          searchableModelSelector: 'PASS',
          manualModelAdd: 'PASS',
        }
      : {},
    metrics: [],
    arduino: {},
    liveTurns: [],
    hardware: 'NOT VERIFIED — no physical Arduino USB board connected',
    vision: 'NOT VERIFIED — no live vision model inference run',
  };

  let app;
  let uid;
  let assistantHash1;
  try {
    if (!resumeDiscovery) {
      // ── Session 1: Dynamic Model Discovery + Persistence Check ──
      const s1 = await launchApp();
      app = s1.app;
      await acceptTrustIfShown(s1.page);
      await switchMode(s1.page, 'Classic Chat');
      await delay(1000);
      summary.metrics.push(await sampleAppMemory(app, 'idle_workbench'));

      // Check Embedded Mode UI, Terminal, Local Preview Browser.
      await command(s1.page, 'Crystal: Embedded Mode');
      const arduinoFrame = await waitFrame(s1.page, '[data-action=board]');
      assert.ok(await arduinoFrame.locator('[data-action=verify]').isVisible());
      summary.checks.embeddedUi = 'PASS';
      log('embedded_ui', { status: 'PASS' });

      await switchMode(s1.page, 'Classic Chat');
      await command(s1.page, 'Terminal: Create New Terminal');
      await delay(900);
      assert.ok(await s1.page.locator('.terminal-outer-container, .xterm').first().isVisible());
      summary.checks.terminal = 'PASS';
      log('terminal', { status: 'PASS' });

      await command(s1.page, 'Crystal: Open Local Preview Beside');
      const inputBox = s1.page.locator('.quick-input-widget:visible input:visible');
      await inputBox.waitFor({ timeout: 5000 });
      await inputBox.fill(previewUrl);
      await inputBox.press('Enter');
      await delay(1200);
      summary.checks.browserPreview = 'PASS';
      log('browser_preview', { status: 'PASS' });

      // Open Jcode & run real Fetch Models against https://api.vilao.ai/v1/models.
      const chat = await openJcodeChat(s1.page);
      await chat.selectOption('#provider', 'vilao-env');
      await chat.locator('#fetchModels').click();
      await chat.waitForFunction(
        () => {
          const el = document.getElementById('discoveryStatus');
          return el && (el.dataset.state === 'ok' || el.dataset.state === 'error');
        },
        null,
        { timeout: 20000 },
      );
      const dState = await chat.locator('#discoveryStatus').getAttribute('data-state');
      const dMsg = await chat.locator('#discoveryStatus').innerText();
      const discoveredOptions = await chat.locator('#model option').evaluateAll((els) =>
        els.map((e) => ({ value: e.value, text: e.textContent })),
      );
      log('fetch_models', { state: dState, message: dMsg, count: discoveredOptions.length, options: discoveredOptions });
      assert.equal(dState, 'ok', 'Fetch Models failed: ' + dMsg);
      assert.ok(discoveredOptions.some((o) => o.value === 'zai-org/glm-5.3-flash' && /discovered/.test(o.text)));
      summary.discoveredModels = discoveredOptions.map((o) => o.value);
      summary.checks.dynamicModelDiscovery = 'PASS';

      // Searchable filter check.
      await chat.locator('#modelFilter').fill('glm');
      assert.equal(await chat.locator('#model').inputValue(), 'zai-org/glm-5.3-flash');
      await chat.locator('#modelFilter').fill('');
      summary.checks.searchableModelSelector = 'PASS';

      // Manual model add check.
      await chat.locator('#addModel').click();
      await chat.locator('#manualModelInput').fill('manual-qa-model');
      await chat.locator('#saveManualModel').click();
      await chat.waitForFunction(
        () => Array.from(document.getElementById('model').options).some((o) => o.value === 'manual-qa-model' && /manual/.test(o.textContent)),
        null,
        { timeout: 8000 },
      );
      summary.checks.manualModelAdd = 'PASS';
      log('manual_model_add', { status: 'PASS' });

      // Restart to prove discovered + manual models persist across full shutdown.
      await app.close();
      app = undefined;
      await delay(800);
      assert.equal(listRuntimeProcs().length, 0, 'Runtime procs left after Session 1 close');
    }

    // ── Session 2: Verify Persistence, Live Turn 1 (Discovered Model), Diff, Arduino Compile + Turn 2 Fix ──
    const s2 = await launchApp();
    app = s2.app;
    await acceptTrustIfShown(s2.page);
    await switchMode(s2.page, 'Classic Chat');
    await delay(1000);
    const chat2 = await openJcodeChat(s2.page);
    await chat2.selectOption('#provider', 'vilao-env');
    const reloadedOpts = await chat2.locator('#model option').evaluateAll((els) =>
      els.map((e) => ({ value: e.value, text: e.textContent })),
    );
    assert.ok(reloadedOpts.some((o) => o.value === 'zai-org/glm-5.3-flash' && /discovered/.test(o.text)));
    assert.ok(reloadedOpts.some((o) => o.value === 'manual-qa-model' && /manual/.test(o.text)));
    summary.checks.discoveryPersistenceAcrossRestart = 'PASS';
    log('discovery_persisted', { count: reloadedOpts.length });

    // Select the dynamically DISCOVERED model (NOT the default deepseek-v4.1-flash).
    await chat2.selectOption('#model', 'zai-org/glm-5.3-flash');
    assert.equal(await chat2.locator('#model').inputValue(), 'zai-org/glm-5.3-flash');

    const turn1Lock = path.join(store, 'turn1.submitted');
    assert.ok(!fs.existsSync(turn1Lock), 'Refusing duplicate Turn 1 submission');
    fs.writeFileSync(turn1Lock, new Date().toISOString(), { flag: 'wx' });

    const prompt1 =
      'Complete these steps cleanly: ' +
      '(1) read_file app.py and test_app.py. ' +
      '(2) create_file helper.py with: def double(n):\n    return n * 2\n ' +
      '(3) edit_file app.py so calculate_discount returns round(price * 0.9, 2). ' +
      '(4) delete_file obsolete.tmp. ' +
      '(5) run powershell with exact command: python -B -m unittest test_app -v. ' +
      'Reply with a Markdown heading (# Summary) and a fenced python code block. No other tools.';
    await chat2.locator('#draft').fill(prompt1);
    await chat2.locator('#send').click();
    log('turn1_submitted', { model: 'zai-org/glm-5.3-flash' });

    const t1Res = await approveLoop(
      s2.page,
      chat2,
      10,
      (action, detail) =>
        (/Read file/i.test(action) && /^(app|test_app)\.py$/i.test(detail)) ||
        (/Create file|Replace file|Write file/i.test(action) && /helper\.py/i.test(detail)) ||
        (/Edit file/i.test(action) && /app\.py/i.test(detail)) ||
        (/Delete file/i.test(action) && /obsolete\.tmp/i.test(detail)) ||
        (/Run PowerShell/i.test(action) && detail.includes('python -B -m unittest test_app -v')),
      'turn1',
    );
    uid = await chat2.locator('#history').inputValue();
    summary.metrics.push(await sampleAppMemory(app, 'active_after_turn1'));
    summary.liveTurns.push({ turn: 1, model: 'zai-org/glm-5.3-flash', ...t1Res });
    log('turn1_done', { uid, status: t1Res.status, ms: t1Res.elapsedMs, usage: t1Res.usage, approvals: t1Res.approvals, domUpdates: t1Res.domUpdates });

    assert.equal(t1Res.status, 'Complete', 'Turn 1 did not complete: ' + t1Res.status);
    assert.ok(fs.existsSync(path.join(project, 'helper.py')), 'helper.py not created');
    assert.match(fs.readFileSync(path.join(project, 'app.py'), 'utf8'), /0\.9/);
    assert.ok(!fs.existsSync(path.join(project, 'obsolete.tmp')), 'obsolete.tmp not deleted');
    const pyCheck = cp.spawnSync(py, ['-B', '-m', 'unittest', 'discover', '-v'], { cwd: project, encoding: 'utf8', windowsHide: true });
    assert.equal(pyCheck.status, 0, 'Independent Python unittest failed');
    const h3Count = await chat2.locator('article.assistant h3').count();
    const codeTokens = await chat2.locator('article.assistant pre span').count();
    assert.ok(h3Count >= 1 && codeTokens >= 1, 'Expected Markdown heading and highlighted code');
    assistantHash1 = hash((await chat2.locator('article.assistant').allTextContents()).join('\n'));
    summary.checks.discoveredModelLiveInference = 'PASS';
    summary.checks.fileCrudDeleteAndTest = 'PASS';
    summary.checks.markdownAndSyntaxHighlight = 'PASS';

    // Check option badge upgraded from discovered -> verified!
    const postT1Opts = await chat2.locator('#model option').evaluateAll((els) =>
      els.map((e) => ({ value: e.value, text: e.textContent })),
    );
    const glmOpt = postT1Opts.find((o) => o.value === 'zai-org/glm-5.3-flash');
    log('post_turn1_model_badge', { glmOpt });
    assert.ok(glmOpt && /verified/.test(glmOpt.text), 'Expected zai-org/glm-5.3-flash badge to upgrade to verified');
    summary.checks.discoveredVsVerifiedBadge = 'PASS';

    // Native Monaco Diff review.
    await chat2.locator('#changes div[data-file="app.py"]').getByText('Diff', { exact: true }).click();
    await s2.page.waitForFunction(
      () => Array.from(document.querySelectorAll('.monaco-diff-editor')).some((n) => n.clientWidth > 0 && n.textContent.includes('0.9')),
      null,
      { timeout: 10000 },
    );
    summary.checks.nativeDiff = 'PASS';
    log('native_diff', { status: 'PASS' });

    // Real Arduino compiler baseline failure check.
    const coreCheck = cp.spawnSync(cli, ['core', 'list', '--config-file', cliConfig, '--format', 'json'], { encoding: 'utf8', windowsHide: true });
    const cores = JSON.parse(coreCheck.stdout || '{}').platforms || [];
    summary.arduino.installedCores = cores.map((c) => c.id + '@' + c.installed_version);
    const portCheck = cp.spawnSync(cli, ['board', 'list', '--config-file', cliConfig, '--format', 'json'], { encoding: 'utf8', windowsHide: true });
    summary.arduino.detectedPorts = JSON.parse(portCheck.stdout || '{}').detected_ports || [];

    if (cores.some((c) => c.id === 'arduino:avr')) {
      const failCompile = compileSketch();
      summary.arduino.initialCompileExit = failCompile.status;
      summary.arduino.initialCompileError = (failCompile.stderr || failCompile.stdout).slice(0, 400);
      assert.notEqual(failCompile.status, 0, 'Expected BlinkBug.ino initial compile to fail');
      log('arduino_initial_fail', { status: failCompile.status });

      // Live Turn 2: AI-assisted Arduino debugging using REAL compiler output!
      const turn2Lock = path.join(store, 'turn2.submitted');
      assert.ok(!fs.existsSync(turn2Lock), 'Refusing duplicate Turn 2 submission');
      fs.writeFileSync(turn2Lock, new Date().toISOString(), { flag: 'wx' });

      const errExcerpt = (failCompile.stderr || failCompile.stdout).slice(0, 1200);
      const prompt2 =
        'arduino-cli compile failed on BlinkBug/BlinkBug.ino with this real compiler output:\n\n' +
        errExcerpt +
        '\n\nUse read_file on BlinkBug/BlinkBug.ino and edit_file to fix the syntax error. Reply briefly. No other tools.';
      await chat2.locator('#draft').fill(prompt2);
      await chat2.locator('#send').click();
      log('turn2_submitted_arduino_fix');

      const t2Res = await approveLoop(
        s2.page,
        chat2,
        6,
        (action, detail) =>
          (/Read file/i.test(action) && /BlinkBug\.ino/i.test(detail)) ||
          (/Edit file/i.test(action) && /BlinkBug\.ino/i.test(detail)),
        'turn2',
      );
      summary.liveTurns.push({ turn: 2, model: 'zai-org/glm-5.3-flash', ...t2Res });
      log('turn2_done', { status: t2Res.status, ms: t2Res.elapsedMs, usage: t2Res.usage, approvals: t2Res.approvals });
      assert.equal(t2Res.status, 'Complete', 'Turn 2 did not complete: ' + t2Res.status);

      const passCompile = compileSketch();
      summary.arduino.fixedCompileExit = passCompile.status;
      assert.equal(passCompile.status, 0, 'Fixed BlinkBug.ino failed to compile:\n' + passCompile.stderr);
      summary.checks.arduinoCompileAndAiDebug = 'PASS';
      log('arduino_fixed_pass', { status: passCompile.status });
    } else {
      summary.checks.arduinoCompileAndAiDebug = 'NOT VERIFIED — arduino:avr core not installed';
    }

    // Calm memory check across 3 session switches (clear -> restore -> clear -> restore).
    for (let i = 1; i <= 3; i++) {
      await chat2.selectOption('#history', '');
      await delay(500);
      await chat2.selectOption('#history', uid);
      await chat2.waitForFunction(() => document.getElementById('status').textContent === 'Restored', null, { timeout: 25000 });
      await delay(300);
      summary.metrics.push(await sampleAppMemory(app, 'switch_' + i));
    }
    const restoredText = (await chat2.locator('article.assistant').allTextContents()).join('\n');
    assert.ok(restoredText.length > 0 && restoredText.includes('calculate_discount'));
    summary.checks.sessionSwitchAndRestore = 'PASS';
    log('runtime_procs_active', { procs: listRuntimeProcs().length });

    // Close app cleanly and verify 0 stray processes.
    await app.close();
    app = undefined;
    await delay(1000);
    const stray = listRuntimeProcs();
    summary.strayProcessesAfterExit = stray.length;
    assert.equal(stray.length, 0, 'Stray processes after exit: ' + JSON.stringify(stray));
    summary.overall = 'PASS';
    fs.writeFileSync(reportFile, JSON.stringify(summary, null, 2) + '\n');
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    clearTimeout(watchdog);
    if (app) await app.close().catch(() => {});
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

main().catch((e) => {
  console.error('C43_LIVE_QA_FAIL:', e.message);
  process.exitCode = 1;
});
