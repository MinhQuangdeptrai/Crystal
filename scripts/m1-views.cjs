const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../.crystal-local/m1-runtime');
module.exports = async function check(page, { vendor, action, turn = 1 }) {
  if (
    !['claude', 'antigravity'].includes(vendor) ||
    ![1, 2].includes(turn) ||
    !/ - fixture - Crystal$/.test(await page.title())
  )
    throw Error('Not a test view');
  const frames = [];
  for (const f of page.frames()) {
    if (f === page.mainFrame() || !(await f.locator('[aria-label="Message input"]:visible').isVisible()))
      continue;
    if (
      vendor === 'antigravity'
        ? await f.getByRole('button', { name: 'New Conversation', exact: true }).isVisible()
        : await f.getByRole('button', { name: 'Session history', exact: true }).isVisible()
    )
      frames.push(f);
  }
  if (frames.length !== 1) throw Error('No unique active vendor composer');
  const f = frames[0],
    box = f.locator('[aria-label="Message input"]:visible');
  const body = await f.locator('body').innerText();
  const busy = await f.getByRole('button', { name: /^Stop( generating)?$/i }).isVisible();
  if (action === 'status')
    return {
      busy,
      approval: await f.getByRole('button', { name: /^(Yes|Allow|Approve|Accept)$/ }).count(),
      draft: (await box.innerText()).length,
    };
  const marker = vendor === 'claude' ? 'LIME-82716' : 'PEAR-31684';
  const prompt =
    turn === 1
      ? "Use only this disposable workspace. Call crystal_m1's read_crystal_fixture once and return its verification and knowledge fields exactly. Use your file editing tool to change only " +
        vendor +
        '.cjs to one line: module.exports = "m1-' +
        vendor +
        '-verified"; No shell or fallback if MCP fails. Remember conversation-only marker ' +
        marker +
        ', never write it to disk.'
      : 'Without tools or reading files, reply only with the conversation-only marker from my first request in this same session.';
  const run = path.join(root, 'acceptance');
  const receipt = path.join(run, vendor + '-' + turn + '.json');
  const state = JSON.parse(fs.readFileSync(path.join(root, 'probe/state.json')));
  const first = path.join(run, vendor + '-1.json');
  const sessionPid = JSON.parse(
    fs.readFileSync(path.join(root, 'startup.jsonl'), 'utf8').trim().split('\n').at(-1),
  ).pid;
  const trimmed = (s) => s.replace(/[\u200B\r]/g, '').trim();
  if (action === 'evidence') {
    const sent = fs.existsSync(receipt) ? JSON.parse(fs.readFileSync(receipt)) : null;
    const reply = body.slice(body.lastIndexOf(prompt) + prompt.length);
    const history = body.slice(0, body.lastIndexOf(prompt));
    const proof = {
      idle: !busy,
      occurrences: reply.split(state.verification).length - 1,
      pid: sessionPid,
      turn,
      submitted: !!sent,
      promptVisible: body.includes(prompt),
      verification: reply.includes(state.verification),
      knowledge: Object.values(state.knowledge).every((v) => reply.includes(v)),
      recalled: reply
        .split('\n')
        .some(
          (line) =>
            trimmed(line) === marker || (vendor === 'claude' && trimmed(line) === '[N] ' + marker),
        ),
      prior:
        turn === 1
          ? body.includes(marker) && body.includes(state.verification)
          : history.includes(marker) && history.includes(state.verification),
    };
    if (
      !busy &&
      sent &&
      sent.pid === sessionPid &&
      proof.promptVisible &&
      (turn === 1 ? proof.verification && proof.knowledge : proof.recalled)
    )
      fs.writeFileSync(receipt + '.proof', JSON.stringify(proof));
    return proof;
  }
  const send = f.getByRole('button', { name: 'Send message', exact: true });
  if (!['draft', 'send'].includes(action)) throw Error('Unknown action');
  if (busy) throw Error('Busy conversation');
  if (fs.existsSync(receipt)) throw Error('Reserved already, no automatic retry');
  if (
    turn === 1 &&
    (!fs
      .readFileSync(path.join(root, 'fixture', vendor + '.cjs'), 'utf8')
      .trim()
      .match(/^module\.exports = "initial";$/) ||
      body.includes(state.verification))
  )
    throw Error('Not a fresh task');
  if (
    turn === 2 &&
    (!fs.existsSync(path.join(run, 'before-restart.json')) ||
      JSON.parse(fs.readFileSync(first)).pid === sessionPid ||
      !body.includes(marker) ||
      !body.includes(state.verification))
  )
    throw Error('Original history not confirmed after restart');
  if (action === 'draft') {
    if (trimmed(await box.innerText())) throw Error('Existing draft');
    await box.click();
    if (!(await box.evaluate((el) => el === document.activeElement)))
      throw Error('Wrong composer focus');
    await page.keyboard.insertText(prompt);
    await page.waitForTimeout(450);
    return {
      exact: trimmed(await box.innerText()) === prompt,
      enabled: await send.isEnabled({ timeout: 1500 }),
    };
  }
  if (trimmed(await box.innerText()) !== prompt || !(await send.isEnabled()))
    throw Error('Draft or submit mismatch');
  await send.click({ trial: true });
  fs.mkdirSync(run, { recursive: true });
  fs.writeFileSync(receipt, JSON.stringify({ pid: sessionPid, time: Date.now(), turn }), { flag: 'wx' });
  await send.click();
  return { submitted: true, turn, vendor };
};
