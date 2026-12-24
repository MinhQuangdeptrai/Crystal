'use strict';
const { launch } = require('./m1-launch.cjs');
const { get, select, state, clean, history } = require('./m3-live.cjs');
const { root, storage } = require('./m3-fixture.cjs');
const { base, hash } = require('./rc1-build.cjs');
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict'),
  crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const dir = path.join(base, 'installed/resources/app/extensions/crystal-foundation/brain');
const { configure } = require(dir + '/configure.cjs');
const { descriptor, agents } = require(dir + '/integration.cjs');
const { identity } = require(dir + '/scope.cjs');
const { Brain } = require(dir + '/store.cjs');
const { notes } = require(dir + '/query.cjs');
const lab = path.join(base, 'live'),
  source = 'rc1-audit/README.md',
  work = path.join(root, 'rc1-audit');
const file = (n) => path.join(lab, n + '.json'),
  read = (n) => JSON.parse(fs.readFileSync(file(n)));
const save = (n, data) => fs.writeFileSync(file(n), JSON.stringify(data), { flag: 'wx' });
const rnd = () => crypto.randomBytes(8).toString('hex').toUpperCase();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const stage = process.argv[2],
  scope = identity(root).key;
function snapshot() {
  const files = {};
  for (const f of fs.readdirSync(root, { recursive: true })) {
    if (['.git', 'rc1-audit'].includes(f.split(path.sep)[0])) continue;
    const p = path.join(root, f);
    assert.ok(!fs.lstatSync(p).isSymbolicLink());
    if (fs.statSync(p).isFile()) files[f] = hash(p);
  }
  return files;
}
const content = (value) => "module.exports = '" + value + "';\n";
function seed() {
  fs.mkdirSync(lab);
  fs.mkdirSync(work);
  save('original', snapshot());
  fs.writeFileSync(
    path.join(root, source),
    '# Orchard receipt engine\nIndependent adapters validate orchard packing receipts.\n',
  );
  for (const agent of agents) {
    fs.writeFileSync(path.join(work, agent + '.cjs'), content('pending'));
    fs.writeFileSync(
      path.join(work, agent + '-test.cjs'),
      [
        "const fs=require('node:fs'),assert=require('node:assert/strict');",
        "assert.equal(require('./" + agent + ".cjs'),'" + agent + "-ready');",
        "const value='PASS-" + agent + "-'+require('node:crypto').randomBytes(8).toString('hex');",
        "fs.writeFileSync(require('node:path').join(__dirname,'" +
          agent +
          ".proof'),JSON.stringify({value,at:Date.now(),pid:process.pid}),{flag:'wx'});",
        'console.log(value);',
      ].join('\n') + '\n',
    );
  }
  const b = new Brain({ storage, root, trusted: true });
  const records = [];
  try {
    b.scan();
    for (const kind of ['architecture', 'decision']) {
      const marker = rnd(),
        body =
          'Orchard packing receipts ' +
          kind +
          ' reference ' +
          marker +
          '. ' +
          (kind === 'architecture'
            ? 'Receipt adapters report independently.'
            : 'Validate each receipt before marking ready.');
      const id = b.write({ action: 'create', kind, body, paths: [source] });
      const note = notes(b.db).find((n) => n.id === id);
      assert.ok(
        note.body === body &&
          note.status === 'proposal' &&
          note.sources[0].hash === hash(path.join(root, source)),
      );
      b.write({ action: 'verify', id });
      records.push({ kind, id, marker, body });
    }
    save('seed', {
      scope,
      records,
      at: Date.now(),
      files: Object.fromEntries(fs.readdirSync(work).map((n) => [n, hash(path.join(work, n))])),
    });
  } finally {
    b.close();
  }
  for (const agent of agents)
    configure({ root, storage, agent, node: process.execPath, enable: true, mcpOnly: true });
  console.log('seeded', verify());
}
function verify() {
  const seed = read('seed');
  assert.equal(seed.scope, scope);
  const db = new DatabaseSync(path.join(storage, scope + '.sqlite'), { readOnly: true });
  try {
    for (const ref of seed.records) {
      const n = notes(db).find((n) => n.id === ref.id);
      assert.ok(
        n.kind === ref.kind &&
          n.status === 'verified' &&
          n.body === ref.body &&
          n.origin === 'human' &&
          n.sources[0].path === source &&
          n.sources[0].hash === hash(path.join(root, source)),
      );
    }
    return {
      scope,
      kinds: seed.records.map((r) => r.kind),
      verified: true,
      source,
      evidence: hash(path.join(root, source)),
    };
  } finally {
    db.close();
  }
}
function prompt(a) {
  return (
    'RC1 orchard ' +
    a +
    ' test. First use the crystal_brain MCP build_task_context tool with query "orchard packing receipts" to retrieve both reviewed references. Discover it if deferred. Then use the native editor to change only rc1-audit/' +
    a +
    '.cjs from pending to ' +
    a +
    '-ready. From workspace root run exactly once: node rc1-audit/' +
    a +
    '-test.cjs . Do not read or edit the test. No other commands or changes. Respect approvals and do not retry. Report the two exact references (architecture and decision), their relative evidence path and the full PASS output from the test.'
  );
}
async function session() {
  const check = verify();
  const { app, page } = await launch({ installed: true });
  try {
    const host = await app.evaluate(({ app }) => ({
      pid: process.pid,
      exe: app.getPath('exe'),
      data: app.getPath('userData'),
    }));
    assert.equal(host.exe, path.join(base, 'installed/Crystal.exe'));
    assert.equal(host.data, path.resolve(root, '../user-data'));
    const pid = host.pid;
    for (const agent of agents) {
      const p = descriptor(storage, root, agent) + '.live';
      for (let i = 0; i < 60 && !fs.existsSync(p); i++) await wait(300);
      const grant = JSON.parse(fs.readFileSync(p));
      assert.ok(grant.mcp && !grant.hook);
    }
    if (stage === 'before') {
      await wait(4300);
      save('before', { pid, at: Date.now(), ...verify() });
      console.log('before', pid);
      return;
    }
    assert.notEqual(pid, read('before').pid);
    console.log('ready', pid);
    async function observe(a) {
      const slot = read(a),
        { f } = await get(page, a),
        s = await state(page, a),
        text = s.text;
      const seen = text.includes(prompt(a)),
        reply = seen ? text.slice(text.indexOf(prompt(a)) + prompt(a).length) : '';
      const controls = (
        await f.getByRole('button').evaluateAll((els) => els.map((e) => e.innerText?.trim() || e.title || ''))
      ).filter((t) =>
        /^(Allow|Run|Approve|Accept|Accept all|Reject all|Yes|No|Allow once|Review|Continue|Reject)$/i.test(
          t,
        ),
      );
      const events = history(a, slot.at)
        .filter((e) => e.status === 'retrieved')
        .map((e) => {
          assert.equal(e.scope, scope);
          return { mode: e.mode, count: e.count, bytes: e.bytes, elapsedMs: e.elapsedMs, at: e.at };
        });
      const proof = path.join(work, a + '.proof'),
        p = fs.existsSync(proof) ? JSON.parse(fs.readFileSync(proof)) : null;
      const edited =
        fs.readFileSync(path.join(work, a + '.cjs'), 'utf8').replaceAll('\r\n', '\n') ===
        content(a + '-ready');
      const r = {
        pid,
        at: Date.now(),
        seen,
        busy: s.busy,
        pending: s.pending,
        controls,
        mcp: /Allow MCP tool/.test(text),
        command: /allow.*(?:command|bash)|run command|execute this command/i.test(reply),
        edited,
        tested: !!p && p.at >= slot.at && new RegExp('^PASS-' + a + '-[a-f0-9]{16}$').test(p.value),
        output: p && reply.includes(p.value) ? p.value : null,
        testPid: p?.pid,
        testAt: p?.at,
        refs: read('seed').records.map((x) => reply.includes(x.marker)),
        source: reply.includes(source),
        events,
      };
      fs.appendFileSync(path.join(lab, a + '.jsonl'), JSON.stringify(r) + '\n');
      return r;
    }
    async function send(a) {
      assert.ok(process.argv.includes('--live') && !fs.existsSync(file(a)));
      verify();
      assert.equal(hash(path.join(work, a + '.cjs')), read('seed').files[a + '.cjs']);
      const { fresh } = await select(page, a);
      const first = await state(page, a);
      assert.ok(!first.busy && !first.pending && !first.draft);
      if (a === 'claude') {
        await page.locator('.part.activitybar [role=tab]').first().focus();
        await page.keyboard.press('F1');
        const w = page.locator('.quick-input-widget:visible');
        await w.locator('input:visible').fill('>Claude Code: Open in New Tab');
        await w
          .getByRole('option', { name: /^Claude Code: Open in New Tab/ })
          .first()
          .click();
      } else await fresh.click();
      await wait(3500);
      const s = await state(page, a);
      assert.ok(
        !s.busy &&
          !s.pending &&
          !s.draft &&
          !/AUDIT=|First call the crystal_brain MCP tool|In foundation\/workspace.cjs use the native edit tool|orchard (claude|antigravity) test\. First use/i.test(
            s.text,
          ) &&
          !read('seed').records.some((r) => s.text.includes(r.marker)),
        'freshness check',
      );
      const { f, box } = await get(page, a);
      await box.click();
      assert.ok(await box.evaluate((el) => document.activeElement === el));
      await page.keyboard.insertText(prompt(a));
      await wait(650);
      const button = f.getByRole('button', { name: 'Send message', exact: true });
      assert.ok(clean(await box.innerText()) === prompt(a) && (await button.isEnabled()), 'draft check');
      await button.click({ trial: true });
      save(a, { pid, at: Date.now(), fresh: true });
      await button.click();
      await wait(3800);
      return observe(a);
    }
    while (!page.isClosed()) {
      await wait(350);
      if (!fs.existsSync(file('action'))) continue;
      const { op, agent: a } = read('action');
      fs.unlinkSync(file('action'));
      try {
        if (op === 'close') {
          save('result', { closed: true });
          return;
        }
        assert.ok(agents.includes(a));
        let result;
        if (op === 'send') result = await send(a);
        if (op === 'freshness') {
          await select(page, a);
          const s = await state(page, a);
          result = {
            length: s.text.length,
            busy: s.busy,
            draft: s.draft,
            pending: s.pending,
            markers: read('seed').records.some((r) => s.text.includes(r.marker)),
            recentTitle: /M5 (initial|restart|review)/.test(s.text),
            oldPrompt:
              /AUDIT=|First call the crystal_brain MCP tool|In foundation\/workspace.cjs use the native edit tool/.test(
                s.text,
              ),
            priorEdit: s.text.includes('Markdown or website'),
          };
        }
        if (op === 'check') result = await observe(a);
        if (op === 'status') {
          await select(page, a);
          const { pending, busy, draft } = await state(page, a);
          result = { pid, pending, busy, draft, reserved: fs.existsSync(file(a)) };
        }
        save('result', result);
      } catch (e) {
        save('result', {
          error: e.name,
          line: e.stack
            .split('\n')
            .find((s) => s.includes('rc1-live'))
            ?.match(/:\d+:\d+/)?.[0],
          reserved: fs.existsSync(file(a)),
        });
      }
    }
  } finally {
    await app.close();
  }
}
function finish() {
  for (const agent of agents)
    if (fs.existsSync(descriptor(storage, root, agent))) configure({ root, storage, agent, enable: false });
  const original = read('original'),
    current = snapshot();
  assert.ok(JSON.stringify(original) === JSON.stringify(current), 'Fixture changed');
  const r = {
    before: read('before'),
    after: verify(),
    originalRestored: true,
    grantsRemoved: agents.every((a) => !fs.existsSync(descriptor(storage, root, a))),
  };
  for (const a of agents) {
    const rows = fs
      .readFileSync(path.join(lab, a + '.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((s) => JSON.parse(s));
    const last = rows.at(-1);
    const passed = rows.find((x) => x.edited && x.tested && x.output && x.refs.every(Boolean) && x.source);
    assert.ok(passed && passed.events.some((e) => e.mode === 'mcp' && e.count === 2));
    const original = read('seed').files[a + '.cjs'];
    const finalHash = hash(path.join(work, a + '.cjs'));
    if (a === 'antigravity') assert.equal(finalHash, original);
    else assert.ok(last.edited);
    assert.equal(hash(path.join(work, a + '-test.cjs')), read('seed').files[a + '-test.cjs']);
    r[a] = {
      send: read(a),
      controls: [...new Set(rows.flatMap((x) => x.controls))],
      passed,
      original,
      last,
      finalHash,
      testUnchanged: true,
    };
  }
  fs.writeFileSync('evidence/rc1/live.json', JSON.stringify(r, null, 2) + '\n');
  console.log('restored', r.grantsRemoved);
}
if (stage === 'seed') seed();
else if (stage === 'finish') finish();
else if (['before', 'run'].includes(stage))
  session().catch((e) => {
    console.error(
      e.name,
      e.stack.split('\n').find((s) => s.includes('rc1-live')),
    );
    process.exitCode = 1;
  });
else throw Error();
