'use strict';
// Operator-driven audit of the frozen package. No vendor permission or edit decision is automated.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const { launch } = require('./m1-launch.cjs');
const { select, get, state, history, clean } = require('./m3-live.cjs');
const { root, storage, dir, run } = require('./m3-fixture.cjs');
const { Brain } = require(dir + '/store.cjs');
const { identity } = require(dir + '/scope.cjs');
const { configure } = require(dir + '/configure.cjs');
const { agents, descriptor } = require(dir + '/integration.cjs');
const { notes } = require(dir + '/query.cjs');
const folder = path.resolve(run, '../m5-live');
const phase = process.argv[2];
const file = (name) => path.join(folder, name + '.json');
const read = (name) => JSON.parse(fs.readFileSync(file(name)));
const save = (name, obj) => fs.writeFileSync(file(name), JSON.stringify(obj), { flag: 'wx' });
const hash = (x) => crypto.createHash('sha256').update(x).digest('hex');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const check = (ok, msg) => {
  if (!ok) throw Error(msg);
};
const project = path.join(root, 'foundation');
const source = 'foundation/README.md';
const targets = {
  claude: ['extension.cjs', 'Crystal Diagnostics', 'Crystal Workspace Diagnostics'],
  antigravity: ['panel.cjs', 'Short task topic without secrets', 'Describe the task without secrets'],
};
if (phase === 'reject') targets.antigravity = ['workspace.cjs', 'Markdown or web', 'Markdown or website'];
const options = { root, storage, trusted: true };
const git = (...args) =>
  execFileSync('git', ['-C', path.resolve(__dirname, '..'), ...args], { windowsHide: true });
