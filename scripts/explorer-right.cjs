'use strict';
const { profile, launch } = require('./m7-desktop.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const dir = profile();
  const folder = path.join(dir,'ExplorerLab');
  fs.mkdirSync(folder);
  fs.writeFileSync(path.join(folder,'demo.js'),'// sample\n');
  for(const run of ['first','restart']) {
    const {app,page} = await launch(process.argv[2],dir,folder);
    try {
      page.setDefaultTimeout(12000);
      let chat;
      for(let i=0;i<80&&!chat;i++){
        for(const f of page.frames()) if(await f.locator('#new').isVisible().catch(()=>false)) chat=f;
        await page.waitForTimeout(160);
      }
      assert.ok(chat);
      const right = page.locator('.part.auxiliarybar');
      const file = right.getByText('demo.js',{exact:true}).first();
      if(!await file.isVisible()){
        await chat.getByText('More',{exact:true}).click();
        await chat.getByText('Explorer',{exact:true}).click();
      }
      await file.waitFor();
      const boxes = await page.evaluate(()=>['sidebar','editor','auxiliarybar'].map(k=>{
        const r=document.querySelector('.part.'+k).getBoundingClientRect();
        return [r.left,r.right];
      }));
      console.log(run,boxes);
      assert.ok(boxes.every(([x,y])=>y>x) && boxes[0][1]<=boxes[1][0] && boxes[1][1]<=boxes[2][0]);
      assert.ok(await chat.locator('#new').isVisible());
      await file.dblclick();
      await page.locator('.part.editor .tab').filter({hasText:'demo.js'}).first().waitFor();
      await page.waitForTimeout(450);
    } finally {await app.close();}
  }
})().catch(e=>{console.error(e.message);process.exitCode=1});
