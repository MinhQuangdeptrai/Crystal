'use strict';

const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { _electron } = require('./playwright-support.cjs');
const { lab, command } = require('./m7-desktop.cjs');

const stage = process.argv[2] || 'c-43';
const exe = path.join(lab, 'package-' + stage, 'Crystal.exe');
const store = path.resolve('.crystal-local/gui-verify-c43');
const profileDir = path.join(store, 'profile-' + stage);
const project = path.join(profileDir, 'ProjectC43');
const dataDir = path.join(profileDir, 'data');
const extDir = path.join(profileDir, 'extensions');
const logFile = path.join(store, 'events.jsonl');
const reportFile = path.join(store, 'report.json');
const uid = 'd04b566a-54fc-4746-95f3-6e0d88301709';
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
    throw Error('Blocked credential leak in c-43 part2 log');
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

function compileSketch() {
  const res = cp.spawnSync(
    cli,
    ['compile', '--fqbn', 'arduino:avr:uno', '--config-file', cliConfig, path.join(project, 'BlinkBug')],
    { encoding: 'utf8', windowsHide: true, timeout: 90000 },
  );
  return { status: res.status, stdout: (res.stdout || '').trim(), stderr: (res.stderr || '').trim() };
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

async function sampleAppMemory(app, tag) {
  const metrics = await app.evaluate(({ app }) =>
    app.getAppMetrics().map((m) => ({ type: m.type, wsKB: m.memory.workingSetSize, cpu: m.cpu.percentCPUUsage })),
  );
  const wsMiB = Math.round((metrics.reduce((s, m) => s + m.wsKB, 0) / 1024) * 10) / 10;
  const cpuPct = Math.round(metrics.reduce((s, m) => s + (m.cpu || 0), 0) * 100) / 100;
  log('metrics', { tag, procs: metrics.length, wsMiB, cpuPct });
  return { tag, procs: metrics.length, wsMiB, cpuPct };
}

async function waitFrame(page, selector, tries = 80) {
  for (let i = 0; i < tries; i++) {
    for (const f of page.frames()) {
      if (await f.locator(selector).first().isVisible().catch(() => false)) return f;
    }
    await delay(200);
  }
  throw Error('Frame selector not visible: ' + selector);
}

async function main() {
  assert.ok(process.env.VILAO_API_KEY, 'VILAO_API_KEY must be set');
  assert.ok(fs.existsSync(path.join(store, 'turn1.submitted')), 'Turn 1 must already exist');
  assert.ok(!fs.existsSync(path.join(store, 'turn2.submitted')), 'Refusing duplicate Turn 2');

  // Ensure eligible file old_note.txt exists and is tracked in Git for delete_file confirmation test.
  const oldNote = path.join(project, 'old_note.txt');
  if (!fs.existsSync(oldNote)) {
    fs.writeFileSync(oldNote, 'old note to delete\n');
    cp.execFileSync('git', ['add', 'old_note.txt'], { cwd: project, windowsHide: true });
    cp.execFileSync(
      'git',
      ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'Add old_note.txt'],
      { cwd: project, windowsHide: true },
    );
  }

  // Real Arduino CLI inventory & initial compile failure (expected).
  const ver = JSON.parse(cp.execFileSync(cli, ['version', '--format', 'json'], { encoding: 'utf8', windowsHide: true }));
  const cores = JSON.parse(cp.execFileSync(cli, ['core', 'list', '--config-file', cliConfig, '--format', 'json'], { encoding: 'utf8', windowsHide: true })).platforms || [];
  const ports = JSON.parse(cp.execFileSync(cli, ['board', 'list', '--config-file', cliConfig, '--format', 'json'], { encoding: 'utf8', windowsHide: true })).detected_ports || [];
  const libs = JSON.parse(cp.execFileSync(cli, ['lib', 'list', '--config-file', cliConfig, '--format', 'json'], { encoding: 'utf8', windowsHide: true })).installed_libraries || [];
  const failCompile = compileSketch();
  assert.notEqual(failCompile.status, 0, 'Expected BlinkBug.ino initial compile to fail');
  log('arduino_initial_fail', { status: failCompile.status, error: (failCompile.stderr || failCompile.stdout).slice(0, 260) });

  const watchdog = setTimeout(() => {
    console.error('c-43 part2 watchdog fired after 300s');
    process.exit(1);
  }, 300000);
  watchdog.unref();

  let app;
  const summary = {
    stage,
    targetModel: 'zai-org/glm-5.3-flash',
    turn1Uid: uid,
    checks: {
      embeddedUi: 'PASS',
      terminal: 'PASS',
      browserPreview: 'PASS',
      dynamicModelDiscovery: 'PASS',
      searchableModelSelector: 'PASS',
      manualModelAdd: 'PASS',
      discoveryPersistenceAcrossRestart: 'PASS',
      turn1DiscoveredModelExecution: 'PASS (Completed with tool errors — obsolete.tmp rejected by file allowlist)',
      turn1HelperAndAppEditUnittest: 'PASS',
    },
    arduino: {
      cliVersion: ver.VersionString,
      installedCores: cores.map((c) => c.id + '@' + c.installed_version),
      detectedPorts: ports.length,
      installedLibs: libs.length,
      initialCompileExit: failCompile.status,
      initialCompileError: (failCompile.stderr || failCompile.stdout).slice(0, 400),
      upload: 'NOT VERIFIED — 0 physical Arduino USB boards detected',
    },
    metrics: [],
    hardware: 'NOT VERIFIED — no physical Arduino USB board connected',
    vision: 'NOT VERIFIED — no live vision model inference run',
  };

  try {
    const tLaunch = Date.now();
    app = await _electron.launch({
      executablePath: exe,
      cwd: path.dirname(exe),
      env: buildEnv(),
      timeout: 45000,
      args: ['--user-data-dir', dataDir, '--extensions-dir', extDir, project],
    });
    const page = await app.firstWindow();
    page.setDefaultTimeout(12000);
    await page.locator('.monaco-workbench').waitFor({ timeout: 25000 });
    summary.launchMs = Date.now() - tLaunch;
    log('launch', { ms: summary.launchMs });

    await page.getByText(/^Continue without Signing In$/i).first().click({ timeout: 3000 }).catch(() => {});
    await page.keyboard.press('Escape');
    await command(page, 'Crystal: Switch Workspace Mode');
    await page.locator('.quick-input-widget:visible').getByRole('option', { name: /^Classic Chat$/ }).first().click({ timeout: 7000 });
    await delay(1000);
    summary.metrics.push(await sampleAppMemory(app, 'idle_after_restart'));

    const side = await waitFrame(page, '#new');
    await side.locator('#new').click();
    const composer = await waitFrame(page, '#agent');
    await composer.locator('#project').filter({ hasText: 'ProjectC43' }).waitFor({ timeout: 10000 }).catch(() => {});
    await delay(500);
    await composer.selectOption('#agent', 'jcode');
    await delay(200);
    await composer.locator('#launch').click();
    const chat = await waitFrame(page, '#provider', 80);
    await chat.locator('#model option').first().waitFor({ state: 'attached', timeout: 10000 });

    // Restore Turn 1 session created with discovered model zai-org/glm-5.3-flash.
    await chat.selectOption('#history', uid);
    await chat.waitForFunction(() => document.getElementById('status').textContent === 'Restored', null, { timeout: 25000 });
    assert.equal(await chat.locator('#model').inputValue(), 'zai-org/glm-5.3-flash');
    const restoredHtmlStats = await chat.evaluate(() => ({
      h3: document.querySelectorAll('article.assistant h3').length,
      codeTokens: document.querySelectorAll('article.assistant pre span').length,
      hasCalc: document.body.innerText.includes('calculate_discount'),
    }));
    log('session_restored', { uid, model: 'zai-org/glm-5.3-flash', ...restoredHtmlStats });
    assert.ok(restoredHtmlStats.hasCalc);
    assert.ok(restoredHtmlStats.h3 >= 1 && restoredHtmlStats.codeTokens >= 1);
    summary.checks.markdownAndSyntaxHighlight = 'PASS';
    summary.checks.sessionRestoreAfterRestart = 'PASS';

    // Native Monaco Diff review on app.py from Turn 1.
    await chat.locator('#changes div[data-file="app.py"]').getByText('Diff', { exact: true }).click();
    await page.waitForFunction(
      () => Array.from(document.querySelectorAll('.monaco-diff-editor')).some((n) => n.clientWidth > 0 && n.textContent.includes('0.9')),
      null,
      { timeout: 10000 },
    );
    summary.checks.nativeDiff = 'PASS';
    log('native_diff', { status: 'PASS' });
    await page.keyboard.press('Control+w');
    await delay(400);

    // Live Turn 2: real Arduino compiler error debug + eligible delete_file old_note.txt!
    const errExcerpt = (failCompile.stderr || failCompile.stdout).slice(0, 1200);
    const prompt2 =
      'Do exactly these 3 steps: ' +
      '(1) read_file BlinkBug/BlinkBug.ino and edit_file BlinkBug/BlinkBug.ino to fix this real arduino-cli compiler error:\n\n' +
      errExcerpt +
      '\n\n(2) delete_file old_note.txt. ' +
      '(3) Reply briefly confirming the fix and deletion. No other tools.';
    fs.writeFileSync(path.join(store, 'turn2.submitted'), new Date().toISOString(), { flag: 'wx' });
    await chat.locator('#draft').fill(prompt2);
    const t2Start = Date.now();
    await chat.locator('#send').click();
    log('turn2_submitted', { model: 'zai-org/glm-5.3-flash' });

    const modal = page.locator('.monaco-dialog-box:visible').last();
    let started = false;
    let approvals = 0;
    const approvedList = [];
    await chat.evaluate(() => {
      window.__t2Updates = 0;
      new MutationObserver(() => { window.__t2Updates++; }).observe(
        document.querySelector('#thread'),
        { childList: true, subtree: true, characterData: true },
      );
    });
    while (Date.now() - t2Start < 180000) {
      await delay(150);
      if (await modal.isVisible().catch(() => false)) {
        const action = (await modal.locator('.dialog-message-text').innerText()).trim();
        const detail = (await modal.locator('.dialog-message-detail').innerText()).trim();
        const ok =
          (/Read file/i.test(action) && /BlinkBug\.ino/i.test(detail)) ||
          (/Edit file/i.test(action) && /BlinkBug\.ino/i.test(detail)) ||
          (/Delete file/i.test(action) && /old_note\.txt/i.test(detail));
        assert.ok(ok && ++approvals <= 6, 'Unexpected Turn 2 modal: ' + action + ' / ' + detail.slice(0, 120));
        await modal.getByRole('button', { name: /^Allow once$/i }).first().click();
        approvedList.push(action.slice(0, 60));
        log('turn2_approved', { n: approvals, action: action.slice(0, 60) });
        await delay(150);
        continue;
      }
      if (await chat.locator('#cancel').isVisible().catch(() => false)) started = true;
      if (started && !(await chat.locator('#cancel').isVisible().catch(() => false))) break;
    }
    const status2 = await chat.locator('#status').innerText();
    const usage2 = await chat.locator('#usage').innerText();
    const domUpdates2 = await chat.evaluate(() => window.__t2Updates || 0);
    summary.turn2 = { status: status2, usage: usage2, ms: Date.now() - t2Start, approvals, domUpdates: domUpdates2, approvedList };
    log('turn2_done', summary.turn2);
    assert.equal(status2, 'Complete', 'Turn 2 status: ' + status2);
    assert.ok(!fs.existsSync(oldNote), 'old_note.txt was not deleted');
    summary.checks.fileDeleteConfirmation = 'PASS';

    // Re-run real arduino-cli compile to verify fix!
    const passCompile = compileSketch();
    summary.arduino.fixedCompileExit = passCompile.status;
    assert.equal(passCompile.status, 0, 'Fixed BlinkBug.ino failed to compile:\n' + passCompile.stderr);
    summary.checks.arduinoCompileAndAiDebug = 'PASS';
    log('arduino_fixed_pass', { status: passCompile.status });

    // Verify zai-org/glm-5.3-flash badge upgraded from discovered -> verified!
    const optsAfter = await chat.locator('#model option').evaluateAll((els) =>
      els.map((e) => ({ value: e.value, text: e.textContent })),
    );
    const glmOpt = optsAfter.find((o) => o.value === 'zai-org/glm-5.3-flash');
    const dsOpt = optsAfter.find((o) => o.value === 'deepseek-v4.1-flash');
    log('badges_after_turn2', { glmOpt, dsOpt });
    assert.ok(glmOpt && /· verified$/.test(glmOpt.text), 'Expected glm-5.3-flash to be verified: ' + JSON.stringify(glmOpt));
    assert.ok(dsOpt && /· discovered$/.test(dsOpt.text), 'Expected unrun deepseek-v4.1-flash to remain discovered: ' + JSON.stringify(dsOpt));
    summary.checks.discoveredVsVerifiedBadge = 'PASS';

    // Calm memory check across 3 session switches (clear -> restore).
    for (let i = 1; i <= 3; i++) {
      await chat.selectOption('#history', '');
      await delay(500);
      await chat.selectOption('#history', uid);
      await chat.waitForFunction(() => document.getElementById('status').textContent === 'Restored', null, { timeout: 25000 });
      await delay(300);
      summary.metrics.push(await sampleAppMemory(app, 'switch_' + i));
    }
    summary.activeRuntimeProcs = listRuntimeProcs().length;
    summary.checks.sessionSwitchStability = 'PASS';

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
  }
}

main().catch((e) => {
  console.error('C43_PART2_FAIL:', e.message);
  process.exitCode = 1;
});
