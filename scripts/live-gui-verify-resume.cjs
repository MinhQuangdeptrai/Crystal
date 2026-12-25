'use strict';

const assert = require('node:assert/strict');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { _electron } = require('./playwright-support.cjs');
const { lab, command } = require('./m7-desktop.cjs');

const stage = process.argv[2] || 'c-40';
const exe = path.join(lab, 'package-' + stage, 'Crystal.exe');
const store = path.resolve('.crystal-local/gui-verify');
const profileDir = path.join(store, 'profile-' + stage);
const alpha = path.join(profileDir, 'ProjectAlpha');
const beta = path.join(profileDir, 'ProjectBeta');
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const reportFile = path.join(store, 'report.json');
const logFile = path.join(store, 'events.jsonl');

function log(step, details = {}) {
  const row = { at: new Date().toISOString(), stage, step, ...details };
  const line = JSON.stringify(row);
  if (process.env.VILAO_API_KEY && line.includes(process.env.VILAO_API_KEY)) throw Error('Secret leak blocked');
  fs.appendFileSync(logFile, line + '\n');
  console.log(line);
}

const py = cp.execFileSync('uv', ['python', 'find', '3.13', '--no-project', '--no-python-downloads'], {
  encoding: 'utf8',
  windowsHide: true,
}).trim();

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
  log('launch', { folder: path.basename(folder), ms: Date.now() - t0 });
  return { app, page };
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

