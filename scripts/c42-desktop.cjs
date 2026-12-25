'use strict';
// No live mode. Only the fixture credential resolver is substituted, in this
// separate Node process. The packaged host, editor, trust checks and SDK are real.
const { profile, launch, lab } = require('./m7-desktop.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http'),
  assert = require('node:assert/strict');
const stage = process.argv[2] || 'c-42';
const dir = profile();
const folder = path.join(dir, 'Probe42');
const data = path.join(dir, 'data');
const settings = path.join(data, 'User/settings.json');
const ext = path.resolve('extensions/crystal-foundation/jcode');
const marker = require('node:crypto').randomBytes(8).toString('hex');
const stats = { stage, fixture: path.basename(dir), requests: 0 };
const now = () => Math.round(performance.now());
async function run() {
  if (!fs.existsSync(folder)) {
    fs.mkdirSync(folder);
    require('node:child_process').execFileSync('git', ['init', '-q', folder], { windowsHide: true });
    fs.writeFileSync(
      settings,
      JSON.stringify({
        ...JSON.parse(fs.readFileSync(settings)),
        'security.workspace.trust.startupPrompt': 'always',
        'window.confirmBeforeClose': 'never',
        'window.restoreWindows': 'none',
        'window.dialogStyle': 'custom',
      }),
    );
  }
  console.log(stats.fixture);
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    if (req.method !== 'POST') {
      stats.discovery = (stats.discovery || 0) + 1;
      return res.writeHead(404).end();
    }
    const n = ++stats.requests;
    if (!body.includes('latency42') || n > 2) return res.writeHead(400).end();
    if (n === 2) {
      const messages = JSON.stringify(JSON.parse(body).messages);
      stats.priorCopies = messages.split(marker).length - 1;
      stats.promptCopies = messages.split('latency42').length - 1;
      if (!messages.includes('continue42') || stats.priorCopies !== 1 || stats.promptCopies !== 1)
        return res.writeHead(400).end();
    }
    const frame = (delta, finish_reason = null) =>
      res.write(
        'data: ' +
          JSON.stringify({
            id: 'chatcmpl-probe',
            object: 'chat.completion.chunk',
            choices: [{ index: 0, delta, finish_reason }],
          }) +
          '\n\n',
      );
    res.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'close' });
    frame({ role: 'assistant', content: n === 1 ? marker : 'restored42' });
    setTimeout(() => {
      frame({ content: ' done' });
      frame({}, 'stop');
      res.end('data: [DONE]\n\n');
    }, 650);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/v1';
  const gateway = require(path.join(ext, 'providers.cjs'));
  gateway.normalize = (url) => {
    assert.equal(url, base);
    return base;
  };
  const { serveBridge } = require(path.join(ext, 'agents-bridge.cjs'));
  const bridge = serveBridge({
    storageDir: data,
    profiles: {
      all: () => [{ id: 'vilao-env', name: 'offline', base, models: ['deepseek-v4.1-flash'] }],
      credential: async () => 'offline-only',
    },
  });
  let app;
  try {
    await bridge.ready;
    const start = now();
    async function open() {
      const desktop = await launch(stage, dir, folder);
      app = desktop.app;
      const page = desktop.page;
      const pid = app.process().pid;
      if (!stats.pid) stats.pid = pid;
      else {
        assert.notEqual(stats.pid, pid);
        stats.restartPid = pid;
      }
      await page
        .getByText(/^Continue without Signing In$/i)
        .first()
        .click({ timeout: 4000 })
        .catch(() => {});
      if (await page.getByText('Make It Yours', { exact: true }).count()) await page.keyboard.press('Escape');
      const dialog = page.locator('.monaco-dialog-box:visible');
      if (await dialog.count()) {
        console.log('manual workspace decision required');
        await dialog.first().waitFor({ state: 'hidden', timeout: 240000 });
      }
      const [p] = await Promise.all([
        app.waitForEvent('window', { timeout: 30000 }),
        page.locator('.part.statusbar').getByText('Vibe Mode', { exact: true }).first().click(),
      ]);
      await p.locator('.monaco-workbench').waitFor();
      await p
        .getByText(/^Continue without Signing In$/i)
        .first()
        .click({ timeout: 4000 })
        .catch(() => {});
      for (const name of ['Workspace: Probe42', 'Pick Session Type, Jcode', 'Models, deepseek-v4.1-flash'])
        await p.getByRole('button', { name, exact: true }).waitFor({ timeout: 30000 });
      return p;
    }
    const p = await open();
    stats.readyMs = now() - start;
    const metrics = () =>
      app.evaluate(({ app }) => app.getAppMetrics().reduce((sum, p) => sum + p.memory.workingSetSize, 0));
    stats.beforeKiB = await metrics();
    const ed = p.locator('.interactive-input-part .monaco-editor:visible').first();
    await ed.locator('.view-lines').first().click();
    await p.keyboard.insertText('latency42');
    await ed
      .getByText(/latency42/)
      .first()
      .waitFor();
    const btn = p.getByRole('button', { name: /^Send\b/ }).first();
    await btn.click({ trial: true });
    const t = now();
    await btn.click();
    const response = p.locator('.interactive-response').last();
    await response.getByText(new RegExp(marker)).first().waitFor({ timeout: 30000 });
    stats.firstRenderedMs = now() - t;
    await response
      .getByText(new RegExp(marker + ' done'))
      .first()
      .waitFor();
    await p
      .getByRole('button', { name: /^(Stop|Cancel)\b/i })
      .first()
      .waitFor({ state: 'hidden' });
    stats.completeMs = now() - t;
    stats.afterKiB = await metrics();
    assert.equal(stats.requests, 1);
    const sessions = path.join(data, 'crystal-agents-jcode/sessions');
    const turns = fs
      .readdirSync(sessions)
      .filter((n) => n.endsWith('.json'))
      .flatMap((n) => JSON.parse(fs.readFileSync(path.join(sessions, n))).turns);
    assert.ok(
      turns.some(
        (turn) => turn.state === 'complete' && turn.responseParts.some((r) => r.content === marker + ' done'),
      ),
    );
    await p.waitForTimeout(3500);
    stats.settledKiB = await metrics();
    const beforeClose = now();
    const firstFile = path.join(
      sessions,
      fs.readdirSync(sessions).find((n) => n.endsWith('.json')),
    );
    const uid = JSON.parse(fs.readFileSync(firstFile)).uid;
    const kill = setTimeout(() => {
      stats.forcedClose = true;
      app.process().kill();
    }, 18000);
    try {
      await app.close();
    } finally {
      clearTimeout(kill);
    }
    assert(!stats.forcedClose);
    stats.firstCloseMs = now() - beforeClose;
    app = undefined;
    const restored = await open();
    await restored
      .getByText(/latency42/)
      .first()
      .click({ timeout: 18000 });
    await restored
      .locator('.interactive-response')
      .getByText(new RegExp(marker))
      .first()
      .waitFor({ timeout: 18000 });
    const input = restored.locator('.interactive-input-part .monaco-editor:visible').first();
    await input.locator('.view-lines').first().click();
    await restored.keyboard.insertText('continue42');
    await input
      .getByText(/continue42/)
      .first()
      .waitFor();
    const follow = now();
    await restored
      .getByRole('button', { name: /^Send\b/ })
      .first()
      .click();
    await restored
      .locator('.interactive-response')
      .getByText(/restored42 done/)
      .first()
      .waitFor({ timeout: 30000 });
    stats.followupMs = now() - follow;
    await restored.waitForTimeout(3500);
    const saved = JSON.parse(fs.readFileSync(firstFile));
    assert.equal(saved.uid, uid);
    assert.equal(saved.turns.length, 2);
    assert.equal(saved.turns[1].state, 'complete');
    assert.equal(stats.requests, 2);
    stats.restoredTurns = saved.turns.length;
  } finally {
    const t = now();
    if (app) {
      const timeout = setTimeout(() => {
        stats.forcedClose = true;
        app.process().kill();
      }, 18000);
      try {
        await app.close();
      } finally {
        clearTimeout(timeout);
      }
    }
    stats.closeMs = now() - t;
    bridge.dispose();
    server.closeAllConnections();
    server.close();
    console.log(JSON.stringify(stats));
    assert(!stats.forcedClose);
  }
}
run().catch((e) => {
  console.error(
    e.name,
    e.stack
      .split('\n')
      .filter((x) => x.includes('c42-desktop.cjs'))
      .join(' '),
  );
  process.exitCode = 1;
});
