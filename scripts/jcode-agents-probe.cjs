'use strict';
const { profile, launch } = require('./m7-desktop.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { _electron } = require('../.crystal-local/m1-code-oss/node_modules/playwright');
const live = process.argv[3] === '--approved-single-turn';
async function authorizedLaunch(stage, dir, folder) {
  assert.equal(stage, 'c-37');
  const lab = path.dirname(dir);
  const inventory = fs.readFileSync(path.join(lab, 'payload-c-37.json'));
  assert.equal(
    require('node:crypto').createHash('sha256').update(inventory).digest('hex'),
    'bc7a7e929e0cd5c681116dc2a022ad9ff45bb3d5d8158b8ff8efd99568a808bc',
  );
  const exe = path.join(lab, 'package-' + stage, 'Crystal.exe');
  const env = { ...process.env };
  assert.ok(env.VILAO_API_KEY);
  for (const k of Object.keys(env))
    if (/^(ANTHROPIC|CLAUDE|ANTIGRAVITY|GOOGLE|GEMINI|AGY)_/i.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({
    executablePath: exe,
    cwd: path.dirname(exe),
    env,
    args: [
      '--user-data-dir',
      path.join(dir, 'data'),
      '--extensions-dir',
      path.join(dir, 'extensions'),
      folder,
    ],
  });
  try {
    const page = await app.firstWindow();
    assert.deepEqual(
      await app.evaluate(({ app }) => ['exe', 'userData'].map((k) => app.getPath(k).toLowerCase())),
      [exe, path.join(dir, 'data')].map((x) => x.toLowerCase()),
    );
    await page.locator('.monaco-workbench').waitFor();
    return { app, page };
  } catch (e) {
    await app.close();
    throw e;
  }
}
(async () => {
  const dir = profile(),
    stage = process.argv[2];
  console.log(path.basename(dir));
  const folder = path.join(dir, 'EmptyProbe');
  fs.mkdirSync(folder);
  require('node:child_process').execFileSync('git', ['init', '-q', folder], { windowsHide: true });
  const { app, page } = await (live ? authorizedLaunch : launch)(stage, dir, folder);
  try {
    page.setDefaultTimeout(12000);
    await page
      .getByText(/^Continue without Signing In$/i)
      .first()
      .click({ timeout: 6000 })
      .catch(() => {});
    await page.waitForTimeout(700);
    await page.keyboard.press('Escape');
    const button = page.locator('.part.statusbar').getByText('Vibe Mode', { exact: true }).first();
    await button.waitFor();
    if (process.argv[3] === '--shortcut') {
      await page.waitForTimeout(900);
      await page.locator('.part.statusbar').focus();
    }
    const [p] = await Promise.all([
      app.waitForEvent('window', { timeout: 20000 }),
      process.argv[3] === '--shortcut' ? page.keyboard.press('Control+Alt+1') : button.click(),
    ]);
    await p.locator('.monaco-workbench').waitFor();
    p.setDefaultTimeout(15000);
    await p
      .getByText('Continue Without Signing In', { exact: true })
      .click({ timeout: 6000 })
      .catch(() => {});
    await p.getByRole('button', { name: 'Workspace: EmptyProbe', exact: true }).waitFor();
    await p.getByRole('button', { name: 'Pick Session Type, Jcode', exact: true }).waitFor();
    await p.getByRole('button', { name: 'Models, deepseek-v4.1-flash', exact: true }).waitFor();
    assert.deepEqual(fs.readdirSync(folder), ['.git']);
    console.log('Vibe Mode -> Agents -> EmptyProbe -> Jcode -> deepseek-v4.1-flash');
    await p.waitForTimeout(2300);
    const editor = p.locator('.interactive-input-part .monaco-editor:visible').first();
    await editor.click();
    await p.keyboard.insertText('Reply with exactly AGENTS_JCODE_OK.');
    await editor
      .getByText(/AGENTS_JCODE_OK/)
      .first()
      .waitFor();
    const send = p.getByRole('button', { name: /^Send\b/ }).first();
    await send.click({ trial: true });
    const checkIcon = process.argv[3] === '--icon';
    if (checkIcon) {
      assert.ok(!live);
      await p.evaluate((mark) => {
        const observer = new MutationObserver(() => {
          const logo = document.querySelector('.chat-working-progress > .chat-progress-icon > .chat-working-logo');
          if (!logo || !logo.children.length) return;
          const style = getComputedStyle(logo);
          const box = logo.getBoundingClientRect();
          if (!box.width || !box.height || style.visibility !== 'visible') return;
          window.crystalIconCheck = {
            crystal: style.backgroundImage.includes(mark),
            upstreamHidden: Array.from(logo.children).every(child => getComputedStyle(child).display === 'none'),
            glyphHidden: getComputedStyle(logo.parentElement, '::before').display === 'none',
            width: box.width, height: box.height
          };
          observer.disconnect();
        });
        observer.observe(document.body, {childList:true, subtree:true, attributes:true});
      }, fs.readFileSync('branding/crystal-symbol.svg').toString('base64'));
    }
    if (live)
      fs.writeFileSync(
        path.join(path.dirname(dir), 'jcode-agents-one-turn.lock'),
        JSON.stringify({ stage, profile: path.basename(dir), time: new Date() }),
        { flag: 'wx' },
      );
    await send.click();
    console.log('Submitted once');
    await p.waitForTimeout(2200);
    if (checkIcon) {
      const check = await p.evaluate(() => window.crystalIconCheck);
      console.log(check);
      assert.ok(check?.crystal && check.upstreamHidden && check.glyphHidden);
    }

    await p.waitForFunction(
      () =>
        /sendFailed|Configure VILAO_API_KEY|\nAGENTS_JCODE_OK\s*\n|Jcode request failed/.test(
          document.body.innerText,
        ),
      null,
      { timeout: live ? 375000 : 25000 },
    );
    const body = await p.locator('body').innerText();
    assert.ok(body.includes('Chat with Jcode'));
    assert.ok(
      live
        ? /\nAGENTS_JCODE_OK\s*\n/.test(body) && !body.includes('sendFailed')
        : body.includes('Configure VILAO_API_KEY'),
    );
    if (live) {
      await p
        .locator('.interactive-response')
        .getByText('AGENTS_JCODE_OK', { exact: true })
        .first()
        .waitFor();
      await p
        .getByRole('button', { name: /^Send\b/ })
        .first()
        .waitFor();
      await p.waitForTimeout(2000);
    }
    console.log(live ? 'PASS native response AGENTS_JCODE_OK' : 'PASS offline missing-key error');
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.log(live ? 'Check isolated result. Do not retry.' : e.message.slice(0, 350));
  process.exitCode = 1;
});
