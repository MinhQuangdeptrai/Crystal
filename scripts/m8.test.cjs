'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  path = require('node:path'),
  fs = require('node:fs');
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const fw = require(path.join(ext, 'firmware.cjs'));
const { BufferLog, values } = require(path.join(ext, 'serial.cjs'));
const { parse, targets } = require(path.join(ext, 'brain/parse.cjs'));
const { projectSettings } = require(path.join(ext, 'embedded.cjs'));
const tools = require(path.join(ext, 'embedded-tools.cjs'));
test('Arduino sidebar toolbar dispatch, project gate and narrow layout', async t => {
  const browser = await require('../.crystal-local/m1-code-oss/node_modules/playwright').chromium.launch({headless:true});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:220,height:650}});
  await page.evaluate(() => {
    window.calls = [];
    window.acquireVsCodeApi = () => ({postMessage:id => window.calls.push(id)});
  });
  await page.setContent(fs.readFileSync(path.join(ext,'arduino.html'),'utf8').replaceAll('%n%','dGVzdG5vbmNl'));
  const emit = data => page.evaluate(s => window.postMessage(s,'*'),data);
  await emit({unavailable:true});
  await page.locator('#empty button').waitFor({timeout:2500});
  assert.equal(await page.locator('header').isVisible(),false);
  await emit({board:'ESP32-S3 Dev Module with a long description',port:'COM5',offline:true,sketch:'a'.repeat(50)+'.ino'});
  await page.locator('header').waitFor({timeout:2500});
  assert.match(await page.locator('#port').innerText(),/offline/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const actions=['create','sketch','board','port','verify','upload','serial','output','boards','libraries'];
  for (const id of actions) await page.locator('[data-action='+id+']').first().click({timeout:1800});
  assert.deepEqual(await page.evaluate(()=>window.calls),['ready',...actions]);
  await emit({busy:true});
  await page.waitForSelector('[data-action=upload]:disabled',{timeout:2000});
  assert.ok(await page.locator('[data-action=output]').isEnabled());
});
test('SIMULATED serial stream is bounded and line-oriented', () => {
  const data = new BufferLog();
  for (let i = 0; i < 300; i++) data.push('x:-1.4 y=2e2\n'.repeat(100));
  assert.equal(data.lines.length, 2000);
  assert.equal(data.skipped, 28000);
  data.push('abc:');
  data.push('42\r\n');
  assert.equal(data.lines.at(-1).data.abc, 42);
  assert.equal(data.lines[0].data.y, 200);
  data.push('X'.repeat(80000));
  assert.ok(data.partial.length <= 1024);
  assert.equal(Object.keys(values('1 '.repeat(999))).length, 16);
  data.clear();
  assert.equal(data.lines.length, 0);
});
test('project config survives state serialization without leaking into another folder', async () => {
  let snapshot = {};
  const state = {
    get: (k, f) => snapshot[k] ?? f,
    update: (k, v) => {
      snapshot = JSON.parse(JSON.stringify({ ...snapshot, [k]: v }));
    },
  };
  const cfg = { fqbn: 'arduino:avr:nano', options: { cpu: 'atmega328old' }, port: 'COM999', baud: 9600 };
  await projectSettings(state, 'one').write(cfg);
  assert.deepEqual(projectSettings(state, 'one').read(), cfg);
  assert.equal(fw.target(projectSettings(state, 'one').read()), 'arduino:avr:nano:cpu=atmega328old');
  assert.equal(projectSettings(state, 'two').read().port, undefined);
  assert.throws(() => fw.target({ ...cfg, options: { cpu: '--x,flag=bad' } }));
  assert.throws(() => fw.sketch(process.cwd(), '../outside.ino'));
});
test('Brain indexes sketches, includes, C++ and hardware metadata', () => {
  const r = parse(
    'src/device.ino',
    '#include "device.h"\n#include <Servo.h>\nvoid setup() {}\nvoid loop() {}',
  );
  assert.equal(r.symbols.length, 2);
  assert.equal(r.entries.length, 2);
  assert.equal(r.imports[1].spec, 'Servo.h');
  assert.ok(targets('src/device.ino', r.imports[0]).includes('src/device.h'));
  assert.equal(parse('module.cpp', 'int sample() {').symbols[0].name, 'sample');
  assert.equal(parse('sketch.yaml', 'default_fqbn: arduino:avr:uno').imports[0].spec, 'arduino/avr/uno');
});
test('embedded contract has no hardware-write operation or arbitrary build arguments', () => {
  for (const name of ['upload', 'flash', 'send', 'serial_write', 'run'])
    assert.throws(() => tools.validate(name, {}));
  assert.throws(() => tools.validate('compile_firmware', { flags: 'anything' }));
  assert.throws(() => tools.validate('propose_firmware_fix', { proposal: 'password=secret_data' }));
  assert.equal(tools.names.length, 7);
});
test('SIMULATED serial webview filters, pauses, resumes and requests bounded exports', async (t) => {
  const browser = await require('../.crystal-local/m1-code-oss/node_modules/playwright').chromium.launch({
    headless: true,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.evaluate(() => {
    window.calls = [];
    window.acquireVsCodeApi = () => ({ postMessage: (m) => window.calls.push(m) });
  });
  await page.setContent(
    fs.readFileSync(path.join(ext, 'serial.html'), 'utf8').replaceAll('%n%', 'dGVzdG5vbmNl'),
  );
  const sample = new BufferLog();
  sample.push('SIMULATED\nx:1 y:3\n');
  async function emit() {
    await page.evaluate(
      (rows) =>
        window.postMessage(
          { rows, plot: rows.slice(1), status: 'SIMULATED', skipped: 0, baud: 9600, connected: false },
          '*',
        ),
      sample.lines,
    );
    await page.waitForFunction(
      (n) => document.querySelector('pre').textContent.includes(n),
      sample.lines.at(-1).text,
      { timeout: 2000 },
    );
  }
  await emit();
  assert.match(await page.locator('#legend').innerText(), /y 3/);
  await page.locator('#pause').click();
  sample.push('x:2 y:4\n');
  await emit();
  assert.match(await page.locator('#legend').innerText(), /x 1/);
  await page.locator('#pause').click();
  await emit();
  await page.waitForFunction(() => document.querySelector('#legend').textContent.includes('y 4'), null, {
    timeout: 2500,
  });
  assert.match(await page.locator('#legend').innerText(), /y 4/);
  await page.locator('#filter').fill('SIMULATED');
  assert.doesNotMatch(await page.locator('pre').innerText(), /x:2/);
  await page.locator('#history').selectOption('50');
  for (const id of ['csv', 'save', 'clear', 'reset']) await page.locator('#' + id).click();
  const msgs = await page.evaluate(() => window.calls.slice(-4));
  assert.equal(msgs[0].points, 50);
  assert.deepEqual(
    msgs.map((m) => m.action),
    ['csv', 'save', 'clear', 'reset'],
  );
  assert.ok(await page.locator('#send').isDisabled());
});
