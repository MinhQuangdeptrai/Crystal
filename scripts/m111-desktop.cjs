'use strict';
// Run only with explicit authorization for this exact disposable fixture.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { _electron } = require('../.crystal-local/m1-code-oss/node_modules/playwright');
const { lab, profile } = require('./m7-desktop.cjs');
const { createHash } = require('node:crypto');
const [stage, phase] = process.argv.slice(2);
assert.equal(stage, 'c-33');
assert(
  ['setup', 'code', 'compile', 'restart', 'windows', 'claude', 'antigravity', 'recover'].includes(phase),
);
const store = path.resolve('.crystal-local/m111/final');
const pointer = path.join(store, 'profile.txt');
fs.mkdirSync(store, { recursive: true });
if (!fs.existsSync(pointer)) {
  assert.equal(phase, 'setup');
  fs.writeFileSync(pointer, profile(), { flag: 'wx' });
}
const dir = fs.readFileSync(pointer, 'utf8');
assert(/^profile-[a-zA-Z0-9_-]+$/.test(path.basename(dir)));
assert(!fs.lstatSync(dir).isSymbolicLink());
assert.equal(path.dirname(dir), lab);
const root = path.join(dir, 'BlinkTest'),
  file = path.join(root, 'BlinkTest.ino');
const before =
  'void setup() { pinMode(LED_BUILTIN, OUTPUT); }\nvoid loop() { digitalWrite(LED_BUILTIN, HIGH); delay(300); digitalWrite(LED_BUILTIN, LOW); delay(200); }\n';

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

