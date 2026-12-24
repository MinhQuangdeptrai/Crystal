'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const dir = path.resolve('.crystal-local/c13/clean'),
  original = path.join(process.env.LOCALAPPDATA, 'Crystal', 'Arduino');
process.env.LOCALAPPDATA = dir;
const home = path.join(dir, 'Crystal', 'Arduino');
assert.ok(!fs.existsSync(home));
fs.mkdirSync(path.join(home, 'bin'), { recursive: true });
fs.copyFileSync(path.join(original, 'bin/arduino-cli.exe'), path.join(home, 'bin/arduino-cli.exe'));
const ext = path.resolve('.crystal-local/m7/package-c-12/resources/app/extensions/crystal-foundation');
const cli = require(path.join(ext, 'arduino.cjs'));
(async () => {
  await cli.setup();
  for (const file of fs.readdirSync(path.join(original, 'data')).filter((s) => s.includes('index.json')))
    fs.copyFileSync(path.join(original, 'data', file), path.join(home, 'data', file));
  for (const args of [
    ['board', 'listall'],
    ['core', 'list'],
    ['lib', 'list'],
    ['board', 'list'],
  ]) {
    const data = await cli.run(args);
    console.log(args.join(' '), Object.keys(data), data.detected_ports?.length);
  }
  try {
    await require(path.join(ext, 'embedded-manager.cjs')).selectBoard({
      showInformationMessage: console.log,
    });
  } catch (e) {
    console.log('c-12 selectBoard:', e.message);
  }
})();