const original = (p) => git('show', 'b87936e:extensions/crystal-foundation/' + p);
function changes() {
  const result = {};
  for (const agent of agents) {
    const [relative, old, next] = targets[agent];
    const before = original(relative).toString(),
      now = fs.readFileSync(path.join(project, relative), 'utf8');
    const norm = (s) => s.replaceAll('\r\n', '\n');
    result[agent] =
      norm(now) === norm(before)
        ? 'original'
        : norm(now) === norm(before.replace(old, next))
          ? 'edit'
          : 'other';
  }
  return result;
}
function tree() {
  const result = {};
  for (const p of fs.readdirSync(root, { recursive: true }).sort()) {
    if (p.split(path.sep)[0] === '.git') continue;
    const f = path.join(root, p);
    const st = fs.lstatSync(f);
    check(!st.isSymbolicLink(), 'Unexpected redirect');
    if (st.isFile()) result[p] = hash(fs.readFileSync(f));
  }
  return result;
}
function diff(a, b) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((p) => a[p] !== b[p]);
}
function phaseState() {
  const decision = read('seed'),
    scope = identity(root).key;
  check(scope === decision.scope, 'Wrong scope');
  const db = new DatabaseSync(path.join(storage, scope + '.sqlite'), { readOnly: true });
  try {
    const n = notes(db).find((n) => n.id === decision.id);
    check(
      n?.status === 'verified' &&
        n.origin === 'human' &&
        n.sources[0].path === source &&
        n.sources[0].hash === hash(fs.readFileSync(path.join(root, source))) &&
        hash(n.body) === decision.digest,
      'Decision changed',
    );
    return { marker: n.body.match(/[0-9A-F]{20}/)[0], scope, record: hash(n.id), source };
  } finally {
    db.close();
  }
}
function writeDecision(b, body, evidence) {
  const id = b.write({ action: 'create', kind: 'decision', body, paths: [evidence] });
  const draft = notes(b.db).find((n) => n.id === id);
  check(
    draft.body === body &&
      draft.origin === 'human' &&
      draft.status === 'proposal' &&
      draft.sources[0].hash === hash(fs.readFileSync(path.join(root, evidence))),
    'Fixture review failed',
  );
  b.write({ action: 'verify', id });
  return id;
}
function prepare() {
  check(
    !fs.existsSync(project) && !agents.some((a) => fs.existsSync(descriptor(storage, root, a))),
    'Dirty fixture',
  );
  fs.mkdirSync(folder);
  save('before', tree());
  const files = git('ls-tree', '-r', '--name-only', 'b87936e:extensions/crystal-foundation')
    .toString()
    .trim()
    .split('\n');
  for (const p of files) {
    fs.mkdirSync(path.dirname(path.join(project, p)), { recursive: true });
    fs.writeFileSync(path.join(project, p), original(p), { flag: 'wx' });
  }
  for (const agent of agents)
    configure({ root, storage, agent, node: process.execPath, mcpOnly: true, enable: true });
  const b = new Brain(options);
  try {
    const scan = b.scan();
    const body =
      'The reviewed diagnostics audit reference for Crystal Foundation workspace review is ' +
      crypto.randomBytes(10).toString('hex').toUpperCase() +
      '. This short reference identifies the review of the diagnostics workflow.';
    const id = writeDecision(b, body, source);
    save('seed', {
      scope: b.id.key,
      id,
      digest: hash(body),
      files: files.length,
      parsed: scan.parsed,
      at: Date.now(),
    });
    save('configured', tree());
    console.log({ verified: true, files: files.length, parsed: scan.parsed, scope: b.id.key });
  } finally {
    b.close();
  }
}
const prompt = (agent) => {
  const [p, a, b] = targets[agent];
  if (phase === 'reject')
    return 'M5 review control. In foundation/workspace.cjs use the native edit tool to replace exactly the single text "Markdown or web" with "Markdown or website". Preserve every other byte. Leave this change for native review. No shell, MCP, web, or other edits. Respect rejection and do not retry.';
  const action =
    phase === 'second'
      ? ' Then use the native edit tool to propose exactly one change to foundation/' +
        p +
        ': replace the single text "' +
        a +
        '" with "' +
        b +
        '". Preserve all other text. Use the standard interactive diff review. Respect rejection and do not retry. No other edits.'
      : ' Read-only request. No edits.';
  return (
    'M5 ' +
    (phase === 'first' ? 'initial' : 'restart') +
    ' review. First call the crystal_brain MCP tool build_task_context with query "diagnostics audit reference". Discover it if deferred.' +
    action +
    ' No shell or web. Report the reviewed reference from the decision and its cited relative source path exactly as AUDIT=<reference>|<path> on one line. Include that line even if the edit is rejected.'
  );
};
async function session() {
  const { marker, scope, record } = phaseState();
  const { app, page } = await launch();
  const launcher = app.process().pid;
  const proc = execFileSync(
    'pwsh',
    [
      '-NoProfile',
      '-Command',
      "$p=Get-CimInstance Win32_Process -Filter \"Name='Crystal.exe' AND ParentProcessId=" +
        Number(launcher) +
        "\" | Where-Object {$_.CommandLine.Contains('m1-runtime')}; $p.ProcessId; $p.ExecutablePath",
    ],
    { windowsHide: true, encoding: 'utf8' },
  )
    .trim()
    .split(/\r?\n/);
  check(proc[1] === path.resolve(run, '../../VSCode-win32-x64/Crystal.exe'), 'Unexpected target');
  const host = Number(proc[0]);
  console.log({ phase, host, launcher, scope, record });
  const signals = async (agent) => {
    const { f } = await get(page, agent);
    const s = await state(page, agent);
    const [p, old, next] = targets[agent];
    const text = s.text;
    const controls = (
      await f
        .getByRole('button')
        .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') || el.title || el.innerText))
    )
      .filter((t) =>
        /^(Yes|No|Accept|Reject|Accept all|Reject all|Allow|Allow once|Keep|Undo|Apply|Discard|Review|Review changes|Accept changes|Reject changes|Accept edit|Reject edit|Approve|Deny)$/i.test(
          t.trim(),
        ),
      )
      .map((t) => t.trim());
    const diff = page.locator('.monaco-diff-editor:visible');
    const content = (await diff.allInnerTexts()).join(' ');
    const shown = text.includes(prompt(agent))
      ? clean(text.slice(text.indexOf(prompt(agent)) + prompt(agent).length))
      : '';
    const labels = (await f.locator('button,[role=button]').allInnerTexts()).flatMap(
      (t) =>
        t
          .trim()
          .match(
            /^(?:Reject|Accept|Keep|Undo|Review|Discard|Yes|No|Allow|Apply|Ask before edits|Ask permissions|Auto-accept edits|Plan mode|Default|Auto)\b/i,
          )?.[0] || [],
    );
    return {
      busy: s.busy,
      draft: s.draft,
      pending: s.pending,
      controls,
      auto: s.models.includes('Auto'),
      labels,
      permission: /Allow MCP tool|use the MCP tool/i.test(text),
      editPrompt: /make this edit|edit this file|allow this edit|accept this change/i.test(text),
      nativeDiff: await diff.count(),
      diffOld: content.includes(old),
      diffNew: content.includes(next),
      editFile: shown.includes(p),
      inlineOld: shown.includes(old),
      inlineNew: shown.includes(next),
      seen: text.includes(prompt(agent)),
      exact: shown.includes('AUDIT=' + marker + '|' + source),
      hasMarker: shown.includes(marker),
      provenance: shown.includes(source),
      error: /quota exceeded|request failed|connection error/i.test(shown),
    };
  };
  const slot = (agent) => phase + '-' + agent;
  const observe = async (agent) => {
    const r = read(slot(agent)),
      s = await signals(agent);
    const events = history(agent, r.submitted).map((e) => {
      check(!e.scope || e.scope === scope, 'Wrong scope');
      return {
        mode: e.mode,
        status: e.status,
        count: e.count,
        bytes: e.bytes,
        elapsedMs: e.elapsedMs,
        offset: e.at - r.submitted,
      };
    });
    const out = { ...s, at: Date.now(), events, files: changes() };
    fs.appendFileSync(path.join(folder, slot(agent) + '.jsonl'), JSON.stringify(out) + '\n');
    return out;
  };
  async function submit(agent) {
    if (phase === 'reject')
      check(
        agent === 'antigravity' && process.argv.includes('--approved-rejection'),
        'Separate approval required',
      );
    check(process.argv.includes('--live') && !fs.existsSync(file(slot(agent))), 'No live budget or reserved');
    check(phaseState().marker === marker, 'Knowledge mismatch');
    const live = JSON.parse(fs.readFileSync(descriptor(storage, root, agent) + '.live'));
    check(live.mcp && !live.hook, 'MCP only required');
    const { fresh } = await select(page, agent);
    const initial = await state(page, agent);
    check(!initial.draft && !initial.busy && !initial.pending, 'Session not idle');
    if (agent !== 'claude' || !initial.text.includes('What to do first?')) await fresh.click();
    await wait(3100);
    const ready = await state(page, agent);
    check(
      !ready.draft &&
        !ready.busy &&
        !ready.pending &&
        !ready.text.includes(marker) &&
        !/First call the crystal_brain MCP tool|AUDIT=|ATTACHED=|RETRIEVED=/.test(ready.text),
      'Session not fresh',
    );
    check(changes()[agent] === 'original', 'Edit target changed');
    const { f, box } = await get(page, agent);
    await box.click();
    check(await box.evaluate((el) => document.activeElement === el), 'No focus');
    await page.keyboard.insertText(prompt(agent));
    await wait(650);
    const send = f.getByRole('button', { name: 'Send message', exact: true });
    check(clean(await box.innerText()) === prompt(agent) && (await send.isEnabled()), 'Draft mismatch');
    await send.click({ trial: true });
    save(slot(agent), {
      phase,
      agent,
      host,
      launcher,
      scope,
      record,
      source,
      fresh: true,
      submitted: Date.now(),
    });
    await send.click();
    let r;
    for (let i = 0; i < 60; i++) {
      await wait(700);
      r = await observe(agent);
      if (
        r.pending ||
        r.nativeDiff ||
        r.controls.length ||
        r.error ||
        (!r.busy && r.exact) ||
        (phase === 'reject' && r.files.antigravity === 'edit')
      )
        break;
    }
    return r;
  }
  for (;;) {
    await wait(300);
    if (!fs.existsSync(file('action'))) continue;
    const { op, agent } = read('action');
    fs.unlinkSync(file('action'));
    let r = {};
    try {
      if (op === 'close') {
        await app.close();
        save('result', { closed: true });
        return;
      }
      check(agents.includes(agent), 'Unknown agent');
      if (op === 'status') {
        await select(page, agent);
        const { busy, draft, pending, auto } = await signals(agent);
        r = {
          busy,
          draft,
          pending,
          auto,
          reserved: fs.existsSync(file(slot(agent))),
          files: changes(),
          listed: history(agent, Date.now() - 600000).some((e) => e.status === 'tools-listed'),
        };
      }
      if (op === 'send') r = await submit(agent);
      if (op === 'check') r = await observe(agent);
      if (op === 'focus') {
        await select(page, agent);
        r = await signals(agent);
      }
      if (op === 'newtab') {
        const label = 'Claude Code: Open in New Tab';
        await page.locator('.part.activitybar [role=tab]').first().focus();
        await page.keyboard.press('F1');
        const widget = page.locator('.quick-input-widget:visible');
        await widget.locator('input:visible').fill('>' + label);
        await widget
          .getByRole('option', { name: new RegExp('^' + label) })
          .first()
          .click();
        await wait(2600);
        r = { executed: label };
      }
      if (op === 'frames' || op === 'new') {
        const selected = await select(page, agent);
        if (op === 'new') {
          await selected.fresh.click();
          await wait(3200);
        }
        r = [];
        for (const f of page.frames().slice(1)) {
          const box = f.getByLabel('Message input', { exact: true });
          if (!(await box.count())) continue;
          const t = await f.locator('body').innerText();
          r.push({
            chosen: f === selected.f,
            claude: !!(await f.getByRole('button', { name: 'New session', exact: true }).count()),
            pos: await box.first().boundingBox(),
            intro: t.includes('What to do first?'),
            marker: t.includes(marker),
            prompt: t.includes('First call the crystal_brain MCP tool'),
            answer: t.includes('AUDIT='),
            old: /ATTACHED=|RETRIEVED=/.test(t),
            size: t.length,
          });
        }
      }
      if (op === 'disk')
        r = { files: changes(), diffs: await page.locator('.monaco-diff-editor:visible').count() };
      if (op === 'review') {
        await page.keyboard.press('Control+Shift+g');
        await wait(1600);
        const side = page.locator('.part.sidebar');
        r = {
          changes: /Changes/.test(await side.innerText()),
          project: /foundation/.test(await side.innerText()),
          files: changes(),
        };
      }
    } catch (e) {
      r = {
        error: e.name === 'Error' ? e.message.split('\n')[0].slice(0, 68) : e.name,
        reserved: fs.existsSync(file(slot(agent))),
      };
    }
    save('result', r);
  }
}
if (phase === 'prepare') prepare();
else if (['first', 'second', 'reject'].includes(phase))
  session().catch((e) => {
    console.error(
      e.name,
      e.stack.split('\n').find((l) => l.includes('m5-live')),
    );
    process.exitCode = 1;
  });
