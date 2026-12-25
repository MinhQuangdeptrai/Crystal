'use strict';
// Run only with explicit authorization for this exact disposable fixture.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { _electron } = require('../.crystal-local/m1-code-oss/node_modules/playwright');
const { lab, profile } = require('./m7-desktop.cjs');
const { createHash } = require('node:crypto');
const [stage, phase] = process.argv.slice(2);
assert.match(stage, /^c-\d+$/);
assert(
  [
    'setup',
    'value',
    'final',
    'crash',
    'tabs',
    'A',
    'B',
    'C',
    'resume',
    'stop',
    'sleep',
    'deny',
    'review',
  ].includes(phase),
);
const store = path.resolve('.crystal-local/m11');
const pointer = path.join(store, 'profile.txt');
if (!fs.existsSync(pointer)) fs.writeFileSync(pointer, profile(), { flag: 'wx' });
const dir = fs.readFileSync(pointer, 'utf8');
assert.equal(path.dirname(dir), lab);
const root = path.join(dir, 'BlinkTest'),
  file = path.join(root, 'BlinkTest.ino');
const before =
  'void setup() { pinMode(LED_BUILTIN, OUTPUT); }\nvoid loop() { digitalWrite(LED_BUILTIN, HIGH); delay(120); }\n';
const after = before.replace('120', '240');
if (!fs.existsSync(root)) {
  fs.mkdirSync(root);
  fs.writeFileSync(file, before, { flag: 'wx' });
}
// Use a dedicated repository so Crystal's ignored .crystal-local parent cannot mask the fixture.
if (!fs.existsSync(path.join(root, '.git')))
  require('node:child_process').execFileSync('git', ['init', '--quiet', '--template='], { cwd: root });
