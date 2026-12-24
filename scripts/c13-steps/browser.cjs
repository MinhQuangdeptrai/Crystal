module.exports = async ({ page, L, key, wait, cmd, shot, click, pick, assert }) => {
  const { server, hits } = require('../m7-browser.cjs').previewServer();
  await require('node:events').once(server, 'listening');
  const address = 'http://127.0.0.1:' + server.address().port;
  try {
    await cmd('Crystal: Open Local Preview Beside');
    await pick(address + '/preview');
    await wait(1500);
    await cmd('Browser: Focus URL Input');
    await key('Control+a');
    await page.keyboard.insertText(address + '/details');
    await key('Enter');
    await wait(1100);
    await L('.browser-navbar:visible .codicon-arrow-left').first().click();
    await wait(850);
    await shot('browser');
    assert.ok(hits.get('/preview') && hits.get('/details'));
    return { hits: [...hits], title: await page.title() };
  } finally {
    server.closeAllConnections();
    server.close();
  }
};
