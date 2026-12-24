module.exports = async ({ wait, shot, frame, click, pick, info }) => {
  const events = [];
  for (const id of ['board', 'port', 'boards', 'libraries']) {
    await click(id);
    if (id.endsWith('s')) await pick('Installed');
    const f = await frame('[data-action=board]');
    await f.locator('[data-action=board]:enabled').waitFor({ timeout: 15000 });
    await wait(450);
    events.push({ id, notifications: (await info()).dialog });
    await shot('empty-' + id);
  }
  return events;
};
