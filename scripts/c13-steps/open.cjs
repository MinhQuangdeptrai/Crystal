module.exports = async ({ L, wait, frame, click, info }) => {
  await L('.part.activitybar a[aria-label^="Arduino"]').click();
  await wait(1600);
  return {
    status: await L('.part.statusbar').innerText(),
    side: await (await frame('[data-action=board]:visible,#empty button:visible'))
      .locator('body')
      .innerText(),
    ...(await info()),
  };
};
