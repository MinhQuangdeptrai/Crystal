'use strict';
// Only inspect native workbench commands and extension activation, never vendor DOM.
const {profile,lab,launch}=require('./m7-desktop.cjs');
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const stage=process.argv[2];
assert.match(stage,/^c-\d+$/);
const dir=profile(),data=path.join(dir,'data');
const {execFileSync}=require('node:child_process');
execFileSync('pwsh',['-NoProfile','-File','scripts/crystal-private-setup.ps1','-CrystalDirectory',path.join(lab,'package-'+stage),'-UserDataDirectory',data,'-ExtensionsDirectory',path.join(dir,'extensions')],{windowsHide:true,stdio:'pipe'});
async function run(){
  const {app,page}=await launch(stage,dir);
  page.setDefaultTimeout(10000);
  try{
    await page.waitForTimeout(6600);
    async function command(title){
      await page.locator('.monaco-workbench').first().evaluate(el=>{el.tabIndex=-1;el.focus()});
      await page.keyboard.press('F1');
      const picker=page.locator('.quick-input-widget:visible');
      await picker.locator('input:visible').fill('>'+title);
      await picker.getByRole('option',{name:new RegExp('^'+title)}).first().click();
      await page.waitForTimeout(3500);
    }
    for(const [title,needle] of [['Crystal: Open Claude Code','Claude Code'],['Crystal: Open Antigravity','Antigravity']]){
      if (!process.argv.includes('--composer')) await command(title);
      else {
        const tab=page.locator('.part.editor .tab').filter({hasText:'New chat'}).first();
        if (needle === 'Antigravity') await command('Crystal: New Conversation');
        await tab.click();
        let frame;
        for (const f of page.frames()) if(await f.locator('#launch').isVisible().catch(()=>false)) frame=f;
        assert.ok(frame);
        const draft=frame.locator('textarea');
        if(needle==='Claude Code'){
          await draft.fill('yo');
          await draft.press('Shift+Enter');
          assert.equal(await draft.inputValue(),'yo\n');
          await draft.fill('');
          await draft.press('Enter');
        }else{
          await frame.locator('#agent').selectOption('antigravity');
          await frame.locator('#launch').click();
        }
        await page.waitForTimeout(3500);
        await tab.waitFor({state:'detached'});
        console.log(needle, 'composer closed, native tabs',await page.locator('.part.editor .tab').count());
      }
      const location=page.locator('.part.sidebar .title-label, .part.auxiliarybar .title-label, .part.editor .tab, .part.auxiliarybar [role=tab]').filter({hasText:needle});
      const visible=await location.evaluateAll(els=>els.some(e=>e.getBoundingClientRect().width>0));
      assert.ok(visible,needle);
      console.log(needle,'native title visible');
    }
    const log=fs.readdirSync(path.join(data,'logs'),{recursive:true}).find(f=>f.endsWith('exthost.log'));
    const text=fs.readFileSync(path.join(data,'logs',log),'utf8').toLowerCase();
    for(const id of ['anthropic.claude-code','google.google-antigravity']){
      const started=text.includes('_doactivateextension '+id+',');
      const failed=text.includes('activating extension '+id+' failed');
      console.log(id,{started,failed});
      assert.ok(started&&!failed);
    }
  }finally{await app.close()}
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