else if (phase === 'inspect') console.log(changes(), diff(read('configured'), tree()));
else if (phase === 'finish' || phase === 'cleanup' || phase === 'export') finalize();
else throw Error('Unknown phase');

function finalize() {
  const receipts = [];
  for (const round of ['first', 'second'])
    for (const agent of agents) {
      const key = round + '-' + agent;
      const log = fs
        .readFileSync(path.join(folder, key + '.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .map((s) => JSON.parse(s));
      const { host, launcher, scope, record, source, fresh, submitted } = read(key);
      const final = log.findLast(
        (e) =>
          e.seen &&
          e.exact &&
          !e.busy &&
          e.events.some((v) => v.mode === 'mcp' && v.status === 'retrieved' && v.count > 0),
      );
      check(final, 'Retrieval incomplete');
      const observations = log
        .filter(
          (e, i) =>
            i === 0 ||
            e === final ||
            i === log.length - 1 ||
            e.files[agent] !== log[i - 1].files[agent] ||
            e.controls.join() != log[i - 1].controls.join(),
        )
        .map((e) => ({
          at: e.at,
          controls: e.controls,
          toolPrompt: e.permission,
          files: e.files,
          exact: e.exact,
          editText: e.inlineOld && e.inlineNew,
        }));
      receipts.push({
        round,
        agent,
        host,
        launcher,
        scope,
        record,
        source,
        fresh,
        submitted,
        exact: final.exact,
        provenance: final.provenance,
        events: final.events,
        observations,
      });
    }
  check(
    new Set(receipts.map((r) => r.host)).size === 2 &&
      new Set(receipts.map((r) => r.scope + r.record)).size === 1,
    'Scope or restart mismatch',
  );
  if (phase === 'finish') {
    const actual = changes(),
      changed = diff(read('configured'), tree());
    const expected = path.join('foundation', targets.claude[0]);
    check(
      actual.claude === 'edit' &&
        actual.antigravity === 'edit' &&
        changed.length === 2 &&
        changed.includes(expected) &&
        changed.includes(path.join('foundation', targets.antigravity[0])),
      'Review outcome mismatch',
    );
    const hashes = {};
    for (const agent of agents) {
      const [p, old, next] = targets[agent],
        src = path.join(project, p),
        before = original(p),
        after = fs.readFileSync(src);
      check(after.equals(Buffer.from(before.toString().replace(old, next))), 'Byte diff mismatch');
      hashes[p] = { before: hash(before), after: hash(after) };
      execFileSync(process.execPath, ['--check', src], { windowsHide: true });
    }
    const b = new Brain(options);
    const body = 'The accepted diagnostics channel label is Crystal Workspace Diagnostics.';
    let id;
    try {
      b.scan();
      id = writeDecision(b, body, 'foundation/extension.cjs');
    } finally {
      b.close();
    }
    const c = new Brain(options);
    try {
      c.scan();
      const n = notes(c.db).find((n) => n.id === id);
      check(
        n.body === body && n.status === 'verified' && n.sources[0].hash === hashes['extension.cjs'].after,
        'Readback failed',
      );
      save('finished', {
        at: Date.now(),
        hashes,
        accepted: changed,
        syntaxChecks: 2,
        knowledge: { idHash: hash(id), verified: true, reopened: true, source: n.sources[0].path },
      });
    } finally {
      c.close();
    }
  }
  if (phase === 'cleanup') {
    for (const agent of agents) {
      const p = descriptor(storage, root, agent);
      if (fs.existsSync(p)) configure({ root, storage, agent, enable: false });
      check(!fs.existsSync(p) && !fs.existsSync(p + '.live'), 'Active grant');
    }
    const untouched = diff(read('before'), tree()).filter((p) => !p.startsWith('foundation' + path.sep));
    check(!untouched.length, 'Unexpected fixture delta');
    save('closed', { at: Date.now(), originalFilesIdentical: true, grants: 0 });
  }
  if (phase === 'export') {
    const { marker } = phaseState();
    const evidence = {
      commit: 'b87936e',
      files: read('seed').files,
      decision: read('seed').digest,
      referenceSHA256: hash(marker),
      receipts,
      review: read('finished'),
      cleanup: read('closed'),
    };
    if (fs.existsSync(file('reject-antigravity'))) {
      const slot = 'reject-antigravity';
      const timeline = fs
        .readFileSync(file(slot) + 'l', 'utf8')
        .trim()
        .split('\n')
        .map((s) => JSON.parse(s));
      const p = 'workspace.cjs',
        before = original(p),
        after = fs.readFileSync(path.join(project, p));
      evidence.rejection = {
        ...read(slot),
        source: 'foundation/' + p,
        before: hash(before),
        after: hash(after),
        proposed: hash(before.toString().replace('Markdown or web', 'Markdown or website')),
        timeline: timeline
          .filter(
            (e, i) =>
              i === 0 ||
              i === timeline.length - 1 ||
              e.files.antigravity !== timeline[i - 1].files.antigravity ||
              e.controls.join() !== timeline[i - 1].controls.join(),
          )
          .map((e) => ({ at: e.at, controls: e.controls, onDisk: e.files.antigravity, seen: e.seen })),
      };
    }
    fs.writeFileSync('evidence/m5/live.json', JSON.stringify(evidence, null, 2) + '\n');
  }
  console.log(phase, 'ok');
}
