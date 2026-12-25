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
const store = path.resolve('.crystal-local/gui-verify-'+stage.replace('-',''));
const profileDir = path.join(store, 'profile-' + stage);
const alpha = path.join(profileDir, 'ProjectNativeAlpha');
const beta = path.join(profileDir, 'ProjectNativeBeta');
const dataDir = path.join(profileDir, 'data');
const extDir = path.join(profileDir, 'extensions');
const logFile = path.join(store, 'events.jsonl');
const reportFile = path.join(store, 'report.json');
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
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
    throw Error('Blocked credential leak in GUI log');
  }
  fs.appendFileSync(logFile, line + '\n');
  console.log(line);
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

async function launchApp(folder, customDataDir = dataDir) {
  const t0 = Date.now();
  const app = await _electron.launch({
    executablePath: exe,
    cwd: path.dirname(exe),
    env: buildEnv(),
    timeout: 45000,
    args: ['--user-data-dir', customDataDir, '--extensions-dir', extDir, folder],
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
  if (await modal.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    const text = await modal.innerText();
    if (text.includes('trust') && text.includes(path.basename(folder))) {
      await modal.waitFor({state:'hidden',timeout:120000});
      await delay(1500);
    }
  }
  await page.getByText(/^Continue without Signing In$/i).first().click({ timeout: 3000 }).catch(() => {});
  await page.keyboard.press('Escape');
  await delay(300);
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
  await agentsPage.getByText('Continue Without Signing In', { exact: true }).click({ timeout: 4000 }).catch(() => {});
  await agentsPage.getByRole('button', { name: 'Workspace: ' + folderName, exact: true }).waitFor({ timeout: 15000 }).catch(() => {});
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

async function main() {
  assert.ok(process.argv.includes('--supervised-live'), 'Requires manual review and explicit live authorization');
  assert.ok(process.env.VILAO_API_KEY, 'VILAO_API_KEY must be set');
  assert.ok(fs.existsSync(path.join(store, 'turn1.submitted')), 'Turn 1 must already exist');

  // Verify persisted Turn 1 evidence on disk first (zero API calls).
  const pricingText = fs.readFileSync(path.join(alpha, 'pricing.py'), 'utf8');
  assert.match(pricingText, /0\.85/);
  const pyCheck = cp.spawnSync(py, ['-B', '-m', 'unittest', 'discover', '-v'], {
    cwd: alpha,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(pyCheck.status, 0);

  const brainFile = path.join(dataDir, 'User', 'globalStorage', 'crystal.crystal-foundation', 'brain-events.jsonl');
  const brainEvents = fs.readFileSync(brainFile, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
  const jcodeBrain = brainEvents.filter((e) => e.agent === 'jcode' && e.mode === 'mcp');
  assert.ok(jcodeBrain.length >= 1);

  const sessionsDir = path.join(dataDir, 'crystal-agents-jcode', 'sessions');
  const sessionFiles = fs.readdirSync(sessionsDir).filter((n) => n.endsWith('.json'));
  assert.ok(sessionFiles.length >= 1);
  const rawSession = fs.readFileSync(path.join(sessionsDir, sessionFiles[0]), 'utf8');
  assert.ok(!rawSession.includes(process.env.VILAO_API_KEY), 'Secret leak in persisted session');
  const persisted = JSON.parse(rawSession);
  const nonce = persisted.turns[0].message.text.match(/([a-f0-9]{24})$/)?.[1];
  assert.ok(nonce && !JSON.stringify(persisted.turns[0].responseParts).includes(nonce));
  assert.equal(persisted.turns[0].state,'complete');

  const watchdog = setTimeout(() => {
    console.error('c-42 resume GUI watchdog fired after 200s');
    process.exit(1);
  }, 200000);
  watchdog.unref();

  let appAlpha;
  let appBeta;
  const summary = {
    stage,
    surface: 'Native Agents (Vibe Mode) -> Jcode',
    model: 'deepseek-v4.1-flash',
    uid: persisted.uid,
    engineId: persisted.engineId,
    turn1Usage: persisted.turns?.[0]?.usage,
    turn1DurationMs: persisted.turns?.[0]?.duration,
    turn1Tools: persisted.turns?.[0]?.responseParts
      ?.filter((p) => p.kind === 'toolCall')
      .map((p) => ({ id: p.toolCall.toolCallId, name: p.toolCall.toolName, ok: p.toolCall.success, confirmed: p.toolCall.confirmed })),
    brainMcpEvents: jcodeBrain.length,
    checks: {
      priorRun: 'NOT VERIFIED',
      tokenUsageAccounting: 'NOT VERIFIED',
    },
    hardware: 'NOT VERIFIED — no physical Arduino USB board attached',
    vision: 'NOT VERIFIED — deepseek-v4.1-flash is text-only (offline unit test covers vision validation)',
  };

  try {
    // ── Relaunch Alpha, Restore Persisted Native Agents Session, Verify Native Monaco Diff ──
    const s1 = await launchApp(alpha);
    appAlpha = s1.app;
    await waitForTrustDecision(s1.page, alpha);
    const ag = await openNativeAgents(s1.app, s1.page, 'ProjectNativeAlpha');
    await delay(2500);

    const row = ag.getByText(/Use find_symbol with/i).first();
    await row.waitFor({ timeout: 15000 });
    await row.click();
    await delay(2000);
    await ag.getByText(/Fixed apply_tier_discount/i).first().waitFor({ timeout: 15000 });
    const restoredText = await ag.locator('.interactive-response').first().innerText();
    const restoredHash = hash(restoredText);
    summary.checks.restartAndRestore = 'PASS';
    log('session_restored', { uid: persisted.uid, restoredHashPrefix: restoredHash.slice(0, 12) });

    // ── Live Turn 2: Recall function name from restored Turn 1 conversation ──
    await ag.bringToFront();
    await delay(400);
    const editor2 = ag.locator('.interactive-input-part .monaco-editor:visible').first();
    await editor2.locator('.view-lines').first().click({ timeout: 8000 });
    await delay(200);
    const prompt2 = 'What function name did you edit in pricing.py? Reply with the function name followed by the recall word from my first message. No tools.';
    await ag.keyboard.insertText(prompt2);
    await ag.waitForFunction(
      () => {
        const parts = Array.from(document.querySelectorAll('.interactive-input-part .monaco-editor'));
        return parts.some((el) => (el.textContent || '').includes('pricing.py'));
      },
      null,
      { timeout: 8000 },
    );

    const turn2Lock = path.join(store, 'turn2.submitted');
    assert.ok(!fs.existsSync(turn2Lock), 'Refusing duplicate Turn 2 submission');
    fs.writeFileSync(turn2Lock, new Date().toISOString(), { flag: 'wx' });

    const send2 = ag.getByRole('button', { name: /^Send\b/ }).first();
    const t2 = Date.now();
    await send2.click();
    log('turn2_submitted');
    await ag.waitForFunction(
      (word) => {
        const responses = document.querySelectorAll('.interactive-response');
        if (responses.length < 2) return false;
        const last = responses[responses.length - 1].innerText || '';
        return (last.includes('apply_tier_discount') && last.includes(word)) || /sendFailed|Jcode request failed/.test(last);
      },
      nonce,
      { timeout: 90000 },
    );
    await delay(1000);
    const reply2 = (await ag.locator('.interactive-response').last().innerText()).trim();
    assert.ok(!/sendFailed|Jcode request failed/.test(reply2), 'Turn 2 failed: ' + reply2);
    assert.ok(reply2.includes('apply_tier_discount') && reply2.includes(nonce), 'Turn 2 recall mismatch');
    await delay(1500);
    summary.turn2DurationMs = Date.now() - t2;
    summary.turn2ReplyHash = hash(reply2);
    const updatedSession = JSON.parse(fs.readFileSync(path.join(sessionsDir, sessionFiles[0]), 'utf8'));
    assert.equal(updatedSession.uid,persisted.uid);
    assert.equal(updatedSession.turns[1]?.state,'complete');
    assert(!updatedSession.turns[1].responseParts.some(r=>r.toolCall));
    assert(updatedSession.turns[1].responseParts.some(r=>r.content?.includes(nonce)));
    summary.turn2Usage = updatedSession.turns?.[1]?.usage;
    summary.checks.liveTurn2Recall = 'PASS';
    log('turn2_done', { ms: summary.turn2DurationMs, matched: true, hasUsage: !!summary.turn2Usage });

    // Open Changes pane via Ctrl+Shift+G (native keybinding) or visible Edited pricing.py button.
    const changesBtn = ag.locator('a[aria-label^="Changes"]:visible').first();
    if (await changesBtn.isVisible().catch(() => false)) {
      await changesBtn.click();
    } else {
      await ag.keyboard.press('Control+Shift+G');
    }
    await delay(1400);
    // Click pricing.py inside the Changes pane (monaco-list-row).
    const pricingRows = ag.locator('.monaco-list-row:visible').filter({ hasText: 'pricing.py' });
    const prCount = await pricingRows.count();
    let diffVerified = false;
    let diffMode = '';
    for (let i = 0; i < prCount; i++) {
      await pricingRows.nth(i).click({ timeout: 4000 }).catch(() => {});
      await delay(900);
      diffVerified = await ag
        .evaluate(() =>
          Array.from(document.querySelectorAll('.monaco-diff-editor')).some(
            (n) => n.clientWidth > 0 && n.textContent.replace(/\s/g,'').includes('returnamount-15') && n.textContent.replace(/\s/g,'').includes('returnround(amount*0.85,2)'),
          ),
        )
        .catch(() => false);
      if (diffVerified) {
        diffMode = 'changes-pane-monaco-diff';
        break;
      }
    }
    if (!diffVerified) {
      // Fallback: expand the Edited pricing.py step summary and click its file link.
      const editedBtn = ag.locator('a[aria-label^="Edited pricing.py"]:visible, button:has-text("Edited pricing.py"):visible').first();
      if (await editedBtn.isVisible().catch(() => false)) {
        await editedBtn.click();
        await delay(900);
        const fileLink = ag.locator('.interactive-response').getByText('pricing.py', { exact: false });
        const fc = await fileLink.count();
        for (let i = 0; i < fc; i++) {
          await fileLink.nth(i).click({ timeout: 3000 }).catch(() => {});
          await delay(900);
          diffVerified = await ag
            .evaluate(() =>
              Array.from(document.querySelectorAll('.monaco-diff-editor')).some(
                (n) => n.clientWidth > 0 && n.textContent.replace(/\s/g,'').includes('returnamount-15') && n.textContent.replace(/\s/g,'').includes('returnround(amount*0.85,2)'),
              ),
            )
            .catch(() => false);
          if (diffVerified) {
            diffMode = 'inline-step-monaco-diff';
            break;
          }
        }
      }
    }
    if (!diffVerified) {
      const diag = await ag.evaluate(() => ({
        diffEditors: document.querySelectorAll('.monaco-diff-editor').length,
        diffTexts: Array.from(document.querySelectorAll('.monaco-diff-editor')).map((n) => ({ w: n.clientWidth, t: (n.textContent || '').slice(0, 120) })),
        changeRows: Array.from(document.querySelectorAll('.monaco-list-row')).map((n) => (n.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 20),
      }));
      log('diff_diag', diag);
    }
    assert.ok(diffVerified, 'Native Monaco diff editor showing 0.85 did not open');
    summary.checks.nativeMonacoDiff = 'PASS';
    summary.nativeDiffMode = diffMode;
    log('native_diff', { status: 'PASS', mode: diffMode });

    // ── Concurrent Workspace Isolation: open Beta in a second independent window ──
    const betaData = path.join(profileDir, 'data-beta');
    fs.mkdirSync(path.join(betaData, 'User'), { recursive: true });
    fs.copyFileSync(path.join(dataDir, 'User', 'settings.json'), path.join(betaData, 'User', 'settings.json'));
    const sb = await launchApp(beta, betaData);
    appBeta = sb.app;
    await waitForTrustDecision(sb.page, beta);
    const agBeta = await openNativeAgents(sb.app, sb.page, 'ProjectNativeBeta');
    await delay(1500);
    const betaBody = await agBeta.locator('body').innerText();
    assert.ok(!betaBody.includes('apply_tier_discount'), 'ProjectNativeBeta leaked ProjectNativeAlpha session');
    assert.equal(fs.readFileSync(path.join(beta, 'sensor.py'), 'utf8'), 'def read_sensor():\n    return 42\n');
    assert.match(fs.readFileSync(path.join(alpha, 'pricing.py'), 'utf8'), /0\.85/);
    summary.checks.concurrentWorkspaceIsolation = 'NOT VERIFIED';
    log('second_window_opened');
    await appBeta.close();
    appBeta = undefined;

    await appAlpha.close();
    appAlpha = undefined;
    await delay(800);
    const stray = countStrayProcesses();
    summary.strayProcessesAfterExit = stray;
    assert.equal(stray, 0, 'Stray processes remained: ' + stray);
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
  console.error('C42_NATIVE_RESUME_FAIL:', e.message);
  process.exitCode = 1;
});
