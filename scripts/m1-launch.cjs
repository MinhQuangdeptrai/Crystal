// Reuse the pinned Code - OSS Playwright build. No video, tracing or screenshots.
const { _electron } = require('../.crystal-local/m1-code-oss/node_modules/playwright');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../.crystal-local/m1-runtime');
const fixture = path.join(root, 'fixture');
const executablePath = path.resolve(root, '../VSCode-win32-x64/Crystal.exe');

async function launch({ disableVendors = false, installed = false, m7Stage } = {}) {
  if (path.resolve(process.env.CLAUDE_CONFIG_DIR || '') !== path.join(root, 'claude-config'))
    throw Error('Isolated environment missing');
  for (const p of [
    root,
    fixture,
    path.join(root, 'user-data'),
    path.join(root, 'extensions'),
    process.env.CLAUDE_CONFIG_DIR,
  ])
    if (fs.realpathSync(p).toLowerCase() !== p.toLowerCase()) throw Error('Unexpected profile redirect');
  const started = Date.now();
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  if (m7Stage && (!/^c(?:-[1-9]\d*)?$/.test(m7Stage) || installed)) throw Error('Unexpected M7 package');
  const target = m7Stage
    ? path.resolve(root, '../m7/package-' + m7Stage + '/Crystal.exe')
    : installed ? path.resolve(root, '../rc1/installed/Crystal.exe') : executablePath;
  const app = await _electron.launch({
    executablePath: target,
    cwd: path.dirname(target),
    env,
    timeout: 60000,
    args: [
      '--user-data-dir',
      path.join(root, 'user-data'),
      '--extensions-dir',
      path.join(root, 'extensions'),
      ...(disableVendors
        ? ['--disable-extension', 'anthropic.claude-code', '--disable-extension', 'google.google-antigravity']
        : []),
      fixture,
    ],
  });
  const page = await app.firstWindow({ timeout: 60000 });
  await page.locator('.monaco-workbench').waitFor({ timeout: 60000 });
  await page.waitForFunction(() => / - fixture - Crystal(?: 0\.2 Alpha)?$/.test(document.title), null, {
    timeout: 30000,
  });
  page.setDefaultTimeout(5000);
  const result = { pid: app.process().pid, windowFound: true, started, readyMs: Date.now() - started };
  fs.appendFileSync(path.join(root, 'startup.jsonl'), JSON.stringify(result) + '\n');
  console.log(JSON.stringify(result));
  return { app, page };
}
module.exports = { launch, root };

// Explicit operator commands only. Starting a test never submits a prompt.
async function session() {
  const live = process.argv.includes('--live');
  const { app, page } = await launch();
  const check = require('./m1-views.cjs');
  const lines = require('node:readline').createInterface({ input: process.stdin });
  app.once('close', () => lines.close());
  console.log('diagnostics | agy | claude | status/evidence <vendor> <1|2> | quit');
  if (live) console.log('Live mode: draft or send <vendor> <1|2>');
  for await (const line of lines) {
    const [action, vendor, n] = line.trim().split(/\s+/);
    try {
      switch (action) {
        case 'diagnostics':
          await page.keyboard.press('F1');
          await page.locator('.quick-input-widget input:visible').fill('>Crystal: Show Diagnostics');
          await page.getByRole('option', { name: /^Crystal: Show Diagnostics/ }).click();
          break;
        case 'agy':
          await page.getByRole('tab', { name: 'Antigravity', exact: true }).click();
          break;
        case 'claude':
          await page.getByRole('button', { name: 'Claude Code: Open', exact: true }).first().click();
          break;
        case 'quit':
          await app.close();
          return;
        default:
          if (!['status', 'evidence'].includes(action) && !live) throw Error('Live commands disabled');
          console.log(await check(page, { action, vendor, turn: Number(n) }));
      }
    } catch {
      console.error(
        'Check incomplete. Inspect the fixture or pending approval. Never retry an uncertain send.',
      );
    }
  }
}
if (require.main === module)
  session().catch(() => {
    console.error('Isolated Crystal launch failed');
    process.exitCode = 1;
  });
