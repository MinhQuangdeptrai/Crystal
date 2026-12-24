'use strict';
// Exercise the real manager and CLI in a separate disposable Arduino home.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ext=process.env.CRYSTAL_TEST_EXTENSION||path.resolve('extensions/crystal-foundation');
const original=path.join(process.env.LOCALAPPDATA,'Crystal','Arduino');
fs.mkdirSync('.crystal-local/m8',{recursive:true});
const temp=fs.mkdtempSync(path.resolve('.crystal-local/m8/packages-'));
process.env.LOCALAPPDATA=temp;
const a=require(path.join(ext,'arduino.cjs'));
assert.equal(a.home,path.join(temp,'Crystal','Arduino'));
const {manage}=require(path.join(ext,'embedded-manager.cjs'));
function copy(name){
 const dst=path.join(a.home,name);
 fs.mkdirSync(path.dirname(dst),{recursive:true});
 fs.cpSync(path.join(original,name),dst,{recursive:true,errorOnExist:true,force:false});
}
async function main(){
 copy('bin');copy('data/packages/builtin');
 for(const f of fs.readdirSync(path.join(original,'data')).filter(f=>/index\.json(\.sig)?$/.test(f)))copy('data/'+f);
 for(const f of fs.readdirSync(path.join(original,'downloads/packages')).filter(f=>/^(avr|arduinoOTA)/i.test(f)))copy('downloads/packages/'+f);
 for(const [kind,pkg,version] of [['core','arduino:avr','1.8.7'],['lib','Servo','1.2.2']]){
  let previous;
  for(const op of ['Search and install','Update to latest','Remove']){
   const ui={
    showInputBox:async()=>pkg,
    showQuickPick:async entries=>{
      const selected=entries.find(x=>x===op||x.label===pkg||x.label===version)||entries.find(x=>typeof x==='string'&&x.startsWith('Installed'));
      assert.ok(selected,'missing picker item for '+op);
      return selected;
    },
    showWarningMessage:async(_,opts,action)=>{assert.equal(opts.modal,true);return action;}
   };
   await manage(kind,ui,async args=>{
    assert.equal(args[0],kind);
    assert.equal(args[2].split('@')[0],pkg);
    await a.run(args,false);
   });
   const state=await a.run([kind,'list']);
   const actual=kind==='core'?state.platforms.find(x=>x.id===pkg)?.installed_version:state.installed_libraries.find(x=>x.library.name===pkg)?.library.version;
   if(op==='Remove')assert.equal(actual,undefined);
   else if(!previous)assert.equal(actual,version);
   else assert.ok(actual&&actual!==previous);
   previous=actual;
   console.log(pkg,op,actual||'absent');
  }
 }
}
main().catch(e=>{console.error(e.message.slice(-250));process.exitCode=1});