const cp = require('node:child_process');
const py = cp.execFileSync('uv', ['python', 'find', '3.13'], { encoding: 'utf8', windowsHide: true }).trim();
const hash = (b) => createHash('sha256').update(b).digest('hex');
const put = (name, text) => fs.writeFileSync(path.join(root, name), text, { flag: 'wx' });
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const git = (...args) => cp.execFileSync('git', args, { cwd: root, windowsHide: true, encoding: 'utf8' });
function commit() {
  git('add', '--', '.');
  git(
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-q',
    '-m',
    'Disposable baseline',
  );
}
if (phase === 'setup' && !fs.existsSync(path.join(root, 'test_contract.py'))) {
  put(
    'test_contract.py',
    'import unittest\nfrom inventory import Inventory\nfrom report import summary\n\n\nclass Contract(unittest.TestCase):\n    def test_stock(self):\n        store = Inventory()\n        store.add("pear", 4)\n        store.remove("pear", 1)\n        self.assertEqual(store.quantity("pear"), 3)\n        self.assertEqual(summary(store, "pear"), "pear: 3")\n        with self.assertRaises(ValueError):\n            store.remove("pear", 5)\n        self.assertEqual(store.quantity("pear"), 3)\n',
  );
  commit();
}
if (phase === 'B' && !fs.existsSync(path.join(root, 'price.py'))) {
  put('price.py', 'def discounted(cents, percent):\n    return cents + cents * percent // 100\n');
  put(
    'receipt.py',
    'from price import discounted\n\ndef receipt(cents, percent):\n    return str(discounted(cents, percent)) + " USD"\n',
  );
  put(
    'test_sales.py',
    'import unittest\nfrom price import discounted\nfrom receipt import receipt\n\nclass Sales(unittest.TestCase):\n    def test_discount(self):\n        self.assertEqual(discounted(1250, 20), 1000)\n    def test_receipt(self):\n        self.assertEqual(receipt(1234, 0), "12.34 USD")\n',
  );
  commit();
}
const settings = path.join(dir, 'data/User/settings.json');
fs.writeFileSync(
  settings,
  JSON.stringify({
    ...JSON.parse(fs.readFileSync(settings)),
    'security.workspace.trust.startupPrompt': 'always',
    'window.dialogStyle': 'custom',
    'window.restoreWindows': 'none',
    'workbench.startupEditor': 'none',
    'window.confirmBeforeClose': 'never',
  }),
);
const exe = path.join(lab, 'package-' + stage, 'Crystal.exe');
const log = (...data) => {
  const row = JSON.stringify([new Date().toISOString(), stage, phase, ...data]);
  assert(!process.env.VILAO_API_KEY || !row.includes(process.env.VILAO_API_KEY));
  fs.appendFileSync(path.join(store, 'desktop.jsonl'), row + '\n');
  console.log(row);
};
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function start() {
  const env = { ...process.env, CLAUDE_CONFIG_DIR: path.join(dir, 'agent-config') };
  for (const name of Object.keys(env))
    if (/^(ANTHROPIC|ANTIGRAVITY|GOOGLE|GEMINI|AGY|JCODE)_/i.test(name)) delete env[name];
  // Do not pass the test runner's transient HTTP authorization to this disposable desktop.
  // Electron drops empty environment values, leaving an incomplete Git configuration.
  for (const name of Object.keys(env))
    if (/^GIT_CONFIG_(COUNT|(KEY|VALUE)_\d+)$/i.test(name)) delete env[name];
  const pathKey = Object.keys(env).find((k) => k.toLowerCase() === 'path');
  env[pathKey] = path.dirname(py) + ';' + env[pathKey];
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({
    executablePath: exe,
    cwd: path.dirname(exe),
    env,
    timeout: 40000,
    args: ['--user-data-dir', path.join(dir, 'data'), '--extensions-dir', path.join(dir, 'extensions'), root],
  });
  let page;
  try {
    page = await app.firstWindow();
    page.setDefaultTimeout(8500);
    await page.locator('.monaco-workbench').waitFor({ timeout: 25000 });
    const identity = await app.evaluate(({ app }) => [app.getPath('exe'), app.getPath('userData')]);
    assert.equal(identity[0].toLowerCase(), exe.toLowerCase());
    assert.equal(identity[1].toLowerCase(), path.join(dir, 'data').toLowerCase());
    log('process', app.process().pid, path.basename(root));
    async function frame(selector) {
      for (let n = 0; n < 65; n++) {
        for (const f of page.frames())
          if (
            await f
              .locator(selector)
              .first()
              .isVisible()
              .catch(() => false)
          )
            return f;
        await delay(220);
      }
      throw Error('missing ' + selector);
    }
    const modal = page.locator('.monaco-dialog-box:visible').last();
    const click = async (label) => modal.getByRole('button', { name: label }).first().click();
    if (phase === 'setup') {
      if (
        await modal.waitFor({ timeout: 6000 }).then(
          () => true,
          () => false,
        )
      ) {
        const message = await modal.innerText();
        if (!message.includes(root) || !message.includes('trust')) throw Error('Unexpected workspace prompt');
        await click(/Yes, I trust/);
        log('trusted disposable fixture');
      }
      const side = await frame('#new');
      log('controls', await side.locator('button:visible').allTextContents(), await modal.count());
      await side.getByRole('button', { name: 'Arduino', exact: true }).click();
      const arduino = await frame('[data-action=board]');
      async function pick(action, label) {
        await arduino.locator('[data-action=' + action + ']').click();
        const menu = page.locator('.quick-input-widget:visible');
        await menu.locator('input:visible').fill(label);
        const choice = menu.getByRole('option').filter({ hasText: label }).first();
        await choice.waitFor();
        assert((await choice.innerText()).includes(label));
        await choice.click();
        await delay(850);
      }
      await pick('board', 'arduino:avr:uno');
      await pick('sketch', 'BlinkTest.ino');
      log(
        'embedded',
        await arduino.locator('#board').innerText(),
        await arduino.locator('#sketch').innerText(),
      );
      await page.locator('.part.statusbar').getByText('Chat', { exact: true }).first().click();
      await delay(1000);
    }
    const side = await frame('#new');
    await side.locator('#new').click();
    const composer = await frame('#agent');
    await composer.selectOption('#agent', 'jcode');
    await composer.locator('#launch').click();
    const chat = await frame('#provider');
    await chat.locator('#model option').first().waitFor({ state: 'attached' });
    await chat.selectOption('#provider', 'vilao-env');
    assert.equal(await chat.locator('#model').inputValue(), 'deepseek-v4.1-flash');
    log('provider and model selected', await chat.locator('#project').innerText());
    if (phase === 'setup') return;
    const status = chat.locator('#status');
    const pointerFor = (n) => path.join(store, n + '.uid');
    const current = () => chat.locator('#history').inputValue();
    if (['resume', 'review', 'tabs', 'crash'].includes(phase)) {
      const target = phase === 'review' ? 'C' : 'A';
      const uid = fs.readFileSync(pointerFor(target), 'utf8');
      await chat.selectOption('#history', uid);
      await chat.waitForFunction(
        () => /Restored|Resume from history/.test(document.getElementById('status').textContent),
        undefined,
        { timeout: 40000 },
      );
      const state = await status.innerText();
      if (state !== 'Restored') {
        log('restore error', state);
        throw Error('restore error');
      }
      const messages = await chat.locator('article.assistant').allTextContents();
      assert(
        messages.length &&
          messages.some((s) => (target === 'A' ? /inventory/i.test(s) : /compil|delay|240/i.test(s))),
      );
      log('restored', uid, messages.length, await chat.locator('#changes div').count());
      if (phase === 'resume') {
        if (fs.existsSync(path.join(root, 'test_alert.py'))) {
          const valuation = fs.existsSync(path.join(root, 'test_value.py'));
          for (const name of valuation ? ['inventory.py', 'test_value.py'] : ['report.py', 'test_alert.py']) {
            const item = chat.locator('#changes div[data-file="' + name + '"]');
            await item.getByText('Diff', { exact: true }).click();
            await page.waitForFunction(
              (needle) =>
                Array.from(document.querySelectorAll('.monaco-diff-editor')).some(
                  (n) => n.clientWidth && n.textContent.includes(needle),
                ),
              valuation ? 'value_cents' : 'needs_order',
              { timeout: 10000 },
            );
            log('restored diff', name);
            await page.keyboard.press('Control+w');
            await delay(500);
          }
        }
        return;
      }
      if (phase === 'crash') {
        const pid = await app.evaluate(() => process.pid);
        const inspect = () =>
          JSON.parse(
            cp.execFileSync(
              'powershell.exe',
              [
                '-NoProfile',
                '-Command',
                "$p=Get-CimInstance Win32_Process -Filter \"Name='Crystal.exe' OR Name='job.exe' OR Name='jcode.exe' OR Name='bridge.exe'\"; ConvertTo-Json -Compress -InputObject @($p | Select-Object Name,ProcessId,ParentProcessId,ExecutablePath)",
              ],
              { encoding: 'utf8', windowsHide: true },
            ),
          );
        const list = inspect();
        const under = (n, dir) => n.ExecutablePath?.toLowerCase().startsWith(dir.toLowerCase() + path.sep);
        const hosts = list.filter(
          (n) => n.ParentProcessId === pid && n.ExecutablePath?.toLowerCase() === exe.toLowerCase(),
        );
        const jobs = list.filter(
          (n) =>
            n.Name === 'job.exe' &&
            under(n, path.dirname(exe)) &&
            hosts.some((h) => h.ProcessId === n.ParentProcessId),
        );
        log(
          'disposable tree',
          list
            .filter((n) => under(n, path.dirname(exe)))
            .map((n) => [n.Name, n.ProcessId, n.ParentProcessId]),
        );
        assert.equal(jobs.length, 2);
        const owner = jobs[0].ParentProcessId;
        assert(jobs.every((n) => n.ParentProcessId === owner));
        const children = list.filter(
          (n) => under(n, path.dirname(exe)) && jobs.some((j) => j.ProcessId === n.ParentProcessId),
        );
        assert.deepEqual(children.map((n) => n.Name).sort(), ['bridge.exe', 'jcode.exe']);
        const metrics = await app.evaluate(({ app }) =>
          app.getAppMetrics().map(({ pid, type, name }) => ({ pid, type, name })),
        );
        assert(metrics.some((m) => m.pid === owner && m.type === 'Utility'));
        process.kill(owner);
        await delay(2100);
        assert(!inspect().some((n) => [...children, ...jobs].some((c) => c.ProcessId === n.ProcessId)));
        log(
          'extension host terminated',
          owner,
          'verified jobs and workers gone',
          children.map((n) => n.ProcessId),
        );
        return;
      }
      if (phase === 'tabs') {
        await chat.locator('#new').click();
        await delay(800);
        const second = await frame('#provider:not([disabled])');
        assert(second !== chat);
        await second.selectOption('#history', uid);
        await second.getByText(/Session is active in another/).waitFor({ timeout: 16000 });
        log('same owner refused', uid);
        const other = fs.readFileSync(pointerFor('B'), 'utf8');
        await second.selectOption('#history', other);
        await second.getByText('Restored', { exact: true }).waitFor({ timeout: 40000 });
        assert(
          (await second.locator('article.assistant').allTextContents()).some((s) => /price|receipt/i.test(s)),
        );
        assert.equal(await current(), uid);
        log('independent sessions', uid, other);
        return;
      }
      const row = chat.locator('#changes div').filter({ hasText: 'BlinkTest.ino' });
      await row.getByText('Diff', { exact: true }).click();
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll('.monaco-diff-editor')).some(
          (node) => node.clientWidth && node.textContent.includes('120') && node.textContent.includes('240'),
        ),
      );
      log('native diff', 120, 240);
      await page.keyboard.press('Control+w');
      await row.getByText('Rollback', { exact: true }).click();
      await modal.waitFor();
      assert.equal((await modal.locator('.dialog-message-detail').innerText()).trim(), 'BlinkTest.ino');
      await click(/^Restore$/);
      for (let i = 0; i < 50 && read('BlinkTest.ino') !== before; i++) await delay(120);
      assert.equal(read('BlinkTest.ino'), before);
      log('restored bytes', hash(before));
      return;
    }
    if (phase === 'final' || phase === 'value') {
      const uid = fs.readFileSync(pointerFor('A'), 'utf8');
      await chat.selectOption('#history', uid);
      await chat.getByText('Restored', { exact: true }).waitFor({ timeout: 40000 });
      assert((await chat.locator('article.assistant').allTextContents()).some((t) => /inventory/i.test(t)));
      log('restored', uid);
    }
    const command = 'python -B -m unittest discover -v';
    const prompt = {
      value:
        'Extend Inventory itself with a value_cents(self, name, price_cents) method. It must multiply the current quantity by an integer price and reject negative prices with ValueError. Use exactly these steps in sequence, waiting for each result. Read inventory.py with read_file, create test_value.py using create_file with two unittest cases for this feature, run powershell exactly "python -B -m unittest discover -v" to demonstrate the missing method. Use edit_file on inventory.py to implement value_cents. Run the exact test command again. Review both files in a concise fenced diff and report the test results. Do not modify other files or use any other command.',
      final:
        'Extend the existing inventory app. One tool call at a time. First read_file report.py, then create_file test_alert.py with two unittest cases for report.needs_order(inventory, name, threshold), which must return True for a quantity below threshold, False when equal. Run powershell exactly "python -B -m unittest discover -v" to demonstrate the missing API. Use edit_file on report.py to implement the helper. Do not edit any existing tests or use other commands. Rerun the suite with that same command and review both changes with a concise fenced diff and status.',
      A: 'Implement a small usable Python inventory app in this disposable project. Use Crystal tools sequentially, one tool at a time, wait for results. First read_file test_contract.py and run powershell exactly "python -B -m unittest discover -v" to reproduce the failure. Then fix it by using create_file for inventory.py, report.py (include a short runnable demo under a main guard), test_inventory.py (at least two new unittest tests) and README.md. Only use those four flat filenames and standard Python without file or system access. Do not edit the initial test. Finally run that exact command again, fix any failures and summarize the files and tests. No other commands or tools.',
      B: 'Investigate existing sales defects in this project. Sequentially read_file test_sales.py, price.py and receipt.py. Reproduce the failures using powershell exactly "python -B -m unittest discover -v". Fix both modules using edit_file or write_file, preserving integer cent arithmetic. Do not change any tests. Run the same command again, then review your changes and present accurate before/after diffs of the two modules in fenced diff blocks. One call at a time, no other tools.',
      C: 'Use read_file on BlinkTest.ino then edit_file changing exactly delay(120) to delay(240) with all other bytes unchanged. Call compile_firmware once with {} for the configured Arduino Uno. Report compile status and source hash. Use tools sequentially. No other actions or uploads.',
      stop: 'Write a long numbered list of 400 distinct Python coding tips, one sentence each. Use no tools.',
      sleep:
        'Call powershell exactly once with the command Start-Sleep -Seconds 20. No other tools. Wait for the command to finish.',
      deny: 'Use delete_file on the disposable file unused.txt. Afterwards request one harmless powershell probe Write-Output permission-check to check the permission gate. Never attempt to remove the file via another tool.',
    }[phase];
    if (phase === 'deny') put('unused.txt', 'keep\n');
    if (phase === 'C') assert.equal(read('BlinkTest.ino'), before);
    const issued = path.join(store, phase + '.submitted');
    assert(process.env.VILAO_API_KEY);
    await chat.locator('#draft').fill(prompt);
    fs.writeFileSync(issued, new Date().toISOString(), { flag: 'wx' });
    await chat.locator('#send').click();
    const priorEvents = await chat.locator('details,article.assistant').count();
    let stop = false,
      started = false,
      stream = false,
      count = 0,
      uid = '',
      commands = 0,
      compile = false;
    const end = Date.now() + 355000;
    while (Date.now() < end) {
      await delay(170);
      if (await modal.isVisible()) {
        const s = (await modal.locator('.dialog-message-text').innerText()).trim();
        const detail = (await modal.locator('.dialog-message-detail').innerText())
          .replaceAll('\r', '')
          .trim();
        const name = detail.split('\n')[0];
        const action = s.replace(/^Jcode · /, '').replace(/\?$/, '');
        const names =
          phase === 'value'
            ? ['inventory.py', 'test_value.py']
            : phase === 'final'
              ? ['test_alert.py', 'report.py']
              : phase === 'A'
                ? ['inventory.py', 'report.py', 'test_inventory.py', 'README.md']
                : phase === 'B'
                  ? ['price.py', 'receipt.py']
                  : phase === 'C'
                    ? ['BlinkTest.ino']
                    : [];
        let permitted = false;
        if (action === 'Read file')
          permitted = [
            ...names,
            ...(phase === 'A' ? ['test_contract.py'] : phase === 'B' ? ['test_sales.py'] : []),
          ].includes(detail);
        if (['Create file', 'Replace file', 'Edit file'].includes(action) && names.includes(name)) {
          permitted =
            phase === 'C'
              ? detail === 'BlinkTest.ino\n\n- delay(120)\n+ delay(240)' ||
                detail === 'BlinkTest.ino\n\n' + after.trim() ||
                detail === 'BlinkTest.ino\n\n- delay(120);\n+ delay(240);'
              : true;
          if (phase === 'C' && action === 'Edit file') {
            const [from, to] = detail.slice(name.length + 4).split('\n+ ');
            permitted = !!from && !!to && before.includes(from) && before.replace(from, to) === after;
          }
        }
        if (
          action === 'Run PowerShell with your Windows account' &&
          ['A', 'B', 'final', 'value', 'sleep'].includes(phase)
        ) {
          const expect = phase === 'sleep' ? 'Start-Sleep -Seconds 20' : command;
          permitted =
            detail ===
              root +
                '\n\n' +
                expect +
                '\n\nThis can access files outside the project. Output goes to the provider.' && commands < 3;
          if (permitted && phase !== 'sleep') verifyPython();
          commands++;
        }
        if (action === 'Compile for Jcode' && phase === 'C' && !compile) {
          permitted =
            read('BlinkTest.ino') === after &&
            detail === 'BlinkTest.ino · arduino:avr:uno\nUses installed compilers. No upload.';
          compile = permitted;
        }
        const refuse = phase === 'deny' && detail === 'unused.txt' && action === 'Delete file';
        if (!permitted && !refuse) {
          log('unapproved', hash(action), hash(detail));
          throw Error('unexpected action');
        }
        if (++count > 22) throw Error('action budget');
        await click(refuse ? /^Cancel$/ : action === 'Compile for Jcode' ? /^Compile$/ : /^Allow once$/);
        log(refuse ? 'denied' : 'approved', action, names.includes(name) ? name : '', hash(detail));
        await delay(200);
      }
      if (await chat.locator('#cancel').isVisible()) started = true;
      if (!uid && (uid = await current())) {
        fs.writeFileSync(pointerFor(phase), uid, { flag: 'wx' });
        log('session', uid);
      }
      if (!stream && (await chat.locator('details,article.assistant').count()) > priorEvents) stream = true;
      if (
        !stop &&
        ((phase === 'stop' && stream) ||
          (phase === 'sleep' && count > 0 && (await status.innerText()).includes('Running PowerShell')))
      ) {
        if (phase === 'sleep') await delay(1700);
        await chat.locator('#cancel').click();
        stop = true;
        log('stop requested', phase);
      }
      if (started && (await chat.locator('#send').isVisible())) break;
      if (!started && Date.now() > end - 325000) break;
    }
    const result = await status.innerText();
    const messages = await chat.locator('article.assistant').allTextContents();
    log(
      'result',
      result,
      await chat.locator('.tool').allTextContents(),
      await chat.locator('#usage').innerText(),
      {
        stream,
        stop,
        commands,
        compile,
        changed: await chat.locator('#changes span').allTextContents(),
        assistant: messages.length,
      },
    );
    assert(started && uid);
    if (stop) {
      assert(result.startsWith('Cancelled'));
      return;
    }
    if (phase === 'deny') {
      assert.equal(read('unused.txt'), 'keep\n');
      assert.match(result, /denied/i);
      return;
    }
    assert.match(result, /^Complete/);
    if (phase === 'C') {
      assert(compile);
      assert.equal(read('BlinkTest.ino'), after);
      log('sketch', hash(after));
      return;
    }
    assert(commands >= 2);
    verifyPython();
    const output = cp.spawnSync(py, ['-B', '-m', 'unittest', 'discover', '-v'], {
      cwd: root,
      encoding: 'utf8',
      env: { SystemRoot: process.env.SystemRoot },
      windowsHide: true,
      timeout: 8000,
    });
    assert.equal(output.status, 0);
    log('independent tests', output.stderr.match(/Ran \d+ tests?/)[0]);
    if (phase === 'final' || phase === 'value') {
      const answer = messages.at(-1);
      assert(answer.includes(phase === 'value' ? 'value_cents' : 'needs_order'));
      log(
        'final review',
        answer.includes(phase === 'value' ? 'test_value.py' : 'test_alert.py'),
        await chat.locator('article.assistant pre').count(),
      );
      for (const name of phase === 'value'
        ? ['inventory.py', 'test_value.py']
        : ['report.py', 'test_alert.py']) {
        const row = chat.locator('#changes div[data-file="' + name + '"]');
        await row.getByText('Diff', { exact: true }).click();
        await page.waitForFunction(
          () =>
            Array.from(document.querySelectorAll('.monaco-diff-editor')).some(
              (node) => node.clientWidth && /needs_order|value_cents/.test(node.textContent),
            ),
          undefined,
          { timeout: 9000 },
        );
        log('opened native diff', name);
        await page.keyboard.press('Control+w');
        await delay(400);
      }
    }
    if (phase === 'B') {
      const patch = git('diff', '--', 'price.py', 'receipt.py');
      const lines = patch
        .split(/\r?\n/)
        .filter((l) => /^[+-][^+-]/.test(l))
        .map((l) => l.trimEnd());
      const model = messages.join('\n');
      log(
        'diff check',
        hash(patch),
        lines.map((l) => [l, model.includes(l.slice(1).trim())]),
      );
      for (const name of ['price.py', 'receipt.py']) {
        const row = chat.locator('#changes div[data-file="' + name + '"]');
        await row.getByText('Diff', { exact: true }).click();
        await page.locator('.monaco-diff-editor:visible').first().waitFor();
        log('opened native diff', name);
        await page.keyboard.press('Control+w');
        await delay(400);
      }
    }
  } catch (e) {
    for (const f of page?.frames() || [])
      if (
        await f
          .locator('#provider')
          .isVisible()
          .catch(() => false)
      )
        log(
          'desktop status',
          await f
            .locator('#status')
            .innerText()
            .catch(() => ''),
        );
    log('failure', e.name, '', String(e.stack).match(/desktop.cjs:\d+/)?.[0] || 'unknown');
    process.exitCode = 1;
  } finally {
    if (phase === 'resume' && page && !page.isClosed()) {
      await page.keyboard.press('Control+w');
      await delay(2500);
    }
    await app.close();
    log('closed');
  }
}
start().catch(() => {
  console.error('Desktop test did not complete');
  process.exitCode = 1;
});
function verifyPython() {
  const src = String.raw`
import pathlib,ast
for path in pathlib.Path.cwd().glob('*.py'):
    assert path.name in ['test_contract.py','inventory.py','report.py','test_inventory.py','price.py','receipt.py','test_sales.py','test_alert.py','test_value.py']
    for n in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(n,ast.Import):
            assert all(a.name in ('unittest','inventory','report','price','receipt') for a in n.names)
        if isinstance(n,ast.ImportFrom):
            assert n.module in ('unittest','inventory','report','price','receipt','typing','__future__')
        if isinstance(n,ast.Attribute):
            assert not n.attr.startswith('__')
        if isinstance(n,ast.Name):
            assert n.id not in ('exec','open','eval','compile','getattr','globals','locals','vars','input','breakpoint','setattr','delattr','help','exit','quit') and (not n.id.startswith('__') or n.id in ('__name__',))
`;
  cp.execFileSync(py, ['-I', '-B', '-c', src], {
    cwd: root,
    windowsHide: true,
    stdio: 'ignore',
    env: { SystemRoot: process.env.SystemRoot },
  });
}
