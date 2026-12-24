'use strict';
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { compile, devices, libraries, details } = require(path.join(ext, 'firmware.cjs'));
const { run } = require(path.join(ext, 'arduino.cjs'));
async function main() {
  fs.mkdirSync('.crystal-local/m8',{recursive:true});
  const root = fs.mkdtempSync(path.resolve('.crystal-local/m8/sketch-'));
  const file = path.join(root, path.basename(root) + '.ino');
  const ports = await devices();
  console.log(
    'Serial ports',
    ports.map((p) => [p.port, p.boards.length]),
  );
  const installed = await libraries();
  assert.ok(installed.some((l) => l.name === 'Servo'));
  const boards = (await run(['board', 'listall'])).boards;
  for (const fqbn of [
    'arduino:avr:uno',
    'arduino:avr:nano',
    'esp32:esp32:esp32',
    'esp32:esp32:esp32s3',
    'esp32:esp32:esp32c3',
  ]) {
    console.log(fqbn, boards.find((b) => b.fqbn === fqbn)?.name);
    assert.ok(boards.some((b) => b.fqbn === fqbn));
  }
  for (const [fqbn, src] of [
    ['arduino:avr:uno', '#include <Servo.h>\nServo example;\nvoid setup(){}\nvoid loop(){}'],
    ['arduino:avr:uno', 'void setup(){ missing_symbol(); }\nvoid loop(){}'],
    ['esp32:esp32:esp32', 'void setup(){}\nvoid loop(){delay(100);}'],
  ]) {
    fs.writeFileSync(file, src);
    const config = { sketch: path.basename(file), fqbn };
    const version = (await details(config)).version;
    const start = Date.now();
    let tail = '';
    const output=fs.mkdtempSync(path.resolve('.crystal-local/m8/artifacts-'));
    const result = await compile(root, config, (s) => (tail = (tail + s).slice(-1500)),undefined,output);
    if(result.success){
      const artifact=path.join(output,path.basename(file)+(fqbn.startsWith('esp32:')?'.bin':'.hex'));
      result.artifactBytes=fs.statSync(artifact).size;
      assert.ok(result.artifactBytes>0);
      if(fqbn==='arduino:avr:uno')assert.ok(result.used.some(l=>l.name==='Servo'));
    }
    console.log(JSON.stringify({ version, ms: Date.now() - start, ...result }));
    if (result.success !== !src.includes('missing_symbol')) {
      console.error(tail);
      throw Error('Unexpected compile outcome');
    }
    if (!result.success) assert.ok(result.diagnostics.some((d) => d.message.includes('missing_symbol')));
  }
}
main().catch((e) => {
  console.error(e.message.slice(-420));
  process.exitCode = 1;
});
