'use strict';
// Host API harness only. Real local CLI inventory, toolchains and sketch files. Never open a serial port.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const ext=process.env.CRYSTAL_TEST_EXTENSION||path.resolve('extensions/crystal-foundation');
const embedded=require(path.join(ext,'embedded.cjs'));
const noop=()=>{};
const dir=path.resolve('.crystal-local/m8');
fs.mkdirSync(dir,{recursive:true});
const root=fs.realpathSync.native(fs.mkdtempSync(path.join(dir,'flow-')));
const state=path.join(root,'workspace-state.json');
const commands={},messages=[],prompts=[];
let tree;
const context={subscriptions:[],workspaceState:{
 get(key,fallback){return fs.existsSync(state)?JSON.parse(fs.readFileSync(state,'utf8'))[key]??fallback:fallback},
 update(key,value){fs.writeFileSync(state,JSON.stringify({[key]:value}))}
}};
const api={
 EventEmitter:class{fire(){}},ThemeIcon:class{},TreeItem:class{constructor(label){this.label=label;}},
 Uri:{file:fsPath=>({fsPath})},env:{},languages:{createDiagnosticCollection:()=>({clear:noop,set:noop})},
 workspace:{isTrusted:true,workspaceFolders:[{uri:{scheme:'file',fsPath:root}}],findFiles:async()=>[],textDocuments:[],onDidChangeWorkspaceFolders:noop},
 commands:{registerCommand:(key,fn)=>{commands[key]=fn}},
 window:{
  createOutputChannel:()=>({append:noop,appendLine:noop,show:noop,clear:noop}),
  createTreeView:(id,options)=>{tree=options.treeDataProvider;return {visible:false,onDidChangeVisibility:noop}},
  showQuickPick:async(items,{title})=>{
    if(title.startsWith('Select a sketch'))return items[0];
    if(title==='Select board')return items.find(x=>x.description==='arduino:avr:uno');
    if(title.startsWith('Serial port'))return items[0];
    throw Error('Unexpected picker');
  },
  showInputBox:async()=>'CrystalProbe',showTextDocument:noop,
  showWarningMessage:async message=>{prompts.push(message);return undefined;},
  showErrorMessage:message=>messages.push(message)
 }
};
function start(){
 const load=Module._load;
 try{
  Module._load=function(name,...args){return name==='vscode'?api:load.call(this,name,...args)};
  return embedded.install(context);
 }finally{Module._load=load}
}
function close(){for(const item of context.subscriptions.splice(0))item?.dispose?.()}
async function main(){
 start();
 for(const action of ['sketch','board','port','verify'])await commands['crystal.embedded.'+action]();
 assert.deepEqual(messages,[]);
 const store=embedded.projectSettings(context.workspaceState,root);
 const before=store.read();
 assert.equal(before.fqbn,'arduino:avr:uno');
 assert.ok(before.port&&before.buildTime);
 assert.equal(tree.getChildren().find(x=>x.label==='Verify / Compile').description,'Passed');
 close();
 const run=start();
 const cfg=await run(root,'claude','firmware_configuration',{},()=>true);
 assert.deepEqual(cfg,before);
 await assert.rejects(run(root,'claude','compile_firmware',{},()=>true));
 assert.equal(prompts.length,1);
 await assert.rejects(run(root,'antigravity','shared_serial',{},()=>true));
 await assert.rejects(run(root,'antigravity','upload',{},()=>true));
 await assert.rejects(run(root,'antigravity','installed_libraries',{},()=>false));
 assert.equal(store.read().buildTime,before.buildTime);
 console.log('PASS harness project reload, selected listed port '+cfg.port+' without opening, Uno build, denied agent build and hardware writes');
}
main().catch(e=>{console.error(e.message.slice(-320));process.exitCode=1}).finally(close);
