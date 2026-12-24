'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { Worker } = require('node:worker_threads');
const { once } = require('node:events');
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { totals } = require(path.join(ext, 'snapshot-lines.cjs'));
test('M10 snapshot line totals include additions, deletions, repeated lines and final newline changes', () => {
  assert.deepEqual(totals([{old:null,current:'a\nb\n'},{old:'d',current:null}]),{plus:2,minus:1});
  assert.deepEqual(totals([{old:'a\nb\na\n',current:'b\na\nc\n'}]),{plus:1,minus:1});
  assert.deepEqual(totals([{old:'x',current:'x\n'}]),{plus:1,minus:1});
  assert.equal(totals([{old:'x\n'.repeat(2000),current:'y\n'.repeat(2000)}]),undefined);
});
test('M10 worker returns only line totals for the exact batch and rejects a stale workspace key',async t=>{
  const dir=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'crystal-m10-')));
  const root=path.join(dir,'project');
  fs.mkdirSync(root);
  const file=path.join(root,'main.c');
  fs.writeFileSync(file,'before\n');
  const worker=new Worker(path.join(ext,'snapshot-store.cjs'), {workerData:{snapshots:true,root,storage:path.join(dir,'store'),exclude:[]}});
  t.after(async()=>{await worker.terminate();fs.rmSync(dir,{recursive:true,force:true,maxRetries:4});});
  async function call(query) {
    worker.postMessage({id:1,query});
    return (await once(worker,'message'))[0];
  }
  assert.equal((await call()).result.count,1);
  fs.writeFileSync(file,'after\nnext\n');
  const {rows,key}=(await call()).result;
  const batch=rows[0].batch;
  assert.deepEqual(await call({counts:true,batch,key}),{id:1,result:{plus:2,minus:1}});
  assert.equal((await call({counts:true,batch,key:key+'x'})).error,true);
});