const vendor = ['claude', 'antigravity'].includes(phase);
const paid = ['code', 'compile'].includes(phase);
const workspace = path.join(dir, 'second.code-workspace');
const proof = 'Batch ' + hash(dir).slice(0, 10);
if (phase === 'setup' && !fs.existsSync(path.join(root, 'test_packs.py'))) {
  put('quote.py', 'def pack_total(count):\n    return count + 5\n');
  put('label.py', 'def display(count):\n    return str(count) + " boxes"\n');
  put(
    'test_packs.py',
    'import unittest\nfrom quote import pack_total\nfrom label import display\n\nclass Contract(unittest.TestCase):\n    def test_fee(self):\n        self.assertEqual(pack_total(4), 20)\n    def test_label(self):\n        self.assertEqual(display(4), "4 packs")\n',
  );
  put('project.py', 'def catalog_lookup():\n    return 105\n');
  fs.writeFileSync(workspace, JSON.stringify({ folders: [{ path: root }] }), { flag: 'wx' });
  commit();
}
if (phase === 'compile' && !fs.existsSync(path.join(root, 'unit_0.cpp'))) {
  // Multiple real translation units keep the compiler active for the cancellation check.
  for (let i = 0; i < 160; i++)
    put(
      'unit_' + i + '.cpp',
      '#include <Arduino.h>\nint fixture_' + i + '(int n) { return n + ' + i + '; }\n',
    );
}
const runHome = vendor ? path.join(dir, 'vendor-' + stage + '-' + phase) : dir;
const extensions = path.join(runHome, 'extensions');
if (vendor) {
  fs.mkdirSync(path.join(runHome, 'data/User'), { recursive: true });
  fs.mkdirSync(extensions, { recursive: true });
  const id = phase === 'claude' ? 'anthropic.claude-code-2.1.358' : 'google.google-antigravity-1.14.0';
  const dest = path.join(extensions, id);
  if (!fs.existsSync(dest))
    fs.cpSync(path.join(process.env.USERPROFILE, '.crystal-0.3-alpha/extensions', id), dest, {
      recursive: true,
    });
}
const settings = path.join(runHome, 'data/User/settings.json');
fs.writeFileSync(
  settings,
  JSON.stringify({
    ...JSON.parse(fs.readFileSync(path.join(dir, 'data/User/settings.json'))),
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

function sessions(name) {
  const uid = fs.readFileSync(path.join(store, name + '.uid'), 'utf8');
  const stat = fs.statSync(root, { bigint: true });
  const scope = hash(JSON.stringify([fs.realpathSync.native(root), String(stat.dev), String(stat.ino)]));
  const storage = path.join(dir, 'data/User/globalStorage/crystal.crystal-foundation/jcode', scope);
  const { stateDirectory } = require(
    path.join(path.dirname(exe), 'resources/app/extensions/crystal-foundation/jcode/runtime.cjs'),
  );
  return path.join(stateDirectory(storage, uid), 'sessions');
}

if (phase === 'recover') {
  // Do not disturb a live GUI. Only this disposable profile is eligible.
  assert.equal(
    cp
      .execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          "Get-CimInstance Win32_Process -Filter \"Name='Crystal.exe'\" | Where-Object { $_.CommandLine -like ('*'+$env:FIXTURE_DIR+'*') } | Select-Object -ExpandProperty ProcessId",
        ],
        { windowsHide: true, encoding: 'utf8', env: { ...process.env, FIXTURE_DIR: dir } },
      )
      .trim(),
    '',
  );
  // Offline fault only, after the disposable app has fully exited.
  const folder = sessions('code');
  const id = fs
    .readdirSync(folder)
    .find((n) => /^session_[\w-]+\.journal\.jsonl$/.test(n))
    .split('.')[0];
  const journal = path.join(folder, id + '.journal.jsonl');
  const main = path.join(folder, id + '.json');
  const backup = path.join(folder, id + '.bak');
  const stamp = Date.now();
  assert(fs.statSync(journal).size > 0);
  assert(fs.statSync(main).isFile());
  const bytes = fs.readFileSync(main);
  assert.equal(JSON.parse(bytes).id, id);
  const archive = path.join(store, 'offline-' + stamp);
  fs.mkdirSync(archive);
  fs.copyFileSync(main, path.join(archive, 'original.json'));
  fs.copyFileSync(journal, path.join(archive, 'original.journal.jsonl'));
  if (fs.existsSync(backup)) {
    fs.copyFileSync(backup, path.join(archive, 'previous.bak'));
  }
  fs.writeFileSync(path.join(folder, id + '.incomplete-' + stamp + '.tmp'), bytes.subarray(0, 130), {
    flag: 'wx',
  });
  fs.renameSync(main, backup);
  assert(!fs.existsSync(main));
  log('injected missing snapshot', hash(bytes), hash(fs.readFileSync(journal)), 130);
}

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
  if (vendor) {
    for (const k of Object.keys(env))
      if (/^(CLAUDE|ANTHROPIC|AGY|GEMINI|GOOGLE|ANTIGRAVITY|VILAO)_/i.test(k)) delete env[k];
    for (const k of ['USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'CLAUDE_CONFIG_DIR']) {
      env[k] = path.join(runHome, k === 'HOME' ? 'USERPROFILE' : k);
      fs.mkdirSync(env[k], { recursive: true });
    }
  }
  const t0 = Date.now();
  const app = await _electron.launch({
    executablePath: exe,
    cwd: path.dirname(exe),
    env,
    timeout: 40000,
    args: ['--user-data-dir', path.join(runHome, 'data'), '--extensions-dir', extensions, root],
  });
  let page;
  try {
    page = await app.firstWindow();
    page.setDefaultTimeout(8500);
    await page.locator('.monaco-workbench').waitFor({ timeout: 25000 });
    const identity = await app.evaluate(({ app }) => [app.getPath('exe'), app.getPath('userData')]);
    assert.equal(identity[0].toLowerCase(), exe.toLowerCase());
    assert.equal(identity[1].toLowerCase(), path.join(runHome, 'data').toLowerCase());
    const pid = await app.evaluate(() => process.pid);
    log('workbench', pid, Date.now() - t0);
    const memory = async (tag) => {
      const data = await app.evaluate(({ app }) =>
        app.getAppMetrics().map((m) => [m.type, m.memory.workingSetSize]),
      );
      log('memory', tag, data.length, Math.round(data.reduce((sum, m) => sum + m[1], 0) / 1024));
    };
    await memory('workbench');
    async function frame(selector, win = page) {
      for (let n = 0; n < 65; n++) {
        for (const f of win.frames())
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
      log(
        'missing',
        selector,
        await win
          .locator('.tab:visible,.notification-list-item-message:visible,.monaco-dialog-box:visible')
          .allTextContents()
          .then((xs) => xs.map((x) => x.slice(0, 120))),
      );
      throw Error('missing ' + selector);
    }
    const modal = page.locator('.monaco-dialog-box:visible').last();
    const click = async (label) => modal.getByRole('button', { name: label }).first().click();
    if (phase === 'setup' || vendor) {
      if (
        await modal.waitFor({ timeout: 6000 }).then(
          () => true,
          () => false,
        )
      ) {
        const message = await modal.innerText();
        if (!message.includes(root) || !message.includes('trust')) {
          log('unexpected prompt', message.slice(0, 130));
          throw Error('Unexpected workspace prompt');
        }
        await modal.waitFor({state:'hidden',timeout:120000});
        log('workspace dialog closed');
        await delay(2800);
      }
      if (!vendor) {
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
    }
    const side = await frame('#new');
    await side.locator('#new').click();
    let composer = await frame('#agent');
    // Vendor activation can predate the first trust grant. Reopen the empty
    // composer if it was created before the selected project was available.
    if (
      vendor &&
      !(await composer
        .locator('#project')
        .filter({ hasText: 'BlinkTest' })
        .waitFor({ timeout: 3500 })
        .then(
          () => true,
          () => false,
        ))
    ) {
      assert.equal(await composer.locator('textarea').inputValue(), '');
      await composer.locator('textarea').focus();
      await page.keyboard.press('Control+w');
      await delay(500);
      await side.locator('#new').click();
      composer = await frame('#agent');
    }
    await composer.locator('#project').filter({ hasText: 'BlinkTest' }).waitFor();
    await delay(750);
    if (vendor) return await launchVendor(page, composer, phase, log);
    await composer.selectOption('#agent', 'jcode');
    await composer.locator('#launch').click();
    await delay(1300);
    if (
      await composer
        .locator('#hint')
        .isVisible()
        .catch(() => false)
    )
      log('launch notice', await composer.locator('#hint').innerText());
    const chat = await frame('#provider');
    await chat.locator('#model option').first().waitFor({ state: 'attached' });
    await chat.selectOption('#provider', 'vilao-env');
    assert.equal(await chat.locator('#model').inputValue(), 'deepseek-v4.1-flash');
    log('provider and model selected', await chat.locator('#project').innerText());
    log('chat ready', Date.now() - t0);
    await memory('chat');
    if (phase === 'setup') return;

    const status = chat.locator('#status');
    const pointerFor = (name) => path.join(store, name + '.uid');
    const names = ['quote.py', 'label.py'];
    const expected = {
      'quote.py': 'def pack_total(count):\n    return count * 5\n',
      'label.py': 'def display(count):\n    return str(count) + " packs"\n',
    };
    async function review() {
      const patch = git('diff', '--', ...names);
      const lines = patch.split(/\r?\n/).filter((l) => /^[+-][^+-]/.test(l));
      const messages = (await chat.locator('article.assistant').allTextContents()).join('\n');
      log(
        'review',
        hash(patch),
        lines.length,
        lines.map((l) => messages.includes(l.slice(1).trim())),
      );
      assert.equal(lines.length, 4);
      for (const name of names) {
        assert.equal(read(name), expected[name]);
        const row = chat.locator('#changes div[data-file="' + name + '"]');
        await row.getByText('Diff', { exact: true }).click();
        await page.waitForFunction(
          (name) =>
            Array.from(document.querySelectorAll('.monaco-diff-editor')).some((node) => {
              const s = node.textContent.replace(/\s/g, '');
              return (
                node.clientWidth &&
                (name === 'quote.py'
                  ? s.includes('count+5') && s.includes('count*5')
                  : s.includes('boxes') && s.includes('"packs"'))
              );
            }),
          name,
          { timeout: 11000 },
        );
        log('native diff', name);
        await page.keyboard.press('Control+w');
        await delay(550);
      }
    }
    if (paid) {
      assert(process.env.VILAO_API_KEY);
      const command = 'python -B -m unittest test_packs -v';
      function verify() {
        for (const n of fs.readdirSync(root).filter((n) => n.endsWith('.py'))) {
          const base = git('show', 'HEAD:' + n);
          assert(read(n) === base || (names.includes(n) && read(n) === expected[n]));
        }
      }
      let url;
      if (phase === 'code') {
        server = require('node:http').createServer((req, res) => {
          if (req.url !== '/' || req.method !== 'GET') {
            res.writeHead(404);
            res.end();
            return;
          }
          log('localhost GET', hash(proof));
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end('<title>Fixture</title><main>' + proof + '</main>');
        });
        await new Promise((r) => server.listen(0, '127.0.0.1', r));
        url = 'http://127.0.0.1:' + server.address().port + '/';
        await delay(3500);
      }
      const prompt = {
        code:
          'Verify this packing contract in the disposable fixture. Use tools strictly one by one. First use find_symbol with {"query":"pack_total"} to locate the code via Brain. Use open_url on ' +
          url +
          ' then read_page with {} to obtain the exact batch ID for the final report. Next read_file quote.py, label.py and test_packs.py. Use powershell with this exact command (no punctuation): ' +
          command +
          '\nBoth initial failures are expected. Use edit_file once per file to replace count + 5 with count * 5 in quote.py and boxes with packs in label.py. Run the exact same powershell command to verify. No other tools. Report the exact batch ID, both test outcomes and a unified diff with all changed lines in full.',
        compile:
          'Inspect the revised BlinkTest.ino with read_file, then use compile_firmware with {} once on the selected Uno to validate this two-state LED loop. Report its on and off intervals and build result. No edits, retries, uploads, or other tools.',
      }[phase];
      await chat.locator('#draft').fill(prompt);
      await chat.evaluate(() => {
        const m = (window.measurement = { lags: [], chunks: [], gaps: [], started: performance.now() });
        let then = m.started,
          lastNode;
        setInterval(() => {
          const now = performance.now();
          m.lags.push(Math.max(0, Math.round(now - then - 50)));
          then = now;
        }, 50);
        new MutationObserver(() => {
          const nodes = document.querySelectorAll('details article, article.assistant'),
            node = nodes[nodes.length - 1];
          if (!node || !node.textContent || (node.textContent.length === m.lastLength && lastNode === node))
            return;
          const t = Math.round(performance.now() - m.started);
          if (node === lastNode) m.gaps.push(t - m.chunks.at(-1));
          m.chunks.push(t);
          lastNode = node;
          m.lastLength = node.textContent.length;
        }).observe(document.querySelector('#thread'), {
          childList: true,
          subtree: true,
          characterData: true,
        });
      });
      fs.writeFileSync(path.join(store, phase + '.submitted'), new Date().toISOString(), { flag: 'wx' });
      await chat.locator('#send').click();
      const start = Date.now();
      let uid,
        started = false,
        count = 0,
        commands = 0,
        observed = 0,
        compiling = false,
        stop,
        active,
        nextSample = 0;
      while (Date.now() - start < 260000) {
        await delay(125);
        if (await modal.isVisible()) {
          const action = (await modal.locator('.dialog-message-text').innerText())
            .trim()
            .replace(/^Jcode · /, '')
            .replace(/\?$/, '');
          const detail = (await modal.locator('.dialog-message-detail').innerText())
            .replaceAll('\r', '')
            .trim();
          const name = detail.split('\n')[0];
          let ok = false;
          if (phase === 'code') {
            if (action === 'Read file') ok = [...names, 'test_packs.py'].includes(detail);
            if (names.includes(name) && action === 'Edit file') {
              const [from, to] = detail.slice(name.length + 4).split('\n+ ');
              ok = !!from && !!to && read(name).replace(from, to) === expected[name];
            }
            if (names.includes(name) && action === 'Replace file')
              ok = detail === name + '\n\n' + expected[name].trim();
            if (action === 'Run PowerShell with your Windows account') {
              verify();
              ok =
                ++commands <= 2 &&
                detail ===
                  root +
                    '\n\n' +
                    command +
                    '\n\nThis can access files outside the project. Output goes to the provider.';
            }
          }
          if (phase === 'code') {
            if (action === 'Share Brain context' && name === 'find_symbol') {
              const args = JSON.parse(detail.slice(name.length + 1));
              ok =
                args.query === 'pack_total' &&
                Object.keys(args).every((k) => ['query', 'budget'].includes(k));
            }
            if (action === 'Open in Crystal') ok = detail === url;
            if (action === 'Share visible page with agent' && name === new URL(url).origin) {
              const data = JSON.parse(detail.slice(name.length + 1));
              ok = data.text.trim() === proof && data.controls.length === 0;
            }
          }
          if (
            phase === 'compile' &&
            action === 'Read file' &&
            detail === 'BlinkTest.ino' &&
            read(detail) === before
          )
            ok = true;
          if (phase === 'compile' && !compiling && action === 'Compile for Jcode') {
            ok =
              read('BlinkTest.ino') === before &&
              detail === 'BlinkTest.ino · arduino:avr:uno\nUses installed compilers. No upload.';
            compiling = ok;
          }
          if (!ok || ++count > 12) {
            log('out of scope', hash(action), hash(detail));
            throw Error('unexpected modal');
          }
          await modal.waitFor({state:'hidden',timeout:120000});
          log('dialog closed', action, names.includes(name) ? name : '', hash(detail));
          await delay(160);
        }
        if (await chat.locator('#cancel').isVisible()) started = true;
        if (!uid && (uid = await chat.locator('#history').inputValue())) {
          fs.writeFileSync(pointerFor(phase), uid, { flag: 'wx' });
          log('session', uid);
        }
        if (compiling && !stop) {
          active = compileProcesses(pid);
          if (active.length && (!active.every(([n]) => n === 'arduino-cli.exe') || ++observed >= 3)) {
            log('compile active', active);
            stop = Date.now();
            await chat.locator('#cancel').click();
            log('stop clicked');
          }
        }
        if (Date.now() > nextSample) {
          await memory('active');
          nextSample = Date.now() + 5000;
        }
        if (started && !(await chat.locator('#cancel').isVisible())) break;
      }
      const result = await status.innerText();
      const m = await chat.evaluate(() => {
        const { lags, chunks, gaps } = window.measurement;
        const stats = (arr) => {
          arr.sort((a, b) => a - b);
          return [
            arr.length,
            arr[Math.floor(arr.length * 0.5)],
            arr[Math.floor(arr.length * 0.95)],
            arr.at(-1),
          ];
        };
        return { firstMs: chunks[0], updates: chunks.length, gapMs: stats(gaps), lagMs: stats(lags) };
      });
      const messages = await chat.locator('article.assistant').allTextContents();
      log(
        'turn',
        result,
        Date.now() - start,
        m,
        await chat.locator('#usage').innerText(),
        messages.length,
        await chat.locator('details').count(),
      );
      assert(started && uid);
      if (phase === 'compile') {
        assert(stop && result.startsWith('Cancelled'));
        log('cancel ms', Date.now() - stop);
        await delay(2700);
        assert.equal(compileProcesses(pid).length, 0);
        for (const [, id] of active) assert.throws(() => process.kill(id, 0));
        assert((await status.innerText()).startsWith('Cancelled'));
        log('compile tree gone', await chat.locator('.tool').allTextContents());
        return;
      }
      log(
        'confirmed answers',
        messages.join('').includes('quote.py'),
        messages.join('').includes(hash(dir).slice(0, 10)),
      );
      verify();
      const output = cp.spawnSync(py, ['-B', '-m', 'unittest', 'discover', '-v'], {
        cwd: root,
        encoding: 'utf8',
        env: { SystemRoot: process.env.SystemRoot },
        windowsHide: true,
        timeout: 8000,
      });
      assert.equal(output.status, 0);
      log('independent tests', output.stderr.match(/Ran \d+ tests?/)[0]);
      await review();
      assert(messages.join('').includes(hash(dir).slice(0, 10)));
      assert.equal(commands, 2);
      assert.equal(result, 'Complete · retry passed');
      return;
    }

    const uid = fs.readFileSync(pointerFor('code'), 'utf8');
    async function resume(f, deny = false) {
      const started = Date.now();
      await f.selectOption('#history', uid);
      await f.waitForFunction(
        (deny) =>
          deny
            ? document.getElementById('status').textContent.startsWith('Session is active')
            : document.getElementById('status').textContent === 'Restored',
        deny,
        { timeout: 40000 },
      );
      const msg = await f.locator('#status').innerText();
      const body = (await f.locator('article.assistant').allTextContents()).join('\n');
      log('session open', uid, msg, Date.now() - started, hash(body), body.length);
      if (deny) {
        assert.match(msg, /^Session is active in another tab or window/);
        assert.equal(body, '');
        return;
      }
      assert.equal(msg, 'Restored');
      assert.equal(await f.locator('#history').inputValue(), uid);
      assert(body.includes('quote.py') && body.includes('label.py'));
      const check = path.join(store, 'restored.sha');
      if (!fs.existsSync(check)) fs.writeFileSync(check, hash(body), { flag: 'wx' });
      assert.equal(hash(body), fs.readFileSync(check, 'utf8'));
    }
    await resume(chat);
    if (phase !== 'windows') {
      await review();
      await memory('restored');
      const processes = await app.evaluate(({ app }) => app.getAppMetrics().map((m) => m.pid));
      const memoryData = cp.execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          'Get-Process -Id ' +
            processes.join(',') +
            ' -ErrorAction SilentlyContinue | Select-Object Id,WorkingSet64,PrivateMemorySize64 | ConvertTo-Json -Compress',
        ],
        { encoding: 'utf8', windowsHide: true },
      );
      const data = JSON.parse(memoryData);
      log(
        'windows memory sample',
        data.length,
        ...['WorkingSet64', 'PrivateMemorySize64'].map((key) =>
          Math.round(data.reduce((sum, m) => sum + m[key], 0) / 1048576),
        ),
      );
      const latencies = [];
      for (let i = 0; i < 12; i++) {
        const draft = chat.locator('#draft');
        const t = Date.now();
        await draft.fill('local latency probe ' + i);
        assert.equal(await draft.inputValue(), 'local latency probe ' + i);
        latencies.push(Date.now() - t);
      }
      await chat.locator('#draft').fill('');
      log('composer round trips ms', latencies);
      return;
    }
    const getIds = () =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
          .filter((w) => w.isVisible())
          .map((w) => [w.id, w.webContents.getOSProcessId()]),
      );
    const original = await getIds();
    const spawn = cp.spawn(
      exe,
      ['--user-data-dir', path.join(dir, 'data'), '--extensions-dir', extensions, '--new-window', workspace],
      { env, cwd: path.dirname(exe), stdio: 'ignore', windowsHide: true },
    );
    const done = new Promise((r) => spawn.once('exit', r));
    let second;
    for (let i = 0; i < 100 && !second; i++) {
      await delay(250);
      for (const win of app.windows())
        if (
          win !== page &&
          (await win
            .locator('.monaco-workbench')
            .isVisible()
            .catch(() => false))
        )
          second = win;
    }
    assert(second);
    second.setDefaultTimeout(10500);
    await second.bringToFront();
    const dlg = second.locator('.monaco-dialog-box:visible').last();
    if (
      await dlg.waitFor({ timeout: 4800 }).then(
        () => true,
        () => false,
      )
    ) {
      const text = await dlg.innerText();
      assert((text.includes(root) || text.includes(workspace)) && text.includes('trust'));
      await dlg.waitFor({state:'hidden',timeout:120000});
    }
    const ids = await getIds();
    log('two windows', original, ids);
    assert(ids.length > original.length && new Set(ids.map((r) => r[1])).size >= 2);
    const s = await frame('#new', second);
    await s.locator('#new').click();
    const editor = await frame('#agent', second);
    await editor.locator('#project').filter({ hasText: 'BlinkTest' }).waitFor();
    await delay(750);
    await editor.selectOption('#agent', 'jcode');
    await editor.locator('#launch').click();
    const other = await frame('#provider', second);
    await resume(other, true);
    await memory('two windows');
    assert.equal(await chat.locator('#history').inputValue(), uid);
    await page.bringToFront();
    await page.keyboard.press('Control+w');
    await delay(2300);
    assert(
      !(await chat
        .locator('#provider')
        .isVisible()
        .catch(() => false)),
    );
    await second.bringToFront();
    await resume(other);
    await second.keyboard.press('Control+w');
    await delay(1600);
    log('transfer complete', await Promise.race([done, delay(1000).then(() => null)]));
  } catch (e) {
    log('failure', e.name, e.stack?.match(/desktop\.cjs:\d+/)?.[0] || 'unknown');
    for (const f of page?.frames() || [])
      if (
        await f
          .locator('#provider')
          .isVisible()
          .catch(() => false)
      ) {
        const status = await f
          .locator('#status')
          .innerText()
          .catch(() => '');
        if (
          /^(Complete|Working|Restored|Jcode|Session|Waiting|Provider|Request|Connection|Permission|Starting|Running|Cancelled|Reconnecting)/.test(
            status,
          )
        )
          log('status', status.slice(0, 90));
      }
    process.exitCode = 1;
  } finally {
    if (page && !page.isClosed() && !vendor && phase !== 'windows') {
      await page.keyboard.press('Control+w').catch(() => {});
      await delay(1400);
    }
    await app.close();
    server?.closeAllConnections();
    server?.close();
    log('closed');
  }
}
let server;
async function launchVendor(page, composer, agent, log) {
  const title = agent === 'claude' ? /Claude/i : /Antigravity/i;
  await composer.selectOption('#agent', agent);
  assert.equal(await composer.locator('textarea').inputValue(), '');
  await composer.locator('#launch').click();
  await delay(agent === 'claude' ? 6000 : 21000);
  const names = await page
    .locator('.tab:visible,.pane-header:visible,.composite.title:visible')
    .allTextContents();
  const accessible = await page
    .locator('iframe:visible')
    .evaluateAll((items) => items.map((i) => [i.title, i.getAttribute('aria-label'), i.name].join(' ')));
  const labels = names.concat(accessible).filter((x) => title.test(x));
  log(
    'vendor view',
    agent,
    labels.length,
    await composer
      .locator('#launch')
      .isVisible()
      .catch(() => false),
    accessible.length,
  );
  if (!labels.length)
    log(
      'vendor notice',
      names,
      accessible,
      await composer
        .locator('#hint')
        .innerText()
        .catch(() => ''),
    );
  assert(labels.length > 0);
}
start().catch((e) => {
  log('aborted', e.name);
  server?.close();
  process.exitCode = 1;
});
function compileProcesses(pid) {
  assert(Number.isSafeInteger(pid));
  const ps = [
    '$all=Get-CimInstance Win32_Process',
    '$ids=@(' + pid + ')',
    'for($i=0;$i -lt 12;$i++){ $next=@($all|Where-Object { $_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids }|Select-Object -ExpandProperty ProcessId); if(!$next.Count){break}; $ids+=$next }',
    '$all|Where-Object { $_.ProcessId -in $ids -and (($_.Name -eq "arduino-cli.exe" -and $_.CommandLine -match "\\bcompile\\b") -or $_.Name -in "avr-g++.exe","cc1plus.exe","avr-gcc.exe","cc1.exe","avr-as.exe") } | ForEach-Object { $_.Name+" "+$_.ProcessId }',
  ].join(';');
  const out = cp.execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-Command', ps], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 8000,
  });
  return out
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => {
      const [name, id] = l.split(' ');
      return [name, Number(id)];
    });
}
