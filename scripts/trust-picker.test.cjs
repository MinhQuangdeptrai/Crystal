'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('Crystal trust picker contract uses only the explicit local selection and honors cancellation', async () => {
  let command, selection;
  const writes = [];
  const folder = { scheme:'file', path:'/d:/demo', fsPath:'d:\\demo' };
  const dialog = { showOpenDialog: async options => {
    assert.match(options.openLabel, /and Trust$/);
    return selection;
  }};
  const trust = {
    getUriTrustInfo: async uri => ({trusted:writes.includes(uri)}),
    setUrisTrust: async (uris,value) => {assert.equal(value,true); writes.push(...uris);}
  };
  vm.runInNewContext(fs.readFileSync('scripts/m10-trust.js','utf8'),{
    _register(){}, CommandsRegistry:{registerCommand:(_,fn)=>{command=fn;}},
    IFileDialogService:dialog, IWorkspaceTrustManagementService:trust,
    IFileService:{stat:async()=>({isDirectory:true})}
  });
  const run = () => command({get:id=>id},'d:\\unrelated');
  assert.equal(await run(),undefined);
  for(const invalid of [[folder,folder],[{...folder,path:'/d:/'}],[{...folder,scheme:'vscode-remote'}],[{...folder,authority:'server'}]]){
    selection=invalid;
    await assert.rejects(run());
  }
  assert.deepEqual(writes,[]);
  selection=[folder];
  assert.equal(await run(),folder.fsPath);
  assert.equal(await run(),folder.fsPath);
  assert.deepEqual(writes,[folder]);
});
