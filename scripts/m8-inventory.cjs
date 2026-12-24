'use strict';
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const fw = require(path.join(ext, 'firmware.cjs')),
  a = require(path.join(ext, 'arduino.cjs'));
async function main() {
  assert.ok(await a.detect());
  console.log('CLI', (await a.run(['version'])).VersionString);
  console.log('Port driver status', await a.drivers());
  for (const fqbn of ['arduino:avr:uno', 'esp32:esp32:esp32']) {
    const details = await fw.details({ fqbn });
    const tools = details.tools_dependencies;
    const missing = tools.filter(
      (t) => !fs.existsSync(path.join(a.home, 'data/packages', t.packager, 'tools', t.name, t.version)),
    );
    console.log(
      fqbn,
      'tools',
      tools.length,
      'missing',
      missing.map((t) => t.name),
    );
    assert.equal(missing.length, 0);
  }
  const opt = await fw.details({ fqbn: 'arduino:avr:nano', options: { cpu: 'atmega328old' } });
  assert.ok(opt.config_options[0].values.some((v) => v.value === 'atmega328old' && v.selected));
  console.log('Nano CPU option accepted');
  const before = await fw.libraries();
  const name = 'Adafruit GFX Library',
    dep = 'Adafruit BusIO';
  assert.ok(
    !before.some((l) => [name, dep].includes(l.name)),
    'Test libraries already present. Preserve them.',
  );
  const entry = (await a.run(['lib', 'search', name])).libraries.find((l) => l.name === name);
  assert.ok(entry.releases['2.0.1'].dependencies.some((d) => d.name === dep));
  await a.run(['lib', 'install', name + '@2.0.1'], false);
  const after = await fw.libraries();
  console.log('Managed libraries', after);
  assert.ok(after.some((l) => l.name === name && l.version === '2.0.1') && after.some((l) => l.name === dep));
  for (const remove of [name, dep]) await a.run(['lib', 'uninstall', remove], false);
  assert.deepEqual(await fw.libraries(), before);
  console.log('Removed fixture libraries and verified original inventory');
}
main().catch((e) => {
  console.error(e.message.slice(-400));
  process.exitCode = 1;
});
