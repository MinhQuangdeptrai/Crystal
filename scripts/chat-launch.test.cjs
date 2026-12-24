'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('../.crystal-local/m1-code-oss/node_modules/playwright');

test('Chat composer routes typed drafts once, preserving IME and multiline input', async t => {
  const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
  const html = fs.readFileSync(path.join(ext,'sidebar/start.html'),'utf8')
    .replaceAll('%nonce%','YWJjZGVmZ2g=').replaceAll('%source%',"'none'");
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.evaluate(() => {
    window.calls = [];
    window.acquireVsCodeApi = () => ({
      getState() {}, setState() {}, postMessage(m) { window.calls.push(m); }
    });
  });
  await page.setContent(html);
  const draft = page.locator('textarea');
  await draft.fill('yo');
  await draft.dispatchEvent('keydown',{key:'Enter',isComposing:true});
  await draft.dispatchEvent('keydown',{key:'Enter',repeat:true});
  await draft.press('Enter');
  await draft.press('Enter');
  assert.deepEqual(await page.evaluate(()=>window.calls),[
    {action:'ready'}, {action:'launch',agent:'claude',draft:'yo'}
  ]);
  await page.evaluate(()=>window.postMessage({notice:'Retry'},'*'));
  await page.getByText('Retry').waitFor();
  await draft.press('Shift+Enter');
  await page.selectOption('#agent','antigravity');
  await page.click('#launch');
  assert.deepEqual(await page.evaluate(()=>window.calls.slice(2)),[
    {action:'launch',agent:'antigravity',draft:'yo\n'}
  ]);
});
