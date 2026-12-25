'use strict';
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const original = path.join(process.env.LOCALAPPDATA, 'Crystal', 'Arduino');
const root = path.resolve('.crystal-local/c13');
fs.mkdirSync(root, { recursive: true });
process.env.LOCALAPPDATA = fs.mkdtempSync(path.join(root, 'tests-'));
const a = require(path.join(ext, 'arduino.cjs')),
  m = require(path.join(ext, 'embedded-manager.cjs')),
  fw = require(path.join(ext, 'firmware.cjs'));
const cli = path.join(a.home, 'bin/arduino-cli.exe');
test('c13 omitted and null inventories, damaged responses', () => {
  assert.ok(fs.existsSync(a.setupScript()));
  for (const value of [undefined, null, [], [null]]) assert.deepEqual(a.list(value), []);
  assert.throws(() => a.list({}), /refresh indexes/);
});
test('c13 unavailable and partial CLI fail safely then recover offline', async () => {
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  const archive = 'arduino-cli_1.6.1_Windows_64bit.zip';
  fs.writeFileSync(path.join(a.home, archive), 'incomplete');
  await assert.rejects(a.run(['version']), /Setup/);
  fs.copyFileSync(path.join(original, 'bin/arduino-cli.exe'), cli);
  assert.equal((await a.run(['version'])).VersionString, '1.6.1');
  // Windows can briefly retain the executable image after process exit.
  for (let attempt = 0; ; attempt++) {
    try {
      fs.writeFileSync(cli, 'partial executable');
      break;
    } catch (e) {
      if (e.code !== 'EBUSY' || attempt >= 20) throw e;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  await assert.rejects(a.run(['version']), /Setup/);
  fs.copyFileSync(path.join(original, 'bin/arduino-cli.exe'), cli);
  assert.equal((await a.run(['version'])).VersionString, '1.6.1');
});
test('c13 real CLI first run without platforms or libraries, no identified board', async () => {
  for (const file of fs.readdirSync(path.join(original, 'data')).filter((s) => s.includes('index.json')))
    fs.copyFileSync(path.join(original, 'data', file), path.join(a.home, 'data', file));
  fs.cpSync(path.join(original, 'data/packages/builtin'), path.join(a.home, 'data/packages/builtin'), {
    recursive: true,
  });
  const notices = [],
    ui = {
      showInformationMessage: (t) => {
        notices.push(t);
        return new Promise(() => {});
      },
      showQuickPick: (items) => items.find((x) => x.startsWith('Installed')),
    };
  assert.equal(await m.selectBoard(ui), undefined);
  await m.manage('core', ui, assert.fail);
  await m.manage('lib', ui, assert.fail);
  assert.match(notices[0], /Board Manager/);
  assert.match(notices[1], /Search and install/);
  assert.match(notices[2], /Library Manager/);
  assert.deepEqual(await fw.libraries(), []);
  const ports = await fw.devices();
  assert.ok(Array.isArray(ports));
  await assert.rejects(fw.details({ fqbn: 'arduino:avr:uno' }), /Board Manager/);
});
