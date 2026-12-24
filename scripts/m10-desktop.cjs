'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {profile,launch}=require('./m7-desktop.cjs');
const stage=process.argv[2], out=path.resolve('evidence/m10');
fs.mkdirSync(out,{recursive:true});
async function run(theme) {
  const dir=profile(),settings=path.join(dir,'data/User/settings.json');
  if(theme)fs.writeFileSync(settings,JSON.stringify({...JSON.parse(fs.readFileSync(settings)),'workbench.colorTheme':theme}));
  const {app,page}=await launch(stage,dir);
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  const pause=ms=>page.waitForTimeout(ms);
  async function capture(name){
    await pause(550);
    const data=await app.evaluate(async({BrowserWindow})=>(await BrowserWindow.getAllWindows().find(w=>w.isVisible()).capturePage()).toPNG().toString('base64'));
    fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data,'base64'));
  }
  async function frame(selector) {
    for(let n=0;n<100;n++){
      for(const f of page.frames())if(await f.locator(selector).first().isVisible().catch(()=>false))return f;
      await pause(180);
    }
    throw Error('Missing '+selector);
  }
  const bars=async()=>page.evaluate(()=>Object.fromEntries(['sidebar','activitybar','statusbar','auxiliarybar','panel'].map(k=>{
    const rect=document.querySelector('.part.'+k)?.getBoundingClientRect();
    return [k,rect?.height?rect.width:0];
  })));
  try {
    await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows().find(w=>w.isVisible());w.unmaximize();w.setSize(1376,864)});
    const start=await frame('#launch');
    let side=await frame('#new');
    await side.locator('#new').waitFor();
    await pause(900);
    console.log(theme||'Default',await bars(),await start.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor));
    await capture(theme?(theme.startsWith('Light')?'light':'contrast'):'chat');
    assert.equal((await bars()).activitybar,0);
    assert.equal((await bars()).statusbar,0);
    assert.equal((await bars()).auxiliarybar,0);
    await side.locator('#find').click();
    await side.locator('input').fill('Sample');
    await side.locator('input').press('Escape');
    await start.locator('#agent').selectOption('antigravity');
    await start.locator('textarea').fill('Local draft only');
    assert.match(await start.locator('#hint').innerText(),/Antigravity/);
    if(theme){assert.deepEqual(errors,[]);return;}
    await side.getByText('Code',{exact:true}).click();
    await page.locator('.part.activitybar:visible').waitFor();
    await page.locator('.part.statusbar:visible').waitFor();
    await page.locator('.part.statusbar').getByText('Chat',{exact:true}).first().waitFor();
    console.log('Code',await bars());
    const back=async()=>{
      await page.locator('.part.activitybar [role=tab]').first().focus();
      await page.keyboard.press('Control+Alt+1');
      side=await frame('#new');
      await pause(400);
    };
    await back();
    assert.equal(await start.locator('textarea').inputValue(),'Local draft only');
    await side.getByText('Arduino',{exact:true}).click();
    await page.locator('.part.statusbar:visible').getByText('Embedded Mode',{exact:true}).first().waitFor();
    await frame('#empty [data-action="folder"]');
    console.log('Arduino',await bars());
    await capture('arduino');
    await page.locator('.part.statusbar').getByText('Chat',{exact:true}).first().click();
    side=await frame('#new');
    await side.getByText('Browser',{exact:true}).click();
    await page.locator('.tab').getByText('Browser',{exact:true}).first().waitFor();
    await capture('browser');
    console.log('Browser',await bars());
    await side.getByText('More',{exact:true}).click();
    await side.getByText('Code Review',{exact:true}).click();
    await page.locator('.part.auxiliarybar:visible').waitFor();
    console.log('Review',await bars());
  }catch(e){console.log('Failure',await bars(),errors);await capture('failure');throw e}
  finally{await app.close()}
  assert.deepEqual(errors,[]);
}
(async()=>{for(const t of [null,'Light Modern','Default High Contrast'])await run(t)})().catch(e=>{console.error(e);process.exitCode=1});
