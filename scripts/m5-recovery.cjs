'use strict';
const { base, start, sample, wait, dump: save } = require('./m5-desktop.cjs');
const repeat = process.argv.includes('--repeat');
const dump = (name, value) => save(repeat ? 'repeat-' + name : name, value);
const rc = process.argv.includes('--installed');
const dir = rc
  ? require('node:path').join(base, 'installed/resources/app/extensions/crystal-foundation/brain')
  : require('./m3-fixture.cjs').dir;
const { Brain } = require(dir + '/store.cjs');
const { identity, hash } = require(dir + '/scope.cjs');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const isolated = process.argv.includes('--fixture');
const home = path.join(base, (repeat ? 'repeat-' : '') + (isolated ? 'fixture-recovery' : 'recovery'));
const root = path.join(
  isolated ? require('./m3-fixture.cjs').root : home,
  rc ? 'recovery-lab-rc1-' + (repeat ? 'b' : 'a') : 'recovery-lab',
);
const data = isolated ? path.resolve('.crystal-local/m1-runtime/user-data') : path.join(home, 'data');
const storage = path.join(data, 'User/globalStorage/crystal.crystal-foundation');
const stage = process.argv[2];
assert.ok(['trust', 'await', 'index', 'write', 'mode', 'verify', 'reconcile'].includes(stage));
if (isolated) {
  const probe = execFileSync(
    'pwsh',
    [
      '-NoProfile',
      '-Command',
      "(Get-CimInstance Win32_Process -Filter \"Name='Crystal.exe'\" | Where-Object {$_.CommandLine.Contains('m1-runtime')}).Count",
    ],
    { encoding: 'utf8', windowsHide: true },
  );
  assert.equal(Number(probe), 0, 'Close the isolated desktop first');
  assert.ok(
    !fs.readdirSync(storage).some((p) => p.startsWith('integration-')),
    'Revoke fixture grants first',
  );
}
const refs = Array.from({ length: 12 }, (_, i) => 'source' + i + '.ts');
const write = (p, t) => fs.writeFileSync(path.join(root, p), t, { flag: 'wx' });
if (stage === 'trust') {
  assert.ok(!fs.existsSync(root));
  fs.mkdirSync(home);
  fs.mkdirSync(root);
  execFileSync('git', ['-C', root, 'init', '-q', '--template=', '-b', 'main']);
  write('prior.ts', 'export const prior=1;');
  for (const p of refs)
    write(p, 'export const evidence=1;\n' + '// supporting project evidence\n'.repeat(15500));
}
assert.equal(fs.realpathSync(root), root);
const file = path.join(storage, identity(root).key + '.sqlite');
if (stage === 'trust') assert.ok(!fs.existsSync(file), 'Fresh database required');
function inspect() {
  if (!fs.existsSync(file)) return {};
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const scalar = (sql) => Object.values(db.prepare(sql).get())[0];
    if (!scalar('PRAGMA user_version')) return {};
    return {
      total: scalar('select count(*) from files'),
      previous: scalar(
        "select count(*) from memory where status='verified' and body='Previous reviewed decision'",
      ),
      proposals: scalar("select count(*) from memory where status='proposal'"),
      sources: scalar('select count(*) from sources'),
      updated: JSON.parse(scalar('select data from meta') || '{}').updated,
    };
  } finally {
    db.close();
  }
}
async function run() {
  if (stage === 'index' && inspect().total === 13 && !fs.existsSync(path.join(root, 'group0'))) {
    const b = new Brain({ root, storage, trusted: true });
    try {
      b.scan();
      if (!inspect().previous) {
        const id = b.write({
          action: 'create',
          kind: 'decision',
          body: 'Previous reviewed decision',
          paths: ['prior.ts'],
        });
        b.write({ action: 'verify', id });
      }
    } finally {
      b.close();
    }
    require('./m5-index.cjs').generate(root, 12000);
  }
  const prior = inspect();
  if (!['trust', 'await'].includes(stage)) assert.equal(prior.previous, 1);
  const launched = Date.now();
  const { app, page, pid, startupMs } = await start(home, root, false, data);
  try {
    const record = { stage, pid, startupMs, prior, isolatedFixture: isolated };
    console.log(record);
    const bar = page.locator('.part.statusbar');
    await page.waitForFunction(() => document.title.includes('recovery-lab'));
    if (['trust', 'await'].includes(stage)) {
      await wait(3000);
      console.log(
        'trust UI',
        (await page.locator('body').innerText()).match(
          /Restricted Mode|Trust Folder|Yes, I trust|Manage Workspace Trust|trust the authors|trust this folder/gi,
        ),
      );
      if (
        (await bar.innerText()).includes('Restricted Mode') &&
        !(await page.getByText(/trust the authors/i).count())
      ) {
        await page.keyboard.press('F1');
        const box = page.locator('.quick-input-widget:visible');
        await box.locator('input:visible').fill('>Workspaces: Manage Workspace Trust');
        await box
          .getByRole('option', { name: /Manage Workspace Trust/ })
          .first()
          .click();
      }
      for (let i = 0; i < 720 && !page.isClosed(); i++) {
        if (inspect().total === 13) {
          record.ready = inspect();
          dump('recovery-trust', record);
          console.log('Ready');
          return;
        }
        if (i === 5)
          console.log('Workspace Trust dialog', await page.getByText(/Do you trust the authors/i).count());
        await wait(1000);
      }
      throw Error('Waiting for trusted indexing');
    }
    await exercise({ app, page, pid, record, bar, launched });
  } finally {
    if (!page.isClosed()) await app.close().catch(() => {});
  }
}
run().catch((e) => {
  console.error(
    e.message.slice(0, 180),
    e.stack.split('\n').find((s) => s.includes('m5-recovery')),
  );
  process.exitCode = 1;
});

