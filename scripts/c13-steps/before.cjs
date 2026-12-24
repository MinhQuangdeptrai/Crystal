module.exports = async ({ app, wait, click, info, fs }) => {
  await click('board');
  await wait(800);
  const png = await app.evaluate(async ({ BrowserWindow }) =>
    (await BrowserWindow.getAllWindows()[0].capturePage()).toPNG().toString('base64'),
  );
  fs.writeFileSync('evidence/c13/before.png', Buffer.from(png, 'base64'));
  return info();
};
