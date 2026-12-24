'use strict';
// Operator-driven, isolated fixture. Each send is reserved before clicking the official composer.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { launch } = require('./m1-launch.cjs');
const { select, get, state, history, clean } = require('./m3-live.cjs');
const { setup, expected, root, storage, dir, run } = require('./m3-fixture.cjs');
const { configure } = require(dir + '/configure.cjs');
const { descriptor } = require(dir + '/integration.cjs');
const folder = path.join(run, 'explicit');
const file = (name) => path.join(folder, name + '.json');
const read = (name) => JSON.parse(fs.readFileSync(file(name)));
const save = (name, value) => fs.writeFileSync(file(name), JSON.stringify(value), { flag: 'wx' });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const phase = process.argv[2];
const grant = descriptor(storage, root, 'claude');
const manual = phase === 'manual';
const agent = 'claude';
const query = 'warehouse dispatch routing';
function check(condition, message) {
  if (!condition) throw Error(message);
}
function snapshot() {
  const hash = createHash('sha256');
  for (const item of ['.mcp.json', '.claude', '.agents', 'GEMINI.md', 'AGENTS.md', 'CLAUDE.md']) {
    const p = path.join(root, item);
    if (!fs.existsSync(p)) continue;
    const files = fs.statSync(p).isDirectory()
      ? fs
          .readdirSync(p, { recursive: true })
          .sort()
          .map((f) => path.join(p, f))
      : [p];
    for (const f of files)
      if (fs.statSync(f).isFile()) hash.update(path.relative(root, f)).update(fs.readFileSync(f));
  }
  return hash.digest('hex');
}
function prepare() {
  const options = { root, storage, agent, node: process.execPath, mcpOnly: true };
  if (phase === 'prepare') {
    fs.mkdirSync(folder);
    save('original', { fingerprint: snapshot() });
    setup('control', true);
    configure({ ...options, enable: true });
    save('configured', { fingerprint: snapshot() });
  } else {
    if (phase === 'detach') {
      check(snapshot() === read('configured').fingerprint, 'Configuration changed');
      configure({ ...options, enable: false });
      const prior = expected();
      setup('updated', true);
      check(expected().tag !== prior.tag && prior.scope === expected().scope, 'Expected new value');
    }
    check(snapshot() === read('original').fingerprint && !fs.existsSync(grant), 'Registration not restored');
    if (phase === 'cleanup') {
      setup('stale', true);
      setup('cleanup', true);
    }
    save(phase, { unchanged: true, at: Date.now() });
    console.log('Original instruction and configuration files match');
  }
}
async function session() {
  const { app, page } = await launch();
  const { tag, status, scope } = expected();
  check(status === 'verified', 'Expected reviewed knowledge');
  const question = manual
    ? 'Use only the attached project data. No tools. Return the reviewed routing prefix and its source filename on one line as ATTACHED=<prefix>|<filename>.'
    : 'Use the crystal_brain MCP tool build_task_context with query "warehouse dispatch routing" now. Discover the tool if deferred. Use only that result, no files or shell. Return the reviewed routing prefix and its source filename on one line as RETRIEVED=<prefix>|<filename>.';
  const verify = () => {
    check(snapshot() === read(manual ? 'original' : 'configured').fingerprint, 'Fixture changed');
    check(manual ? !fs.existsSync(grant) : JSON.parse(fs.readFileSync(grant)).mcpOnly, 'Wrong MCP state');
    check(expected().tag === tag && expected().status === 'verified', 'Decision changed');
  };
  let draft;
  async function send() {
    verify();
    check(process.argv.includes('--live') && !fs.existsSync(file(phase)), 'Unapproved or reserved');
    const { fresh } = await select(page, agent);
    const current = await state(page, agent);
    check(!current.draft && !current.pending && !current.busy, 'Composer is not idle');
    if (!current.text.includes('What to do first?')) await fresh.click();
    await wait(3000);
    const ready = await state(page, agent);
    check(
      !ready.draft &&
        !ready.busy &&
        !ready.pending &&
        !ready.text.includes(tag) &&
        !/warehouse dispatch parcel|RETRIEVED=/.test(ready.text),
      'New session not confirmed',
    );
    const { box, f } = await get(page, agent);
    await box.click();
    check(await box.evaluate((el) => document.activeElement === el), 'No focus');
    let bytes;
    if (manual) {
      // Allow only the verified, single-decision preview. Never log the clipboard.
      const payload = expected(true).preview;
      check(
        await app.evaluate(({ clipboard }, value) => clipboard.readText() === value, payload),
        'Reviewed preview not copied',
      );
      const items = payload && JSON.parse(payload.slice(payload.indexOf('{'))).items;
      check(
        items?.length === 1 &&
          items[0].verified?.includes(tag) &&
          items[0].sources.join('|') === 'packing.cjs',
        'Expected reviewed attachment',
      );
      bytes = Buffer.byteLength(payload);
      await page.keyboard.press('Control+v');
      await wait(600);
      check(clean(await box.innerText()) === payload, 'Clipboard paste mismatch');
      draft = payload + ' ' + question;
      await page.keyboard.insertText(' ' + question);
    } else {
      draft = question;
      await page.keyboard.insertText(question);
    }
    await wait(600);
    const button = f.getByRole('button', { name: 'Send message', exact: true });
    check(clean(await box.innerText()) === draft && (await button.isEnabled()), 'Composer mismatch');
    await button.click({ trial: true });
    verify();
    save(phase, {
      phase,
      scope,
      reviewed: true,
      fresh: true,
      launcherPid: app.process().pid,
      manualPasteBytes: bytes,
      submittedAt: Date.now(),
    });
    await button.click();
  }
  async function observe() {
    const receipt = read(phase);
    const s = await state(page, agent);
    const seen = s.text.includes(question);
    const answer = seen ? s.text.slice(s.text.lastIndexOf(question) + question.length) : '';
    const exact = answer.includes((manual ? 'ATTACHED=' : 'RETRIEVED=') + tag + '|packing.cjs');
    const events = history(agent, receipt.submittedAt).map((e) => {
      if (e.scope) check(e.scope === scope, 'Foreign scope');
      return {
        mode: e.mode,
        status: e.status,
        count: e.count,
        bytes: e.bytes,
        offsetMs: e.at - receipt.submittedAt,
      };
    });
    const ok =
      seen &&
      exact &&
      !s.busy &&
      !s.pending &&
      (manual
        ? !events.length
        : events.some((e) => e.mode === 'mcp' && e.status === 'retrieved' && e.count > 0) &&
          !events.some((e) => e.mode === 'hook'));
    const result = { ...receipt, seen, exact, busy: s.busy, pending: s.pending, events, ok };
    if (ok && !fs.existsSync(file(phase + '-passed')))
      save(phase + '-passed', { ...result, finishedAt: Date.now() });
    return result;
  }
  console.log('Ready', phase);
  for (;;) {
    await wait(300);
    if (!fs.existsSync(file('action'))) continue;
    const { op } = read('action');
    fs.unlinkSync(file('action'));
    let result;
    try {
      if (op === 'close') {
        await app.close();
        save('result', { closed: true });
        return;
      }
      verify();
      if (op === 'status') {
        await select(page, agent);
        const { busy, pending, draft } = await state(page, agent);
        result = {
          busy,
          pending,
          draft,
          reserved: fs.existsSync(file(phase)),
          live: fs.existsSync(grant + '.live'),
        };
      }
      if (op === 'preview' && manual) {
        await page.keyboard.press('F1');
        const input = page.locator('.quick-input-widget input:visible');
        await input.fill('>Crystal Brain: Preview Task Context for Manual Sharing');
        await page.getByRole('option', { name: /^Crystal Brain: Preview Task Context/ }).click();
        await input.fill(query);
        await input.press('Enter');
        result = { reviewRequested: true };
      }
      if (op === 'send') {
        await send();
        for (let i = 0; i < 60; i++) {
          await wait(600);
          result = await observe();
          if (result.ok || result.pending) break;
        }
      }
      if (op === 'check') result = await observe();
    } catch (e) {
      result = {
        error: e.name === 'Error' ? e.message.split('\n')[0].slice(0, 65) : e.name,
        reserved: fs.existsSync(file(phase)),
      };
    }
    save('result', result || { unsupported: true });
  }
}
if (['prepare', 'detach', 'cleanup'].includes(phase)) prepare();
else if (phase === 'verify') {
  check(snapshot() === read('original').fingerprint, 'Configuration or instructions changed');
  check(!fs.readdirSync(storage).some(name => name.startsWith('integration-')), 'Unexpected grant');
  console.log('Workspace configuration and instructions match. No agent grants.');
}
else if (['mcp', 'manual'].includes(phase))
  session().catch((e) => {
    console.error(e.name);
    process.exitCode = 1;
  });
else if (phase === 'export')
  console.log(
    JSON.stringify(
      {
        mcp: read('mcp-passed'),
        manual: read('manual-passed'),
        restored: read('detach'),
        cleanup: read('cleanup'),
      },
      null,
      2,
    ),
  );
else throw Error('Invalid phase');
