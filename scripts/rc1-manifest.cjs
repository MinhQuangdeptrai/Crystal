'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { hash, out, candidate, installer } = require('./rc1-build.cjs');
const release = require('../release/rc1.json');
const build = require('../evidence/rc1/build.json');
assert.equal(hash(path.join(out, installer)), build.sha256);
assert.equal(hash('release/rc1-payload.json'), release.payload.sha256);
assert.equal(build.manifestSHA256, release.payload.sha256);
assert.equal(hash(path.join(candidate, 'Crystal.exe')), release.payload.exeSha256);
assert.equal(build.installer, release.installer.file);
assert.ok(build.compiledScriptSHA256);
for (const file of [path.join(out, installer), path.join(candidate, 'Crystal.exe')]) {
  const status = execFileSync('pwsh', ['-NoProfile', '-Command',
    '(Get-AuthenticodeSignature -LiteralPath $env:RC1_FILE).Status.ToString()'],
    { env: { ...process.env, RC1_FILE: file }, encoding: 'utf8' });
  assert.equal(status.trim(), 'NotSigned');
}
release.installer.bytes = build.bytes;
release.installer.sha256 = build.sha256;
release.installer.recipe = 'scripts/rc1-build.cjs';
release.installer.recipeSHA256 = hash(release.installer.recipe);
release.installer.compiledScriptSHA256 = build.compiledScriptSHA256;
fs.writeFileSync('release/rc1.json', JSON.stringify(release, null, 2) + '\n');
for (const file of ['rc1.json', 'rc1-payload.json'])
  fs.copyFileSync(path.join('release', file), path.join(out, file));
const sums = [installer, 'rc1.json', 'rc1-payload.json'].map(file => hash(path.join(out, file)) + '  ' + file);
for (const dir of ['release', out])
  fs.writeFileSync(path.join(dir, 'rc1.sha256'), sums.join('\n') + '\n');
console.log(sums);
