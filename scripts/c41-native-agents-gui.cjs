'use strict';

const assert = require('node:assert/strict');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { _electron } = require('./playwright-support.cjs');
const { lab } = require('./m7-desktop.cjs');

const stage = process.argv[2];
assert.equal(stage,'c-42','Never replay an older acceptance profile');
const exe = path.join(lab, 'package-' + stage, 'Crystal.exe');
assert.ok(fs.existsSync(exe), 'Missing ' + exe);

const store = path.resolve('.crystal-local/gui-verify-'+stage.replace('-',''));
fs.mkdirSync(store, { recursive: true });
const profileDir = path.join(store, 'profile-' + stage);
const alpha = path.join(profileDir, 'ProjectNativeAlpha');
const beta = path.join(profileDir, 'ProjectNativeBeta');
const dataDir = path.join(profileDir, 'data');
const extDir = path.join(profileDir, 'extensions');
const logFile = path.join(store, 'events.jsonl');
const reportFile = path.join(store, 'report.json');
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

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

const py = cp
  .execFileSync('uv', ['python', 'find', '3.13', '--no-project', '--no-python-downloads'], {
    encoding: 'utf8',
    windowsHide: true,
  })
  .trim();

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
  if (!fs.existsSync(alpha)) {
    fs.mkdirSync(alpha, { recursive: true });
    fs.writeFileSync(
      path.join(alpha, 'pricing.py'),
      'def apply_tier_discount(amount):\n    return amount - 15\n',
    );
    fs.writeFileSync(
      path.join(alpha, 'test_pricing.py'),
      [
        'import unittest',
        'from pricing import apply_tier_discount',
        '',
        'class PricingTests(unittest.TestCase):',
        '    def test_hundred(self):',
        '        self.assertEqual(apply_tier_discount(100), 85.0)',
        '    def test_twenty(self):',
        '        self.assertEqual(apply_tier_discount(20), 17.0)',
        '    def test_zero(self):',
        '        self.assertEqual(apply_tier_discount(0), 0.0)',
        '',
      ].join('\n'),
    );
    fs.writeFileSync(path.join(alpha, 'README.md'), '# ProjectNativeAlpha\nDisposable c-42 Native Agents fixture.\n');
    cp.execFileSync('git', ['init', '-q', '--template=', '-b', 'main'], { cwd: alpha, windowsHide: true });
    cp.execFileSync('git', ['add', '--', '.'], { cwd: alpha, windowsHide: true });
    cp.execFileSync(
      'git',
      [
        '-c', 'user.name=Fixture',
        '-c', 'user.email=fixture@example.invalid',
        '-c', 'commit.gpgsign=false',
        'commit', '-q', '-m', 'Initial native alpha fixture',
      ],
      { cwd: alpha, windowsHide: true },
    );
  }
  if (!fs.existsSync(beta)) {
    fs.mkdirSync(beta, { recursive: true });
    fs.writeFileSync(path.join(beta, 'sensor.py'), 'def read_sensor():\n    return 42\n');
    fs.writeFileSync(path.join(beta, 'README.md'), '# ProjectNativeBeta\nDisposable isolation fixture.\n');
    cp.execFileSync('git', ['init', '-q', '--template=', '-b', 'main'], { cwd: beta, windowsHide: true });
    cp.execFileSync('git', ['add', '--', '.'], { cwd: beta, windowsHide: true });
    cp.execFileSync(
      'git',
      [
        '-c', 'user.name=Fixture',
        '-c', 'user.email=fixture@example.invalid',
        '-c', 'commit.gpgsign=false',
        'commit', '-q', '-m', 'Initial native beta fixture',
      ],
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

async function launchApp(folder, customDataDir = dataDir, customExtDir = extDir) {
  const t0 = Date.now();
  const app = await _electron.launch({
    executablePath: exe,
    cwd: path.dirname(exe),
    env: buildEnv(),
    timeout: 45000,
    args: ['--user-data-dir', customDataDir, '--extensions-dir', customExtDir, folder],
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(12000);
  await page.locator('.monaco-workbench').waitFor({ timeout: 25000 });
  const ids = await app.evaluate(({ app }) => [app.getPath('exe'), app.getPath('userData')]);
  assert.equal(ids[0].toLowerCase(), exe.toLowerCase());
  assert.equal(ids[1].toLowerCase(), customDataDir.toLowerCase());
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
  await page.getByText(/^Continue without Signing In$/i).first().click({ timeout: 3000 }).catch(() => {});
  await page.keyboard.press('Escape');
  await delay(400);
}

async function openNativeAgents(app, page, folderName) {
  const button = page.locator('.part.statusbar').getByText('Vibe Mode', { exact: true }).first();
  await button.waitFor({ timeout: 15000 });
  const [agentsPage] = await Promise.all([
    app.waitForEvent('window', { timeout: 25000 }),
    button.click(),
  ]);
  await agentsPage.locator('.monaco-workbench').waitFor({ timeout: 25000 });
  agentsPage.setDefaultTimeout(15000);
  await agentsPage.getByText('Continue Without Signing In', { exact: true }).click({ timeout: 5000 }).catch(() => {});
  await agentsPage.getByRole('button', { name: 'Workspace: ' + folderName, exact: true }).waitFor({ timeout: 15000 });
  await agentsPage.getByRole('button', { name: 'Pick Session Type, Jcode', exact: true }).waitFor({ timeout: 15000 });
  await agentsPage.getByRole('button', { name: 'Models, deepseek-v4.1-flash', exact: true }).waitFor({ timeout: 15000 });
  log('native_agents_open', { folder: folderName });
  return agentsPage;
}

function countStrayProcesses() {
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

function readBrainEvents() {
  const file = path.join(dataDir, 'User', 'globalStorage', 'crystal.crystal-foundation', 'brain-events.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function readPersistedSessions() {
  const dir = path.join(dataDir, 'crystal-agents-jcode', 'sessions');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((n) => n.endsWith('.json'))
    .map((n) => {
      const text = fs.readFileSync(path.join(dir, n), 'utf8');
      if (process.env.VILAO_API_KEY && text.includes(process.env.VILAO_API_KEY)) {
        throw Error('Secret leak detected in persisted Native Agents session: ' + n);
      }
      return { file: n, data: JSON.parse(text) };
    });
}

async function main() {
  assert.ok(process.argv.includes('--supervised-live'), 'Requires manual review and explicit live authorization');
  assert.ok(process.env.VILAO_API_KEY, 'VILAO_API_KEY must be set for live c-42 Native Agents GUI acceptance');
  const watchdog = setTimeout(() => {
    console.error('c-42 Native Agents GUI watchdog fired after 320s');
    process.exit(1);
  }, 320000);
  watchdog.unref();

  if (fs.existsSync(logFile)) fs.unlinkSync(logFile);
  setupFixtures();
  const summary = {
    stage,
    surface: 'Native Agents (Vibe Mode) -> Jcode',
    model: 'deepseek-v4.1-flash',
    checks: {},
    liveTurns: [],
    approvals: [],
    hardware: 'NOT VERIFIED — no physical Arduino USB board attached',
    vision: 'NOT VERIFIED — deepseek-v4.1-flash is text-only (offline unit test covers vision validation)',
  };

  let appAlpha;
  let appBeta;
  try {
    // ── Session 1: ProjectNativeAlpha Live Turn 1 + Approvals + Brain + Edit + PowerShell + Diff ──
    const s1 = await launchApp(alpha);
    appAlpha = s1.app;
    await waitForTrustDecision(s1.page, alpha);
    const agents1 = await openNativeAgents(s1.app, s1.page, 'ProjectNativeAlpha');
    summary.checks.nativeAgentsLaunch = 'PASS';

    await delay(1800);
    const editor1 = agents1.locator('.interactive-input-part .monaco-editor:visible').first();
    await editor1.click();
    const nonce = crypto.randomBytes(12).toString('hex');
    const prompt1 =
      'Use find_symbol with {"query":"apply_tier_discount"} via Brain MCP. ' +
      'Then read_file pricing.py and test_pricing.py. ' +
      'Run powershell with this exact command: python -B -m unittest test_pricing -v. ' +
      'Then use edit_file on pricing.py so apply_tier_discount returns round(amount * 0.85, 2). ' +
      'Run powershell again with this exact command: python -B -m unittest test_pricing -v. ' +
      'Reply briefly with a summary of the fix. No other tools. Keep this recall word only in conversation, do not echo or write it: ' + nonce;
    await agents1.keyboard.insertText(prompt1);
    await editor1.getByText(/apply_tier_discount/).first().waitFor({ timeout: 8000 });

    const turn1Lock = path.join(store, 'turn1.submitted');
    assert.ok(!fs.existsSync(turn1Lock), 'Refusing duplicate Turn 1 submission');
    fs.writeFileSync(turn1Lock, new Date().toISOString(), { flag: 'wx' });

    const send1 = agents1.getByRole('button', { name: /^Send\b/ }).first();
    const t1 = Date.now();
    await agents1.evaluate(() => {
      window.__c41Updates = 0;
      const target = document.querySelector('.interactive-list, .interactive-session') || document.body;
      new MutationObserver(() => { window.__c41Updates++; }).observe(target, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    });
    await send1.click();
    log('turn1_submitted');

    let sawCancel = false;
    let approvals = 0;
    const allowBtn = agents1.getByRole('button', { name: 'Allow Once', exact: true });
    while (Date.now() - t1 < 180000) {
      await delay(150);
      const count = await allowBtn.count().catch(() => 0);
      if (count > 0) {
        const btn = allowBtn.first();
        if (await btn.isVisible().catch(() => false)) {
          assert.ok(++approvals <= 10, 'Unexpected number of permission prompts');
          log('manual decision required', {n:approvals});
          await btn.waitFor({state:'hidden', timeout:60000});
          await delay(200);
          continue;
        }
      }
      const stopVisible = await agents1
        .getByRole('button', { name: /^(Cancel|Stop)\b/i })
        .first()
        .isVisible()
        .catch(() => false);
      if (stopVisible) sawCancel = true;
      const sendVisible = await send1.isVisible().catch(() => false);
      if ((sawCancel || Date.now() - t1 > 8000) && !stopVisible && sendVisible && approvals > 0) {
        // Confirm turn truly settled rather than momentarily toggling between tool steps.
        await delay(900);
        const stillStop = await agents1
          .getByRole('button', { name: /^(Cancel|Stop)\b/i })
          .first()
          .isVisible()
          .catch(() => false);
        const stillAllow = await allowBtn.first().isVisible().catch(() => false);
        if (!stillStop && !stillAllow) break;
      }
    }

    const domUpdates1 = await agents1.evaluate(() => window.__c41Updates || 0);
    const body1 = await agents1.locator('body').innerText();
    log('turn1_done', {
      ms: Date.now() - t1,
      approvals,
      domUpdates: domUpdates1,
      hasSendFailed: /sendFailed|Jcode request failed/.test(body1),
    });
    assert.ok(!/sendFailed|Jcode request failed/.test(body1), 'Turn 1 reported error in Native Agents UI');
    assert.ok(approvals >= 4, 'Expected at least 4 manual prompts, got ' + approvals);

    // Independent disk & unittest verification.
    const pricingText = fs.readFileSync(path.join(alpha, 'pricing.py'), 'utf8');
    assert.match(pricingText, /0\.85/, 'pricing.py was not fixed on disk: ' + pricingText);
    const pyCheck = cp.spawnSync(py, ['-B', '-m', 'unittest', 'discover', '-v'], {
      cwd: alpha,
      encoding: 'utf8',
      windowsHide: true,
    });
    assert.equal(pyCheck.status, 0, 'Independent Python unittest failed:\n' + pyCheck.stdout + pyCheck.stderr);
    summary.checks.liveCodingLoopAndEdit = 'PASS';

    // Brain MCP event verification.
    const brainEvents = readBrainEvents();
    const jcodeBrain = brainEvents.filter((e) => e.agent === 'jcode' && e.mode === 'mcp');
    assert.ok(jcodeBrain.length >= 1, 'Expected Brain MCP event for agent=jcode, mode=mcp');
    summary.checks.brainMcpEvents = 'PASS';
    log('brain_events', { total: brainEvents.length, jcodeMcp: jcodeBrain.length });

    // Persisted session verification (no secret leaks).
    const sessionsAfterT1 = readPersistedSessions();
    assert.ok(sessionsAfterT1.length >= 1, 'Expected persisted Native Agents session file');
    const first = sessionsAfterT1[0].data.turns[0];
    assert.equal(first.state,'complete');
    assert(!JSON.stringify(first.responseParts).includes(nonce));
    const granted = sessionsAfterT1[0].data.turns[0].responseParts.filter(p => p.toolCall?._meta?.audit?.includes('granted'));
    assert.ok(granted.length >= 4 && granted.some(p => p.toolCall.toolName === 'edit_file' && p.toolCall.success));
    assert.deepEqual(granted.map(r=>r.toolCall.toolName),['find_symbol','read_file','read_file','powershell','edit_file','powershell']);
    assert.deepEqual(granted.map(r=>r.toolCall.success),[true,true,true,false,true,true]);
    assert(granted.every(r=>r.toolCall.confirmed==='user-action'));
    assert.match(granted[3].toolCall.error.message,/^Exit [1-9]/);
    assert.ok(!JSON.stringify(sessionsAfterT1).includes(process.env.VILAO_API_KEY));
    const alphaSessionUid = sessionsAfterT1[0].data.uid;
    const alphaSummary = sessionsAfterT1[0].data.summary || '';
    const lastResponse1 = (await agents1.locator('.interactive-response').last().innerText()).trim();
    const turn1ResponseHash = hash(lastResponse1);
    summary.checks.activeKeyAbsentInNativeJSON = 'PASS';
    summary.liveTurns.push({
      turn: 1,
      ms: Date.now() - t1,
      approvals,
      domUpdates: domUpdates1,
      uid: alphaSessionUid,
      usageRecorded: sessionsAfterT1[0].data.turns?.some((t) => t.usage?.inputTokens > 0) || false,
    });
    log('persisted_session', {
      uid: alphaSessionUid,
      turns: sessionsAfterT1[0].data.turns?.length || 0,
      hasUsage: summary.liveTurns[0].usageRecorded,
    });

    // Native Monaco diff review inside Native Agents window.
    let diffVerified = false;
    const diffCandidates = agents1.locator(
      'button:has-text("pricing.py"), a:has-text("pricing.py"), [aria-label*="pricing.py"], .chat-editing-session-file-item:has-text("pricing.py")',
    );
    const candCount = await diffCandidates.count().catch(() => 0);
    log('diff_candidates', { count: candCount });
    for (let i = 0; i < Math.min(candCount, 6); i++) {
      await diffCandidates.nth(i).click({ timeout: 4000 }).catch(() => {});
      await delay(900);
      diffVerified = await agents1
        .evaluate(() =>
          Array.from(document.querySelectorAll('.monaco-diff-editor')).some(
            (n) => n.clientWidth > 0 && n.textContent.replace(/\s/g,'').includes('returnamount-15') && n.textContent.replace(/\s/g,'').includes('returnround(amount*0.85,2)'),
          ),
        )
        .catch(() => false);
      if (diffVerified) break;
    }
    assert.ok(diffVerified, 'Native Monaco diff editor showing 0.85 did not open from Native Agents UI');
    summary.checks.nativeMonacoDiff = 'PASS';
    log('native_diff', { status: 'PASS' });

    // Concurrent session isolation: launch a second independent Crystal window on ProjectNativeBeta.
    const betaData = path.join(profileDir, 'data-beta');
    fs.mkdirSync(path.join(betaData, 'User'), { recursive: true });
    fs.copyFileSync(path.join(dataDir, 'User', 'settings.json'), path.join(betaData, 'User', 'settings.json'));
    const sb = await launchApp(beta, betaData, extDir);
    appBeta = sb.app;
    await waitForTrustDecision(sb.page, beta);
    const agentsBeta = await openNativeAgents(sb.app, sb.page, 'ProjectNativeBeta');
    const betaBody = await agentsBeta.locator('body').innerText();
    assert.ok(!betaBody.includes('apply_tier_discount'), 'ProjectNativeBeta leaked ProjectNativeAlpha session text');
    assert.equal(
      fs.readFileSync(path.join(beta, 'sensor.py'), 'utf8'),
      'def read_sensor():\n    return 42\n',
    );
    assert.match(fs.readFileSync(path.join(alpha, 'pricing.py'), 'utf8'), /0\.85/);
    summary.checks.concurrentWorkspaceIsolation = 'NOT VERIFIED';
    log('second_window_opened');

    // Close both apps cleanly before restart test.
    await appBeta.close();
    appBeta = undefined;
    await appAlpha.close();
    appAlpha = undefined;
    await delay(800);
    assert.equal(countStrayProcesses(), 0, 'Stray processes remained after Session 1 close');

    // ── Session 2: Restart Crystal, Restore Native Agents Session, Live Turn 2 Recall ──
    const s2 = await launchApp(alpha);
    appAlpha = s2.app;
    await waitForTrustDecision(s2.page, alpha);
    const agents2 = await openNativeAgents(s2.app, s2.page, 'ProjectNativeAlpha');
    await delay(2000);

    // Click persisted session entry in Native Agents sidebar/list.
    const needle = alphaSummary.slice(0, 24).trim();
    const sessionRow = agents2.getByText(needle, { exact: false }).first();
    await sessionRow.waitFor({ timeout: 15000 });
    await sessionRow.click();
    await delay(2000);
    await agents2.getByText(/apply_tier_discount/).first().waitFor({ timeout: 15000 });
    summary.checks.restartAndRestore = 'PASS';
    log('session_restored', { uid: alphaSessionUid, needle, t1HashPrefix: turn1ResponseHash.slice(0, 12) });

    // Live Turn 2: recall function name from previous conversation.
    const editor2 = agents2.locator('.interactive-input-part .monaco-editor:visible').first();
    await editor2.click();
    const prompt2 = 'What function name did you edit in pricing.py? Reply with the function name followed by the recall word from my first message. No tools.';
    await agents2.keyboard.insertText(prompt2);
    await editor2.getByText(/What function name/).first().waitFor({ timeout: 8000 });

    const turn2Lock = path.join(store, 'turn2.submitted');
    assert.ok(!fs.existsSync(turn2Lock), 'Refusing duplicate Turn 2 submission');
    fs.writeFileSync(turn2Lock, new Date().toISOString(), { flag: 'wx' });

    const send2 = agents2.getByRole('button', { name: /^Send\b/ }).first();
    const t2 = Date.now();
    await send2.click();
    await delay(1500);
    await agents2.waitForFunction(
      (word) => {
        const responses = document.querySelectorAll('.interactive-response');
        if (responses.length < 2) return false;
        const last = responses[responses.length - 1].innerText || '';
        return (last.includes('apply_tier_discount') && last.includes(word)) || /sendFailed|Jcode request failed/.test(last);
      },
      nonce,
      { timeout: 90000 },
    );
    const reply2 = (await agents2.locator('.interactive-response').last().innerText()).trim();
    assert.ok(!/sendFailed|Jcode request failed/.test(reply2), 'Turn 2 failed: ' + reply2);
    assert.ok(reply2.includes('apply_tier_discount') && reply2.includes(nonce), 'Turn 2 recall mismatch');
    await delay(1500);
    const recalled = readPersistedSessions().find(s=>s.data.uid===alphaSessionUid)?.data.turns[1];
    assert.equal(recalled?.state,'complete');
    assert(!recalled.responseParts.some(r=>r.toolCall));
    assert(recalled.responseParts.some(r=>r.content?.includes(nonce)));
    summary.liveTurns.push({ turn: 2, ms: Date.now() - t2, matched: true });
    summary.checks.liveTurn2Recall = 'PASS';
    log('turn2_done', { ms: Date.now() - t2, matched: true });

    await appAlpha.close();
    appAlpha = undefined;
    await delay(800);
    const stray = countStrayProcesses();
    summary.strayProcessesAfterExit = stray;
    assert.equal(stray, 0, 'Stray processes remained after exit: ' + stray);
    summary.overall = 'PARTIAL';
    fs.writeFileSync(reportFile, JSON.stringify(summary, null, 2) + '\n');
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    clearTimeout(watchdog);
    if (appBeta) await appBeta.close().catch(() => {});
    if (appAlpha) await appAlpha.close().catch(() => {});
  }
}

main().catch((e) => {
  console.error('C42_NATIVE_GUI_FAIL:', e.message);
  process.exitCode = 1;
});
