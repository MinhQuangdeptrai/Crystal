'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {profile,launch} = require('./m7-desktop.cjs');
(async () => {
  const dir = profile();
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'crystal-restricted-'));
  const settings = path.join(dir, 'data/User/settings.json');
  fs.writeFileSync(settings,JSON.stringify({...JSON.parse(fs.readFileSync(settings)), 'security.workspace.trust.enabled': true}));
  const {app,page} = await launch(process.argv[2],dir,root);
  try {
    // Stop at the Electron dialog boundary. Never select a folder or approve trust.
    await app.evaluate(({dialog}) => {
      dialog.showOpenDialog = async (...args) => {
        const opts = args.at(-1);
        globalThis.testPicker = [opts.buttonLabel,opts.properties];
        return {canceled:true,filePaths:[]};
      };
    });
    let sidebar;
    for(let i=0;i<90&&!sidebar;i++){
      for(const f of page.frames()) if(await f.locator('#new').isVisible().catch(()=>false)) sidebar=f;
      await page.waitForTimeout(180);
    }
    assert.ok(sidebar);
    const manage = sidebar.getByText('Manage Workspace Trust',{exact:true});
    await page.waitForTimeout(2200);
    console.log('Restricted sidebar',await manage.isVisible());
    await manage.waitFor({timeout:4500});
    assert.equal(await page.locator('.part.banner:visible').count(),0);
    await sidebar.getByRole('button',{name:'Open and trust project'}).click();
    await page.waitForTimeout(1400);
    const picker = await app.evaluate(()=>globalThis.testPicker);
    assert.equal(picker?.[0],'Open and Trust');
    assert.ok(picker[1].includes('openDirectory'));
    assert.ok(!picker[1].includes('multiSelections'));
    assert.ok(await manage.isVisible());
    console.log('Restricted folder, no banner, single folder picker label and cancellation verified.');
  } finally {await app.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1});
