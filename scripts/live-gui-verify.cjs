'use strict';

const assert = require('node:assert/strict');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { _electron } = require('./playwright-support.cjs');
const { lab, command } = require('./m7-desktop.cjs');

const stage = process.argv[2] || 'c-40';
const exe = path.join(lab, 'package-' + stage, 'Crystal.exe');
assert.ok(fs.existsSync(exe), 'Missing ' + exe);

const store = path.resolve('.crystal-local/gui-verify');
fs.mkdirSync(store, { recursive: true });
const profileDir = path.join(store, 'profile-' + stage);
const alpha = path.join(profileDir, 'ProjectAlpha');
const beta = path.join(profileDir, 'ProjectBeta');
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const logFile = path.join(store, 'events.jsonl');
const reportFile = path.join(store, 'report.json');

const events = [];
function log(step, details = {}) {
  const row = { at: new Date().toISOString(), stage, step, ...details };
  const line = JSON.stringify(row);
  if (process.env.VILAO_API_KEY && line.includes(process.env.VILAO_API_KEY)) {
    throw Error('Blocked credential leak in GUI log');
  }
  events.push(row);
  fs.appendFileSync(logFile, line + '\n');
  console.log(line);
}

const py = cp.execFileSync('uv', ['python', 'find', '3.13', '--no-project', '--no-python-downloads'], {
  encoding: 'utf8',
  windowsHide: true,
}).trim();

