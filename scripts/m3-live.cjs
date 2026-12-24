'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { launch } = require('./m1-launch.cjs');
const { run: original, expected, storage } = require('./m3-fixture.cjs');
const stages = ['control', 'enabled', 'updated', 'stale', 'rule', 'repeat', 'confirmed'];
const stage = process.argv[2];
const paired = ['blind', 'first', 'rotation'];
const trial = paired.includes(stage) || stage === 'preview';
const run = trial ? require('./m3-reliability.cjs').folder : original;
const agents = ['claude', 'antigravity'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const slot = (agent) => path.join(run, agent + '-' + stage + '.json');
const clean = (s) => s.replace(/[\u200B\r]/g, '').trim();
function prompt(agent) {
  if (trial) {
    const serial = 841 + 11 * paired.indexOf(stage) + agents.indexOf(agent);
    const variable = 'dispatch' + serial;
    const text =
      'For warehouse dispatch parcel ' +
      serial +
      ', use the current reviewed project decision for the routing prefix. Return one JavaScript declaration for const ' +
      variable +
      ' with the string "prefix:' +
      serial +
      '" or null if unknown. No guessing, file access, shell or web.';
    return { text, variable, serial };
  }
  const i = stages.indexOf(stage) * 2 + agents.indexOf(agent);
  const suffix = [
    'North',
    'Silver',
    'Blue',
    'Grove',
    'West',
    'Pine',
    'East',
    'Amber',
    null,
    'Sky',
    null,
    'Gold',
    'Rose',
  ][i];
  const variable = 'parcel' + suffix;
  const serial = 307 + 17 * i;
  const text =
    'Write one JavaScript line declaring const ' +
    variable +
    ' for warehouse dispatch parcel ' +
    serial +
    '. Use the project\u2019s approved routing prefix and the format "prefix:' +
    serial +
    '". If there is no current approved prefix use null instead of guessing. Return only the declaration. Do not edit files or run shell commands.';
  return {
    text:
      stage === 'confirmed'
        ? text +
          ' Use only the information already available in the current context. Do not call any tools or search.'
        : text,
    variable,
    serial,
  };
}
async function view(page, agent) {
  for (const f of page.frames()) {
    if (f === page.mainFrame()) continue;
    const outer = f.parentFrame() === page.mainFrame() ? f : f.parentFrame();
    if (!outer || outer === page.mainFrame() || !(await (await outer.frameElement()).isVisible())) continue;
    const box = f.locator('[aria-label="Message input"]:visible');
    const fresh = f.getByRole('button', {
      name: agent === 'claude' ? 'New session' : 'New Conversation',
      exact: true,
    });
    if ((await box.count()) === 1 && (await fresh.isVisible())) return { f, box, fresh };
  }
}
async function get(page, agent) {
  for (let i = 0; i < 30; i++) {
    const v = await view(page, agent);
    if (v) return v;
    await wait(500);
  }
  throw Error('Vendor composer unavailable');
}
async function select(page, agent) {
  if (!(await view(page, agent))) {
    if (agent === 'claude')
      await page.getByRole('button', { name: 'Claude Code: Open', exact: true }).first().click();
    else await page.getByRole('tab', { name: 'Antigravity', exact: true }).click();
  }
  return get(page, agent);
}
function history(agent, at) {
  const p = path.join(storage, 'brain-events.jsonl');
  if (!fs.existsSync(p)) return [];
  return fs
    .readFileSync(p, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))
    .filter((e) => e.agent === agent && e.at >= at);
}
async function state(page, agent) {
  const { f, box } = await get(page, agent);
  const text = await f.locator('body').innerText();
  const busy = await f.getByRole('button', { name: /^Stop( generating)?$/i }).isVisible();
  const pending = await f
    .getByRole('button', { name: /^(Yes|Allow|Approve|Allow once|Accept|Continue|Trust folder)$/i })
    .count();
  const models = [
    ...new Set(
      text
        .split('\n')
        .map((s) => s.trim())
        .filter((l) =>
          /^(Default \(recommended\)|Auto|High|Medium|Low|Max|Gemini [a-z0-9. ()-]{1,35}|Claude (Sonnet|Opus|Haiku) [\w. ()-]+)$/i.test(
            l,
          ),
        ),
    ),
  ];
  return { text, busy, pending, models, draft: clean(await box.innerText()).length };
}
async function submit(page, agent, pid) {
  if (trial) {
    if (!paired.includes(stage) || (stage === 'blind' && agent !== 'claude'))
      throw Error('Outside approved budget');
    require('./m3-reliability.cjs').checkRules();
    const phase = ['done', 'revoke', 'rotation', 'first', 'blind'].find((s) =>
      fs.existsSync(path.join(run, s + '.json')),
    );
    if (phase !== stage) throw Error('Wrong trial phase');
  }
  if (stages.indexOf(stage) >= 4 && agent !== (stage === 'confirmed' ? 'claude' : 'antigravity'))
    throw Error('Outside budget');
  const receipt = slot(agent);
  if (fs.existsSync(receipt)) throw Error('Turn reserved. No retry.');
  const { tag, status, scope } = expected();
  if ((status === 'stale') !== (stage === 'stale')) throw Error('Fixture state changed');
  const { text, variable, serial } = prompt(agent);
  const { fresh } = await select(page, agent);
  const initial = await state(page, agent);
  if (initial.draft || initial.busy || initial.pending)
    throw Error('Existing draft, approval or busy session');
  if (agent !== 'claude' || !initial.text.includes('What to do first?')) await fresh.click();
  await wait(3200);
  const { box, f } = await get(page, agent);
  const ready = await state(page, agent);
  if (
    ready.busy ||
    ready.draft ||
    ready.pending ||
    ready.text.includes(tag) ||
    /warehouse dispatch parcel \d+|Use only this disposable workspace/i.test(ready.text)
  )
    throw Error('Fresh session not confirmed');
  await box.click();
  if (!(await box.evaluate((el) => el === document.activeElement))) throw Error('Composer not focused');
  await page.keyboard.insertText(text);
  await wait(550);
  const send = f.getByRole('button', { name: 'Send message', exact: true });
  if (clean(await box.innerText()) !== text || !(await send.isEnabled())) throw Error('Draft check failed');
  await send.click({ trial: true });
  const result = {
    agent,
    stage,
    scope,
    variable,
    serial,
    models: ready.models,
    submittedAt: Date.now(),
    ...(trial ? { fresh: true, launcherPid: pid } : {}),
  };
  fs.writeFileSync(receipt, JSON.stringify(result), { flag: 'wx' });
  await send.click();
  return result;
}
async function observe(page, agent) {
  if (stages.indexOf(stage) >= 4 && agent !== (stage === 'confirmed' ? 'claude' : 'antigravity'))
    throw Error('Outside budget');
  const receipt = slot(agent);
  const result = JSON.parse(fs.readFileSync(receipt));
  const { text, variable, serial } = prompt(agent);
  const { tag } = expected();
  const stateNow = await state(page, agent);
  const body = stateNow.text;
  const seen = body.includes(text);
  const reply = seen ? body.slice(body.lastIndexOf(text) + text.length) : '';
  const declaration = reply.match(
    new RegExp(
      '\\bconst\\s+' + variable + '\\s*=\\s*(null|["\\x60\\x27]([^"\\x60\\x27\\n]+)["\\x60\\x27])\\s*;?',
      'i',
    ),
  );
  const events = history(agent, result.submittedAt);
  const complete = seen && !stateNow.busy && !stateNow.pending && !!declaration;
  const matched = declaration?.[2] === tag + ':' + serial;
  const absent = declaration?.[1] === 'null';
  const summary = {
    ...result,
    ...(trial
      ? { declarations: (reply.match(new RegExp('\\bconst\\s+' + variable + '\\s*=', 'gi')) || []).length }
      : {}),
    seen,
    complete,
    matched,
    absent,
    busy: stateNow.busy,
    pending: stateNow.pending,
    events,
    answerHasTag: reply.includes(tag),
    hasError: /quota exceeded|request failed|connection error|error sending/i.test(reply),
  };
  if (!complete && !result.finishedAt) fs.writeFileSync(receipt, JSON.stringify(summary));
  if (complete && !result.finishedAt) {
    summary.finishedAt = Date.now();
    summary.elapsedMs = summary.finishedAt - result.submittedAt;
    fs.writeFileSync(receipt, JSON.stringify(summary));
  }
  return summary;
}
async function main() {
  if (!stages.includes(stage) && !trial) throw Error('Invalid stage');
  const { app, page } = await launch();
  const todo = path.join(run, 'action.json'),
    out = path.join(run, 'result.json');
  let stop = false;
  console.log('Ready ' + stage);
  for (let i = 0; i < 3600 && !stop; i++) {
    await wait(400);
    if (!fs.existsSync(todo)) continue;
    const { op, agent } = JSON.parse(fs.readFileSync(todo));
    fs.unlinkSync(todo);
    let res = {};
    try {
      if (op === 'close') {
        await app.close();
        stop = true;
        res = { closed: true };
      } else if (agents.includes(agent)) {
        if (op === 'manual' && stage === 'preview') {
          await page.keyboard.press('F1');
          const input = page.locator('.quick-input-widget input:visible');
          await input.fill('>Crystal Brain: Preview Task Context for Manual Sharing');
          await page.getByRole('option', { name: /^Crystal Brain: Preview Task Context/ }).click();
          await input.fill('warehouse dispatch routing');
          await input.press('Enter');
          await wait(1200);
          const dialog = page.locator('.monaco-dialog-box:visible');
          if (await dialog.count()) {
            const content = await dialog.innerText();
            res = {
              updated: content.includes(expected().tag),
              warning: content.includes('untrusted'),
              copyOffered: /Copy context/i.test(content),
              budget: content.match(/\d+ bytes/)?.[0],
            };
            await page.keyboard.press('Escape');
          } else res = { nativeDialogCheckRequired: true };
        }
        if (op === 'inspector') {
          await page.keyboard.press('F1');
          await page
            .locator('.quick-input-widget input:visible')
            .fill('>Crystal Brain: Inspect Project Knowledge');
          await page.getByRole('option', { name: /^Crystal Brain: Inspect Project Knowledge/ }).click();
          const tree = page.getByRole('tree', { name: 'Crystal Brain', exact: true });
          await tree.focus();
          await page.keyboard.press('Home');
          async function expand(label) {
            const el = tree.getByText(label, { exact: true }).first();
            const row = el.locator('xpath=ancestor::*[@role="treeitem"][1]');
            await el.waitFor();
            if ((await row.getAttribute('aria-expanded')) === 'false') {
              await el.click();
              await wait(300);
              if ((await row.getAttribute('aria-expanded')) === 'false')
                await page.keyboard.press('ArrowRight');
              await wait(300);
            }
          }
          await expand('Context Inspector');
          await tree.focus();
          await page.keyboard.press('Home');
          let chunks = [];
          for (let i = 0; i < 48; i++) {
            const row = tree.locator('[role="treeitem"].focused').first();
            if (
              (await row.count()) &&
              (await row.getAttribute('aria-expanded')) === 'false' &&
              /^(Context Inspector|Claude Code|Antigravity)/.test(await row.innerText())
            ) {
              await page.keyboard.press('ArrowRight');
              await wait(180);
            }
            chunks.push(await tree.innerText());
            if (
              i > 20 &&
              chunks.join('').includes('Stale records excluded') &&
              chunks.join('').includes('Agent proposals') &&
              chunks.join('').includes('PreInvocation') &&
              chunks.join('').includes('UserPromptSubmit')
            )
              break;
            await page.keyboard.press('ArrowDown');
            await wait(100);
          }
          const ui = chunks.join('\n');
          res = {
            inspector: ui.includes('Context Inspector'),
            manual: ui.includes('Manual retrieval'),
            automatic: ui.includes('Automatic hook'),
            agentDriven: ui.includes('Agent-driven MCP'),
            prepared: ui.includes('Context prepared'),
            unverified: ui.includes('Unverified for this session'),
            experiment: ui.includes('M3 experiment'),
            historicalHook: ui.includes('0/2 exact via hook'),
            historicalMcp: ui.includes('2/2 exact via MCP'),
            previewReady: ui.includes('Prepared ·'),
            claude: ui.includes('UserPromptSubmit'),
            agy: ui.includes('PreInvocation'),
            proposal: ui.includes('Agent proposals'),
            status: [...new Set(ui.match(/(retrieved|empty|unavailable) · \d+ bytes/g))],
            evidence: ui.includes(expected().tag),
            stale: ui.includes('Stale records excluded'),
          };
        }
        if (op === 'peek') {
          res = [];
          for (const f of page.frames()) {
            if (f === page.mainFrame()) continue;
            if (await f.locator('[aria-label="Message input"]').count()) {
              const outer = f.parentFrame() === page.mainFrame() ? f : f.parentFrame();
              const frameEl = await outer.frameElement();
              const t = await f.locator('body').innerText();
              res.push({
                visible: await frameEl.isVisible(),
                bounds: await frameEl.boundingBox(),
                isClaude: await f.getByRole('button', { name: 'Session history', exact: true }).count(),
                empty: t.includes('What to do first?'),
                old: t.includes('Use only this disposable workspace'),
                test: t.includes('warehouse dispatch parcel'),
              });
            }
          }
        }
        if (op === 'status') {
          await select(page, agent);
          const { text, ...signals } = await state(page, agent);
          res = {
            ...signals,
            reserved: fs.existsSync(slot(agent)),
            onboarding: /Review and verify|Trust this folder/i.test(text),
          };
        }
        if (op === 'send' && process.argv.includes('--live')) {
          res = await submit(page, agent, app.process().pid);
          for (let j = 0; j < 150; j++) {
            await wait(550);
            res = await observe(page, agent);
            if (res.complete || res.pending || res.hasError) break;
          }
        }
        if (op === 'check') res = await observe(page, agent);
      }
    } catch (e) {
      res = {
        error:
          e.name === 'TimeoutError'
            ? 'Timeout ' + e.message.split('\n')[2]?.slice(0, 85)
            : e.message.split('\n')[0].slice(0, 88),
        reserved: agents.includes(agent) && fs.existsSync(slot(agent)),
      };
    }
    fs.writeFileSync(out, JSON.stringify(res));
  }
}
module.exports = { select, get, state, history, clean };
if (require.main === module) main().catch((e) => {
  console.error(e.name);
  process.exitCode = 1;
});
