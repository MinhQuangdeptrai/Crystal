module.exports = async ({ L, wait, cmd, frame, click, info }) => {
  await cmd('Crystal: Vibe Mode');
  await wait(800);
  const f = await frame('button[aria-label=Snapshots]');
  await f.locator('button[aria-label=Snapshots]').click();
  await wait(850);
  return { text: await L('.part.auxiliarybar').innerText(), ...(await info()) };
};