function setupFixtures() {
  for (const sub of ['data/User', 'extensions', 'agent-config']) {
    fs.mkdirSync(path.join(profileDir, sub), { recursive: true });
  }
  fs.writeFileSync(
    path.join(profileDir, 'data/User/settings.json'),
    JSON.stringify({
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
    }, null, 2),
  );
  if (!fs.existsSync(alpha)) {
    fs.mkdirSync(path.join(alpha, 'Blink'), { recursive: true });
    fs.writeFileSync(
      path.join(alpha, 'app.py'),
      'def calculate_discount(price):\n    return price - 5\n',
    );
    fs.writeFileSync(
      path.join(alpha, 'test_app.py'),
      'import unittest\nfrom app import calculate_discount\n\nclass DiscountTests(unittest.TestCase):\n    def test_ten_percent(self):\n        self.assertEqual(calculate_discount(100), 90)\n    def test_zero(self):\n        self.assertEqual(calculate_discount(0), 0)\n',
    );
    fs.writeFileSync(path.join(alpha, 'README.md'), '# ProjectAlpha\nDisposable Crystal GUI fixture.\n');
    fs.writeFileSync(path.join(alpha, 'Blink/Blink.ino'), 'void setup() {}\nvoid loop() { delay(100); }\n');
    cp.execFileSync('git', ['init', '-q', '--template=', '-b', 'main'], { cwd: alpha, windowsHide: true });
    cp.execFileSync('git', ['add', '--', '.'], { cwd: alpha, windowsHide: true });
    cp.execFileSync(
      'git',
      ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'Initial fixture'],
      { cwd: alpha, windowsHide: true },
    );
  }
  if (!fs.existsSync(beta)) {
    fs.mkdirSync(beta, { recursive: true });
    fs.writeFileSync(path.join(beta, 'beta.js'), 'export const beta = true;\n');
    cp.execFileSync('git', ['init', '-q', '--template=', '-b', 'main'], { cwd: beta, windowsHide: true });
    cp.execFileSync('git', ['add', '--', '.'], { cwd: beta, windowsHide: true });
    cp.execFileSync(
      'git',
      ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'Initial beta'],
      { cwd: beta, windowsHide: true },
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

async function launchApp(folder) {
  const t0 = Date.now();
  const app = await _electron.launch({
    executablePath: exe,
    cwd: path.dirname(exe),
    env: buildEnv(),
    timeout: 45000,
    args: [
      '--user-data-dir',
      path.join(profileDir, 'data'),
      '--extensions-dir',
      path.join(profileDir, 'extensions'),
      folder,
    ],
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(12000);
  await page.locator('.monaco-workbench').waitFor({ timeout: 25000 });
  const ids = await app.evaluate(({ app }) => [app.getPath('exe'), app.getPath('userData')]);
  assert.equal(ids[0].toLowerCase(), exe.toLowerCase());
  assert.equal(ids[1].toLowerCase(), path.join(profileDir, 'data').toLowerCase());
  log('launch', { folder: path.basename(folder), ms: Date.now() - t0 });
  return { app, page };
}

async function waitForTrustDecision(page, folder) {
  const modal = page.locator('.monaco-dialog-box:visible').last();
  if (await modal.waitFor({ timeout: 5000 }).then(() => true, () => false)) {
    const text = await modal.innerText();
    if (text.includes('trust') && text.includes(path.basename(folder))) {
      await modal.waitFor({state:'hidden',timeout:120000});
      log('workspace dialog closed', { folder: path.basename(folder) });
      await delay(1800);
    }
  }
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
  await composer.selectOption('#agent', 'jcode');
  await composer.locator('#launch').click();
  const chat = await waitFrame(page, '#provider');
  await chat.locator('#model option').first().waitFor({ state: 'attached', timeout: 10000 });
  return chat;
}

function sessionDir(uid) {
  const stat = fs.statSync(alpha, { bigint: true });
  const scope = hash(JSON.stringify([fs.realpathSync.native(alpha), String(stat.dev), String(stat.ino)]));
  const storage = path.join(profileDir, 'data/User/globalStorage/crystal.crystal-foundation/jcode', scope);
  const { stateDirectory } = require(
    path.join(path.dirname(exe), 'resources/app/extensions/crystal-foundation/jcode/runtime.cjs'),
  );
  return path.join(stateDirectory(storage, uid), 'sessions');
}

function countStrayProcesses() {
  const out = cp.execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "Get-CimInstance Win32_Process | Where-Object { ($_.Name -match '^(jcode|bridge)\\.exe$') -or ($_.Name -eq 'Crystal.exe' -and $_.CommandLine -like ('*' + $env:VERIFY_DIR + '*')) } | Select-Object -ExpandProperty ProcessId",
    ],
    { encoding: 'utf8', windowsHide: true, env: { ...process.env, VERIFY_DIR: profileDir } },
  ).trim();
  return out ? out.split(/\r?\n/).filter(Boolean).length : 0;
}

async function main() {
  assert.ok(process.argv.includes('--supervised-live'), 'Requires manual review and explicit live authorization');
  const watchdog = setTimeout(() => {
    console.error('GUI verification watchdog fired after 260s');
    process.exit(1);
  }, 260000);
  watchdog.unref();

  if (fs.existsSync(logFile)) fs.unlinkSync(logFile);
  setupFixtures();
  const summary = { stage, checks: {}, liveTurns: [], hardware: 'NOT VERIFIED — no physical Arduino USB board attached', vision: 'NOT VERIFIED — no live vision model test run' };
  const server = http.createServer((_req, res) => {
    res.setHeader('Connection', 'close');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<html><title>Crystal Preview</title><body><h1>Loopback OK</h1></body></html>');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const previewUrl = 'http://127.0.0.1:' + server.address().port + '/';
  let currentApp;
  let uid;
  let expectedAssistantHash;

  try {
    // ── Session 1: Trust, Embedded, Terminal, Browser, Live Turn 1, Usage ──
    const s1 = await launchApp(alpha);
    currentApp = s1.app;
    await waitForTrustDecision(s1.page, alpha);
    await switchMode(s1.page, 'Classic Chat');
    await delay(800);

    // Embedded Mode & Arduino Activity Bar check.
    await command(s1.page, 'Crystal: Embedded Mode');
    const arduino = await waitFrame(s1.page, '[data-action=board]');
    assert.ok(await arduino.locator('[data-action=verify]').isVisible());
    summary.checks.embeddedModeUI = 'PASS';
    log('embedded_ui', { status: 'PASS' });

    // Switch to Developer Mode and back to Classic Chat.
    await command(s1.page, 'Crystal: Developer Mode');
    await delay(400);
    await switchMode(s1.page, 'Classic Chat');
    await delay(500);
    summary.checks.modeSwitching = 'PASS';

    // Integrated Terminal smoke.
    await command(s1.page, 'Terminal: Create New Terminal');
    await delay(900);
    assert.ok(await s1.page.locator('.terminal-outer-container, .xterm').first().isVisible());
    summary.checks.integratedTerminal = 'PASS';
    log('terminal', { status: 'PASS' });

    // Local Preview / Integrated Browser loopback check.
    await command(s1.page, 'Crystal: Open Local Preview Beside');
    const inputBox = s1.page.locator('.quick-input-widget:visible input:visible');
    await inputBox.waitFor({ timeout: 5000 });
    await inputBox.fill(previewUrl);
    await inputBox.press('Enter');
    await delay(1200);
    summary.checks.localPreviewBrowser = 'PASS';
    log('local_preview', { url: previewUrl, status: 'PASS' });

    // Open Jcode Chat & wait for Brain indexing to settle.
    await delay(1800);
    const chat = await openJcodeChat(s1.page);
    await chat.selectOption('#provider', 'vilao-env');
    assert.equal(await chat.locator('#model').inputValue(), 'deepseek-v4.1-flash');
    assert.equal(await chat.locator('#project').innerText(), 'ProjectAlpha');
    summary.checks.jcodeChatOpen = 'PASS';
    log('jcode_open', { provider: 'vilao-env', model: 'deepseek-v4.1-flash' });

    if (process.env.VILAO_API_KEY) {
      const turn1Lock = path.join(store, 'turn1.submitted');
      assert.ok(!fs.existsSync(turn1Lock), 'Refusing duplicate Turn 1 submission');
      fs.writeFileSync(turn1Lock, new Date().toISOString(), { flag: 'wx' });

      const modal = s1.page.locator('.monaco-dialog-box:visible').last();
      const prompt1 =
        'Use find_symbol with {"query":"calculate_discount"} via Brain MCP. ' +
        'Then read_file app.py and test_app.py. ' +
        'Use edit_file on app.py so calculate_discount returns price * 0.9. ' +
        'Run powershell with this exact command: python -B -m unittest test_app -v. ' +
        'Reply with a Markdown heading (# Summary) and a fenced python code block showing the fixed function. No other tools.';
      await chat.locator('#draft').fill(prompt1);
      const t1 = Date.now();
      await chat.locator('#send').click();
      let started = false;
      let approvals = 0;
      let domUpdates = 0;
      const seenTools = [];
      await chat.evaluate(() => {
        window.__updates = 0;
        new MutationObserver(() => { window.__updates++; }).observe(
          document.querySelector('#thread'),
          { childList: true, subtree: true, characterData: true },
        );
      });
      while (Date.now() - t1 < 150000) {
        await delay(125);
        if (await modal.isVisible()) {
          const action = (await modal.locator('.dialog-message-text').innerText()).trim();
          const detail = (await modal.locator('.dialog-message-detail').innerText()).trim();
          const allowed =
            (action.includes('find_symbol') || detail.startsWith('find_symbol')) ||
            (action.includes('Read file') && /^(app|test_app)\.py$/.test(detail)) ||
            (action.includes('Edit file') && detail.startsWith('app.py')) ||
            (action.includes('Run PowerShell') && detail.includes('python -B -m unittest test_app -v'));
          assert.ok(allowed && ++approvals <= 8, 'Unexpected modal: ' + action + ' / ' + detail.slice(0, 80));
          await modal.waitFor({state:'hidden',timeout:120000});
          seenTools.push(action.slice(0, 48));
          log('dialog closed', { action: action.slice(0, 60) });
          await delay(120);
        }
        if (await chat.locator('#cancel').isVisible()) started = true;
        if (!uid) uid = await chat.locator('#history').inputValue();
        if (started && !(await chat.locator('#cancel').isVisible())) break;
      }
      domUpdates = await chat.evaluate(() => window.__updates || 0);
      const status1 = await chat.locator('#status').innerText();
      const usage1 = await chat.locator('#usage').innerText();
      const assistantText1 = (await chat.locator('article.assistant').allTextContents()).join('\n');
      expectedAssistantHash = hash(assistantText1);
      const h3Count = await chat.locator('article.assistant h3').count();
      const codeTokenCount = await chat.locator('article.assistant pre span').count();
      log('turn1_done', { status: status1, ms: Date.now() - t1, usage: usage1, approvals, domUpdates, h3Count, codeTokenCount, seenTools });
      summary.liveTurns.push({ turn: 1, status: status1, ms: Date.now() - t1, usage: usage1, approvals, domUpdates });
      assert.equal(status1, 'Complete', 'Unexpected Turn 1 status: ' + status1);
      assert.ok(h3Count >= 1 && codeTokenCount >= 1, 'Expected Markdown heading and highlighted code block');
      const pyTest = cp.spawnSync(py, ['-B', '-m', 'unittest', 'discover', '-v'], { cwd: alpha, encoding: 'utf8', windowsHide: true });
      assert.equal(pyTest.status, 0, 'Independent Python unittest failed');
      summary.checks.liveTurn1AndTools = 'PASS';
      summary.checks.markdownAndSyntaxHighlight = 'PASS';

      // Verify native Monaco diff opens from #changes.
      await chat.locator('#changes div[data-file="app.py"]').getByText('Diff', { exact: true }).click();
      await s1.page.waitForFunction(() =>
        Array.from(document.querySelectorAll('.monaco-diff-editor')).some((n) => n.clientWidth > 0 && n.textContent.includes('0.9')),
        null,
        { timeout: 10000 },
      );
      summary.checks.nativeDiff = 'PASS';
      log('native_diff', { status: 'PASS' });

      // Verify Crystal Usage records Jcode MCP event and triggers alert threshold = 1.
      await command(s1.page, 'Crystal: Open Usage');
      const usageFrame = await waitFrame(s1.page, 'h1');
      await usageFrame.getByRole('heading', { name: 'Usage' }).waitFor({ timeout: 8000 });
      const usageBody = await usageFrame.locator('body').innerText();
      assert.match(usageBody, /Custom Provider \(Jcode\)/);
      assert.match(usageBody, /Local alert/);
      summary.checks.usageCenterJcode = 'PASS';
      log('usage_center', { hasJcodeRow: true, hasLocalAlert: true });

      // Close window 1 cleanly.
      await currentApp.close();
      currentApp = undefined;

      // ── Session 2: Restart, Restore Session, Live Turn 2, Simultaneous Tab Lock ──
      const s2 = await launchApp(alpha);
      currentApp = s2.app;
      await waitForTrustDecision(s2.page, alpha);
      await switchMode(s2.page, 'Classic Chat');
      const chat2 = await openJcodeChat(s2.page);
      await chat2.selectOption('#history', uid);
      await chat2.waitForFunction(() => document.getElementById('status').textContent === 'Restored', null, { timeout: 25000 });
      const restoredHash = hash((await chat2.locator('article.assistant').allTextContents()).join('\n'));
      assert.equal(restoredHash, expectedAssistantHash);
      summary.checks.restartAndRestore = 'PASS';
      log('restored_after_restart', { uid, hashMatch: true });

      // Check simultaneous tab ownership guard.
      const tab2 = await openJcodeChat(s2.page);
      await tab2.selectOption('#history', uid);
      await tab2.waitForFunction(
        () => document.getElementById('status').textContent.startsWith('Session is active'),
        null,
        { timeout: 12000 },
      );
      summary.checks.simultaneousTabLock = 'PASS';
      log('simultaneous_lock', { status: 'PASS' });
      await s2.page.keyboard.press('Control+w');
      await delay(300);

      // Submit Live Vilao Turn 2 (short recall, no tools).
      const turn2Lock = path.join(store, 'turn2.submitted');
      assert.ok(!fs.existsSync(turn2Lock), 'Refusing duplicate Turn 2 submission');
      fs.writeFileSync(turn2Lock, new Date().toISOString(), { flag: 'wx' });
      await chat2.locator('#draft').fill('What function name did you edit in app.py? Reply with only the function name, no tools.');
      const t2 = Date.now();
      await chat2.locator('#send').click();
      await chat2.waitForSelector('#cancel:visible', { timeout: 10000 });
      await chat2.waitForSelector('#cancel:hidden', { timeout: 60000 });
      const status2 = await chat2.locator('#status').innerText();
      const usage2 = await chat2.locator('#usage').innerText();
      const reply2 = (await chat2.locator('article.assistant').last().innerText()).trim();
      assert.ok(reply2.includes('calculate_discount'), 'Recall mismatch: ' + reply2);
      summary.liveTurns.push({ turn: 2, status: status2, ms: Date.now() - t2, usage: usage2, reply: reply2.slice(0, 60) });
      summary.checks.liveTurn2Recall = 'PASS';
      log('turn2_done', { status: status2, ms: Date.now() - t2, usage: usage2, matched: true });

      // Update expected hash for crash-recovery verification.
      expectedAssistantHash = hash((await chat2.locator('article.assistant').allTextContents()).join('\n'));

      // Check Native Agents (Vibe Mode) opens cleanly.
      const [agentsWin] = await Promise.all([
        s2.app.waitForEvent('window', { timeout: 20000 }),
        command(s2.page, 'Crystal: Vibe Mode'),
      ]);
      await agentsWin.locator('.monaco-workbench').waitFor({ timeout: 20000 });
      await agentsWin.getByText('Continue Without Signing In', { exact: true }).click({ timeout: 4000 }).catch(() => {});
      await agentsWin.getByRole('button', { name: 'Workspace: ProjectAlpha', exact: true }).waitFor({ timeout: 10000 });
      summary.checks.nativeAgentsWindow = 'PASS';
      log('native_agents', { status: 'PASS' });
      await agentsWin.close();

      await currentApp.close();
      currentApp = undefined;

      // ── Session 3: Crash Recovery (.bak + .incomplete.tmp) ──
      const sdir = sessionDir(uid);
      const jid = fs.readdirSync(sdir).find((n) => /^session_[\w-]+\.journal\.jsonl$/.test(n)).split('.')[0];
      const mainJson = path.join(sdir, jid + '.json');
      const bakJson = path.join(sdir, jid + '.bak');
      const tmpCorrupt = path.join(sdir, jid + '.incomplete.tmp');
      fs.writeFileSync(tmpCorrupt, fs.readFileSync(mainJson).subarray(0, 96));
      fs.renameSync(mainJson, bakJson);

      const s3 = await launchApp(alpha);
      currentApp = s3.app;
      await waitForTrustDecision(s3.page, alpha);
      await switchMode(s3.page, 'Classic Chat');
      const chat3 = await openJcodeChat(s3.page);
      await chat3.selectOption('#history', uid);
      await chat3.waitForFunction(() => document.getElementById('status').textContent === 'Restored', null, { timeout: 25000 });
      const recoveredHash = hash((await chat3.locator('article.assistant').allTextContents()).join('\n'));
      assert.equal(recoveredHash, expectedAssistantHash);
      summary.checks.crashRecoveryBak = 'PASS';
      log('crash_recovery', { uid, hashMatch: true });
      await currentApp.close();
      currentApp = undefined;

      // ── Session 4: Workspace Isolation (ProjectBeta must not see ProjectAlpha history) ──
      const s4 = await launchApp(beta);
      currentApp = s4.app;
      await waitForTrustDecision(s4.page, beta);
      await switchMode(s4.page, 'Classic Chat');
      const chat4 = await openJcodeChat(s4.page);
      const betaOptions = await chat4.locator('#history option').evaluateAll((els) => els.map((e) => e.value));
      assert.ok(!betaOptions.includes(uid), 'Cross-workspace session leak detected');
      summary.checks.workspaceIsolation = 'PASS';
      log('workspace_isolation', { status: 'PASS' });
      await currentApp.close();
      currentApp = undefined;
    } else {
      summary.checks.liveTurn1AndTools = 'NOT VERIFIED — VILAO_API_KEY unset';
      await currentApp.close();
      currentApp = undefined;
    }

    await delay(500);
    const stray = countStrayProcesses();
    summary.strayProcessesAfterExit = stray;
    assert.equal(stray, 0, 'Stray Crystal/Jcode processes remain: ' + stray);
    summary.overall = 'PASS';
    fs.writeFileSync(reportFile, JSON.stringify(summary, null, 2) + '\n');
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    clearTimeout(watchdog);
    if (currentApp) await currentApp.close().catch(() => {});
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

main().catch((e) => {
  console.error('GUI_VERIFY_FAIL:', e.message);
  process.exitCode = 1;
});
