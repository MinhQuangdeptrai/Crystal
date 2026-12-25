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
assert(['setup', 'tools', 'resume', 'cancel', 'review', 'smoke'].includes(phase));
const store = path.resolve('.crystal-local/jcode-lab');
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
const scope = require('../extensions/crystal-foundation/brain/scope.cjs');
assert.deepEqual([...scope.inventory(root, scope.identity(root), [], dir)], ['BlinkTest.ino']);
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
        await modal.waitFor({state:'hidden',timeout:120000});
        log('workspace dialog closed');
      }
      const side = await frame('#new');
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
    const review = async () => {
      const read = () => fs.readFileSync(file, 'utf8');
      assert.equal(read().replaceAll('\r', '').trim(), after.trim());
      await side.getByRole('button', { name: 'Review latest snapshot' }).click();
      await page.locator('.monaco-diff-editor:visible').first().waitFor();
      await page.waitForFunction(
        () =>
          Array.from(document.querySelectorAll('.monaco-diff-editor')).some((node) => {
            const text = node.textContent;
            return node.clientWidth && text.includes('120') && text.includes('240');
          }),
        undefined,
        { timeout: 10000 },
      );
      log('diff contains both delay values');
      await side.getByRole('button', { name: 'Restore BlinkTest.ino', exact: true }).click();
      for (let i = 0; i < 50 && read() !== before; i++) await delay(100);
      assert.equal(read(), before);
      log('restored exact original', createHash('sha256').update(read()).digest('hex'));
    };
    if (phase === 'review') return await review();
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
    if (phase === 'smoke') {
      await chat.locator('#manage').click();
      const widget = page.locator('.quick-input-widget:visible');
      await widget.getByRole('option').filter({ hasText: 'Vilao · environment' }).first().click();
      await widget.getByRole('option').filter({ hasText: 'Test connection' }).first().click();
      const result = page.getByText(/Vilao · environment connected · [0-9]+ models found/).first();
      await result.waitFor({ timeout: 18000 });
      log('provider discovery', (await result.innerText()).match(/[0-9]+ models found/)[0]);
      return;
    }
    const status = chat.locator('#status');
    if (phase !== 'tools') {
      const uid = await chat.locator('#history option').nth(1).getAttribute('value');
      await chat.selectOption('#history', uid);
      await chat.getByText('Restored', { exact: true }).waitFor({ timeout: 22000 });
      const messages = await chat.locator('article.assistant').allTextContents();
      const marker = messages.some((s) => s.includes('CRYSTAL_JCODE_OK'));
      log('restored', uid, 'assistant messages', messages.length, 'marker', marker);
      assert(marker);
      if (phase === 'resume') return;
    }
    const prompt =
      phase === 'tools'
        ? 'In this disposable Arduino Uno project use the tools in sequence, waiting for each result. First call read_file with path BlinkTest.ino. Then use write_file on BlinkTest.ino replacing only delay(120) with delay(240), preserving all other bytes including the trailing newline. Next call powershell with exactly Write-Output CRYSTAL_JCODE_OK. Finally call compile_firmware with {}. No other tools, no retries or uploads. Report the command output verbatim and compilation status.'
        : 'Count from 1 to 1000 in English words on separate lines.';
    if (phase === 'tools') assert.equal(fs.readFileSync(file, 'utf8'), before);
    const record = path.join(store, stage + '-isolated-' + phase + '.submitted');
    await chat.locator('#draft').fill(prompt);
    fs.writeFileSync(record, new Date().toISOString(), { flag: 'wx' });
    await chat.locator('#send').click();
    const initial = await chat.locator('details,article.assistant').count();
    let stop = false,
      count = 0;
    const end = Date.now() + 170000;
    while (Date.now() < end) {
      await delay(160);
      if (await modal.isVisible()) {
        const s = await modal.innerText();
        const detail = (await modal.locator('.dialog-message-detail').innerText())
          .replaceAll('\r', '')
          .trim();
        const rules = [
          s.includes('Jcode · Read file?') && detail === 'BlinkTest.ino',
          s.includes('Jcode · Replace file?') && detail === 'BlinkTest.ino\n\n' + after.trim(),
          s.includes('Jcode · Run PowerShell with your Windows account?') &&
            detail.toLowerCase() ===
              (
                root +
                '\n\nWrite-Output CRYSTAL_JCODE_OK\n\nThis can access files outside the project. Output goes to the provider.'
              ).toLowerCase() &&
            detail.split('\n')[2] === 'Write-Output CRYSTAL_JCODE_OK',
          s.includes('Compile for Jcode?') &&
            detail === 'BlinkTest.ino · arduino:avr:uno\nUses installed compilers. No upload.',
        ];
        if (phase !== 'tools' || !rules[count]) throw Error('Unapproved dialog');
        await modal.waitFor({state:'hidden',timeout:120000});
        log('fixture permission', ++count);
        await delay(240);
      }
      if (
        phase === 'cancel' &&
        !stop &&
        (await chat.locator('details,article.assistant').count()) > initial
      ) {
        await chat.locator('#cancel').click();
        stop = true;
      }
      if ((await chat.locator('#send').isVisible()) && (await status.innerText()) !== 'Working…') break;
    }
    const result = await status.innerText();
    log(
      'result',
      result,
      await chat.locator('.tool').allTextContents(),
      await chat.locator('#usage').innerText(),
      await chat.locator('details').count(),
      'reasoning blocks',
      await chat.locator('article.assistant').count(),
      'assistant blocks',
    );
    if (phase === 'tools') {
      assert.equal(count, 4);
      assert.equal(result, 'Complete');
      assert(
        (await chat.locator('article.assistant').allTextContents()).some((t) =>
          t.includes('CRYSTAL_JCODE_OK'),
        ),
      );
      await review();
      await side.getByRole('button', { name: 'Arduino', exact: true }).click();
      const arduino = await frame('[data-action=board]');
      await arduino
        .locator('#result')
        .getByText('Passed', { exact: true })
        .or(arduino.locator('#result').filter({ hasText: 'Passed' }))
        .first()
        .waitFor();
      log('embedded compiler result', await arduino.locator('#result').innerText());
      await page.locator('.part.statusbar').getByText('Chat', { exact: true }).first().click();
      await delay(1000);
    } else {
      assert(stop);
      assert.equal(result, 'Cancelled');
    }
  } catch (e) {
    if (page) {
      const dialog = await page
        .locator('.monaco-dialog-box:visible')
        .last()
        .innerText({ timeout: 350 })
        .catch(() => '');
      const notices = await page
        .locator('.notifications-toasts .notification-list-item-message')
        .allTextContents()
        .catch(() => []);
      log(
        'failure',
        String(e.message).split('\n')[0].slice(0, 180),
        String(e.stack).match(/desktop.cjs:\d+/)?.[0],
        dialog.slice(0, 500),
        notices.join(' ').slice(0, 210),
      );
    }
    process.exitCode = 1;
  } finally {
    await app.close();
    log('closed');
  }
}
start().catch(() => {
  console.error('Desktop test did not complete');
  process.exitCode = 1;
});