async function exercise({ app, page, pid, record, bar, launched }) {
  const widget = page.locator('.quick-input-widget:visible'),
    input = widget.locator('input:visible');
  const mode = async () =>
    /Vibe Mode/.test(await bar.innerText())
      ? 'vibe'
      : /Developer Mode/.test(await bar.innerText())
        ? 'developer'
        : 'unknown';
  const command = async (label, enter = true) => {
    await page.locator('.part.activitybar [role=tab]').first().focus();
    await page.keyboard.press('F1');
    await input.fill('>' + label);
    const choice = widget.getByRole('option', { name: new RegExp('^' + label) }).first();
    await choice.waitFor();
    if (enter) await choice.click();
  };
  const logs = path.join(data, 'logs');
  for (let i = 0; i < 80; i++) {
    const log = path.join(logs, fs.readdirSync(logs).sort().at(-1), 'window1/exthost/exthost.log');
    const match =
      fs.existsSync(log) && fs.readFileSync(log, 'utf8').match(/Extension host with pid (\d+) started/);
    if (match) {
      record.extensionHost = Number(match[1]);
      break;
    }
    await wait(150);
  }
  const host = record.extensionHost;
  assert.ok(host && host !== pid);
  const owned = await app.evaluate(({ app }) => app.getAppMetrics().map((m) => m.pid));
  assert.ok(owned.includes(pid) && owned.includes(host));
  const verified = execFileSync(
    'pwsh',
    [
      '-NoProfile',
      '-Command',
      "$p=Get-CimInstance Win32_Process -Filter \"Name='Crystal.exe' AND ParentProcessId=" +
        pid +
        ' AND ProcessId=' +
        host +
        '";$p.ExecutablePath',
    ],
    { windowsHide: true, encoding: 'utf8' },
  ).trim();
  assert.equal(
    verified,
    rc
      ? path.join(base, 'installed/Crystal.exe')
      : path.resolve('.crystal-local/VSCode-win32-x64/Crystal.exe'),
  );
  const kill = () => {
    assert.equal(app.process().exitCode, null);
    const t = performance.now();
    process.kill(host, 'SIGKILL');
    process.kill(pid, 'SIGKILL');
    record.killMs = +(performance.now() - t).toFixed(2);
  };
  const snapshot = () => {
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      const integrity = db.prepare('pragma integrity_check').get().integrity_check;
      const state = inspect();
      assert.equal(integrity, 'ok');
      assert.equal(state.previous, 1);
      assert.equal(state.sources, 1 + 12 * state.proposals);
      assert.ok([13, 12013].includes(state.total));
      return { ...state, integrity };
    } finally {
      db.close();
    }
  };
  async function ended() {
    await wait(1800);
    for (const p of [host, pid]) assert.throws(() => process.kill(p, 0));
    record.stopped = true;
    record.reopened = snapshot();
    dump('recovery-' + stage, record);
    console.log(record.reopened);
  }
  async function stopWriter(ms) {
    const db = new DatabaseSync(file);
    db.exec('PRAGMA busy_timeout=0');
    const until = Date.now() + ms;
    try {
      while (Date.now() < until) {
        try {
          db.exec('BEGIN IMMEDIATE; ROLLBACK');
        } catch (e) {
          if (e.errcode !== 5) throw e;
          kill();
          record.writerBusy = true;
          break;
        }
        await wait(stage === 'index' ? 30 : 1);
      }
    } finally {
      db.close();
    }
    assert.equal(record.writerBusy, true, 'No competing SQLite writer observed');
    await ended();
  }
  if (stage === 'index') {
    await stopWriter(20000);
    return;
  }
  const samples = [];
  const indexStart = Date.now();
  for (let i = 0; i < 1200; i++) {
    const state = inspect();
    if (state.total === 12013 && state.updated > record.prior.updated) break;
    if (rc && i === 4 && stage === 'reconcile') {
      const t = Date.now();
      await command('Crystal Brain: Preview Task Context for Manual Sharing');
      await page
        .getByText(/Indexing in progress/)
        .first()
        .waitFor();
      record.busyMs = Date.now() - t;
    }
    if (i === 4 && stage !== 'verify' && stage !== 'reconcile') {
      const t = Date.now();
      await command('Crystal: Show Diagnostics');
      await page
        .getByText('Crystal Diagnostics', { exact: true })
        .first()
        .waitFor({ timeout: 8000 })
        .catch(() => {});
      record.diagnosticsMs = Date.now() - t;
      record.visibleDiagnostics = await page
        .getByText('Crystal Diagnostics', { exact: true })
        .first()
        .isVisible();
    }
    samples.push(await sample(app));
    if (i % 40 === 0) console.log('waiting', i, Date.now() - indexStart, state.total);
    await wait(250);
  }
  record.waitMs = Date.now() - indexStart;
  if (rc) record.totalMs = Date.now() - launched;
  record.sampleCount = samples.length;
  if (samples.length)
    record.load = {
      peakMiB: Math.max(...samples.map((s) => s.wsMiB)),
      cpu: samples.map((s) => s.cpuPercent),
    };
  record.reconciled = snapshot();
  if (record.reconciled.total !== 12013) dump('recovery-' + stage + '-load', record);
  assert.equal(record.reconciled.total, 12013);
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const files = db.prepare('select path,hash from files').all();
    for (const f of files) assert.equal(hash(fs.readFileSync(path.join(root, f.path))), f.hash);
    record.matched = files.length;
  } finally {
    db.close();
  }
  await wait(600);
  record.mode = await mode();
  console.log('reconciled', record.matched, record.mode);
  if (stage === 'write') {
    await command('Crystal Brain: Manage Project Memory');
    const choose = async (label) => widget.getByText(label, { exact: true }).first().click();
    await choose('Create proposal');
    await choose('decision');
    for (const [title, value] of [
      ['Record and rationale', 'Interrupted proposal'],
      ['Supporting paths', refs.join('|')],
    ]) {
      await widget.getByText(new RegExp(title)).first().waitFor();
      await input.fill(value);
      await input.press('Enter');
    }
    await choose('human');
    await stopWriter(4000);
    return;
  }
  if (stage === 'mode') {
    assert.equal(record.mode, 'developer');
    await command('Crystal: Vibe Mode', false);
    const t = performance.now();
    await input.press('Enter');
    record.trigger = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const start = performance.now();
          const inspect = () => {
            const mode = document.querySelector('.part.statusbar')?.innerText.includes('Vibe Mode');
            const navigation = [...document.querySelectorAll('[role=tree]')].some(
              (el) =>
                el.getAttribute('aria-label') === 'Vibe Workspace' && el.getBoundingClientRect().width > 0,
            );
            if (mode || navigation || performance.now() - start > 1500) {
              observer.disconnect();
              resolve({ mode, navigation });
              return;
            }
          };
          const observer = new MutationObserver(inspect);
          observer.observe(document.body, {
            subtree: true,
            childList: true,
            characterData: true,
            attributes: true,
          });
          inspect();
          setTimeout(inspect, 1600);
        }),
    );
    record.dispatchMs = +(performance.now() - t).toFixed(2);
    kill();
    await ended();
    return;
  }
  if (stage === 'verify') {
    assert.ok(['developer', 'vibe'].includes(record.mode));
    if (record.mode === 'vibe') {
      await command('Crystal: Developer Mode');
      await wait(900);
    }
    await command('Crystal: Vibe Mode');
    const tree = page.getByRole('tree', { name: 'Vibe Workspace', exact: true });
    await tree.waitFor();
    await wait(700);
    record.unavailable = await tree.getByText('Unavailable', { exact: true }).count();
    assert.equal(record.unavailable, 2);
    await tree.getByText('Attach context manually', { exact: true }).click();
    await input.waitFor();
    await input.press('Escape');
    record.manualPrompt = true;
    await command('Crystal: Developer Mode');
    await wait(700);
    assert.equal(await mode(), 'developer');
    record.roundTrip = true;
    async function probe() {
      const t = performance.now();
      await command('Crystal Brain: Manage Project Memory');
      await widget.getByText('Create proposal', { exact: true }).waitFor();
      const elapsedMs = Math.round(performance.now() - t);
      await page.keyboard.press('Escape');
      await widget.waitFor({ state: 'hidden' });
      return elapsedMs;
    }
    const lock = () => {
      const db = new DatabaseSync(file);
      db.exec('PRAGMA busy_timeout=0');
      try {
        db.exec('BEGIN IMMEDIATE;ROLLBACK');
        return false;
      } catch (e) {
        if (e.errcode === 5) return true;
        throw e;
      } finally {
        db.close();
      }
    };
    await wait(2200);
    record.idlePickerMs = await probe();
    assert.ok(!lock());
    record.idle = await sample(app);
    const last = inspect().updated,
      t = Date.now();
    await command('Crystal Brain: Rebuild Project Index');
    for (let i = 0; i < 40 && !lock(); i++) await wait(50);
    record.busyBefore = lock();
    record.loadPickerMs = await probe();
    record.busyAfter = lock();
    record.rebuildSamples = [];
    while (inspect().updated === last && Date.now() - t < 180000) {
      record.rebuildSamples.push(await sample(app));
      await wait(500);
    }
    record.rebuildWallMs = Date.now() - t;
    const check = new DatabaseSync(file, { readOnly: true });
    const meta = JSON.parse(check.prepare('SELECT data FROM meta').get().data);
    check.close();
    record.rebuild = { parsed: meta.parsed, elapsedMs: meta.elapsedMs };
    record.final = snapshot();
    dump('recovery-' + stage, record);
    assert.equal(record.rebuild.parsed, 12013);
    assert.ok(record.busyBefore && record.busyAfter);
  }
  dump('recovery-' + stage, record);
}