async function waitForTrustDecision(page, folder) {
  const modal = page.locator('.monaco-dialog-box:visible').last();
  if (await modal.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    const text = await modal.innerText();
    if (text.includes('trust') && text.includes(path.basename(folder))) {
      await modal.waitFor({state:'hidden',timeout:120000});
      await delay(1500);
    }
  }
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

function countStray() {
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
    console.error('Resume verify watchdog fired');
    process.exit(1);
  }, 180000);
  watchdog.unref();

  const summary = {
    stage,
    checks: {},
    liveTurns: [],
    hardware: 'NOT VERIFIED — no physical Arduino USB board attached',
    vision: 'NOT VERIFIED — no live vision model test run',
  };
  let currentApp;
  try {
    // ── Session 2: Restore Turn 1, Simultaneous Tab Lock, Live Turn 2 Recall, Native Agents ──
    const s2 = await launchApp(alpha);
    currentApp = s2.app;
    await waitForTrustDecision(s2.page, alpha);
    await switchMode(s2.page, 'Classic Chat');
    const chat2 = await openJcodeChat(s2.page);
    const options = await chat2.locator('#history option').evaluateAll((els) => els.map((e) => e.value).filter(Boolean));
    assert.ok(options.length >= 1, 'Expected existing Turn 1 session in #history');
    const uid = options[0];
    await chat2.selectOption('#history', uid);
    await chat2.waitForFunction(() => document.getElementById('status').textContent === 'Restored', null, { timeout: 25000 });
    const restoredText = (await chat2.locator('article.assistant').allTextContents()).join('\n');
    assert.ok(restoredText.includes('calculate_discount') && restoredText.includes('0.9'), 'Restored response missing expected edit');
    summary.checks.restartAndRestore = 'PASS';
    log('restored_after_restart', { uid, len: restoredText.length, hash: hash(restoredText) });

    // Confirm settings persistence and retained Jcode usage across restart.
    await command(s2.page, 'Crystal: Open Usage');
    const usageFrame = await waitFrame(s2.page, 'h1');
    await usageFrame.getByRole('heading', { name: 'Usage' }).waitFor({ timeout: 8000 });
    await usageFrame.getByRole('button', { name: 'Show retained history' }).click();
    await delay(450);
    const usageFrame2 = await waitFrame(s2.page, 'td');
    const usageText = await usageFrame2.locator('body').innerText();
    assert.match(usageText, /Custom Provider \(Jcode\)/);
    summary.checks.settingsPersistence = 'PASS';
    log('settings_persisted', { status: 'PASS', retainedJcodeRow: true });
    await s2.page.keyboard.press('Control+w');
    await delay(300);

    // Check simultaneous tab ownership guard (click #new inside chat2 to open a distinct second tab).
    await chat2.locator('#new').click();
    let tab2;
    for (let i = 0; i < 65 && !tab2; i++) {
      for (const f of s2.page.frames()) {
        if (f === chat2) continue;
        if (await f.locator('#provider').first().isVisible().catch(() => false)) {
          tab2 = f;
          break;
        }
      }
      if (!tab2) await delay(200);
    }
    assert.ok(tab2, 'Expected a distinct second Jcode chat tab');
    await tab2.locator('#history option[value="' + uid + '"]').waitFor({ state: 'attached', timeout: 10000 });
    await tab2.selectOption('#history', uid);
    await tab2.waitForFunction(
      () => document.getElementById('status').textContent.startsWith('Session is active'),
      null,
      { timeout: 12000 },
    );
    summary.checks.simultaneousTabLock = 'PASS';
    log('simultaneous_lock', { status: 'PASS' });
    await s2.page.keyboard.press('Control+w');
    await delay(400);

    // Submit Live Vilao Turn 2 only once; if already submitted, verify persisted reply without resending.
    const turn2Lock = path.join(store, 'turn2.submitted');
    if (!fs.existsSync(turn2Lock) && process.env.VILAO_API_KEY) {
      fs.writeFileSync(turn2Lock, new Date().toISOString(), { flag: 'wx' });
      await chat2.locator('#draft').fill('What function name did you edit in app.py? Reply with only the function name, no tools.');
      const t2 = Date.now();
      await chat2.locator('#send').click();
      await chat2.locator('#cancel').waitFor({ state: 'visible', timeout: 10000 });
      await chat2.locator('#cancel').waitFor({ state: 'hidden', timeout: 60000 });
      const status2 = await chat2.locator('#status').innerText();
      const usage2 = await chat2.locator('#usage').innerText();
      const reply2 = (await chat2.locator('article.assistant').last().innerText()).trim();
      assert.ok(reply2.includes('calculate_discount'), 'Recall mismatch: ' + reply2);
      summary.liveTurns.push({ turn: 2, status: status2, ms: Date.now() - t2, usage: usage2, reply: reply2.slice(0, 60) });
      summary.checks.liveTurn2Recall = 'PASS';
      log('turn2_done', { status: status2, ms: Date.now() - t2, usage: usage2, matched: true });
    } else if (fs.existsSync(turn2Lock)) {
      const reply2 = (await chat2.locator('article.assistant').last().innerText()).trim();
      const msgCount = await chat2.locator('article.assistant').count();
      log('turn2_persisted_check', { msgCount, reply: reply2.slice(0, 80) });
      if (msgCount >= 2 && reply2.includes('calculate_discount')) summary.checks.liveTurn2Recall = 'PASS (persisted after prior single submit)';
    }
    const postTurn2Hash = hash((await chat2.locator('article.assistant').allTextContents()).join('\n'));

    // Check Native Agents (Vibe Mode) opens cleanly with ProjectAlpha + Jcode.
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
    assert.equal(recoveredHash, postTurn2Hash);
    summary.checks.crashRecoveryBak = 'PASS';
    log('crash_recovery', { uid, hashMatch: true });
    await currentApp.close();
    currentApp = undefined;

    // ── Session 4: Workspace Isolation (ProjectBeta) ──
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

    await delay(500);
    const stray = countStray();
    summary.strayProcessesAfterExit = stray;
    assert.equal(stray, 0, 'Stray processes remain: ' + stray);
    summary.overall = 'PASS';
    fs.writeFileSync(reportFile, JSON.stringify(summary, null, 2) + '\n');
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    clearTimeout(watchdog);
    if (currentApp) await currentApp.close().catch(() => {});
  }
}

main().catch((e) => {
  console.error('GUI_RESUME_FAIL:', e.message);
  process.exitCode = 1;
});
