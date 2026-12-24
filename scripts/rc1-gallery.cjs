'use strict';
// Exercise the actual gallery CLI. Negative cases pre-position a readable ZIP in a fresh download cache.
const { base, candidate, hash } = require('./rc1-build.cjs');
const { join } = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const app = process.argv.includes('--stage') ? candidate : join(base, 'installed');
const pkg = 'editorconfig.editorconfig',
  version = '0.18.2',
  id = pkg + '@' + version;
const cli = (dir, action) => {
  const r = spawnSync(
    join(app, 'Crystal.exe'),
    [
      join(app, 'resources/app/out/cli.js'),
      '--user-data-dir',
      join(dir, 'data'),
      '--extensions-dir',
      join(dir, 'extensions'),
      ...action,
    ],
    {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      windowsHide: true,
      timeout: 100000,
      encoding: 'utf8',
    },
  );
  assert.ifError(r.error);
  return { code: r.status, output: r.stdout + r.stderr };
};
const mode = process.argv[2],
  dir = fs.mkdtempSync(join(base, 'gallery-' + mode + '-'));
const cache = join(dir, 'data/CachedExtensionVSIXs');
fs.mkdirSync(cache, { recursive: true });
const fixture = '.crystal-local/vsix/EditorConfig.EditorConfig-0.18.2.vsix';
assert.equal(hash(fixture), require('../evidence/m5/signature.json').package);
const name = pkg + '-' + version + (process.argv.includes('--legacy-cache-probe') ? '' : '-universal');
let attempted;
if (mode === 'tampered') {
  const path = join(cache, name);
  const bytes = fs.readFileSync(fixture);
  assert.equal(bytes.readUInt32LE(bytes.length - 22), 0x06054b50);
  bytes.writeUInt16LE(1, bytes.length - 2);
  fs.writeFileSync(path, Buffer.concat([bytes, Buffer.from('X')]));
  attempted = hash(path);
} else assert.equal(mode, 'valid');
const run = cli(dir, ['--install-extension', id]);
const logs = join(dir, 'data/logs');
let text = run.output;
if (fs.existsSync(logs))
  for (const p of fs.readdirSync(logs, { recursive: true }))
    if (p.endsWith('.log')) text += '\n' + fs.readFileSync(join(logs, p), 'utf8');
const list = cli(dir, ['--list-extensions', '--show-versions']);
const installed = list.output.toLowerCase().includes(id);
const receipt = {
  at: Date.now(),
  target: app === candidate ? 'candidate' : 'installed',
  id,
  mode,
  attempted,
  exit: run.code,
  listExit: list.code,
  installed,
  files: fs.readdirSync(join(dir, 'extensions')).filter((p) => p.toLowerCase().startsWith(pkg)),
  cache: fs.readdirSync(cache).filter((p) => p.startsWith(pkg)),
  status: [
    ...new Set(
      text.match(
        /SignatureIsInvalid|SignatureVerificationFailed|Signature verification failed|Untrusted|Executed: true|Success|UnknownError|not found|not executed|not signed/gi,
      ),
    ),
  ],
};
fs.writeFileSync(join(dir, 'cli.txt'), text);
console.log(dir, receipt);
assert.equal(list.code, 0);
if (mode === 'tampered') {
  assert.ok(
    run.code !== 0 &&
      !installed &&
      !receipt.files.length &&
      !fs.existsSync(join(cache, name)) &&
      text.includes('SignatureIsInvalid'),
  );
} else {
  assert.ok(run.code === 0 && installed && receipt.files.length === 1);
  const actual = join(dir, 'extensions', receipt.files[0], 'package.json');
  const m = JSON.parse(fs.readFileSync(actual));
  assert.equal(m.version, version);
  assert.equal((m.publisher + '.' + m.name).toLowerCase(), pkg);
  receipt.remove = cli(dir, ['--uninstall-extension', pkg]).code;
  assert.equal(receipt.remove, 0);
  assert.ok(!cli(dir, ['--list-extensions']).output.toLowerCase().includes(pkg));
}
if (app !== candidate)
  fs.writeFileSync('evidence/rc1/gallery-' + mode + '.json', JSON.stringify(receipt, null, 2) + '\n');
