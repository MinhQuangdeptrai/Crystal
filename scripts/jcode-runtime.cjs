'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const pin = require('../extensions/crystal-foundation/jcode/pin.json');
const hash = (data) => createHash('sha256').update(data).digest('hex');
const source = path.resolve('.crystal-local/jcode-audit'),
  lab = path.resolve('.crystal-local/jcode-lab');
const sdk = path.join(source, 'sdk/typescript');
const git = (...args) => execFileSync('git', args, { cwd: source, encoding: 'utf8' }).trim();

function prepare(destination) {
  assert.equal(git('rev-parse', 'HEAD'), pin.commit);
  assert.equal(git('status', '--porcelain'), '');
  const copy = (from, to, digest) => {
    if (digest) assert.equal(hash(fs.readFileSync(from)), digest, from);
    fs.cpSync(from, path.join(destination, to), { recursive: true, errorOnExist: true, force: false });
  };
  assert.equal(hash(fs.readFileSync(path.join(source, 'Cargo.lock'))), pin.cargo);
  assert.equal(hash(fs.readFileSync(path.join(sdk, 'package-lock.json'))), pin.npm);
  copy(path.join(lab, 'jcode.exe'), 'jcode.exe', pin.exe);
  copy(path.join(source, 'target/release/jcode-harness-api-bridge.exe'), 'bridge.exe', pin.bridge);
  copy(path.join(source, 'LICENSE'), 'LICENSE');
  copy(path.join(sdk, 'LICENSE'), 'SDK-LICENSE');
  fs.writeFileSync(path.join(destination, 'package.json'), '{"type":"module","private":true}\n');
  copy(path.join(sdk, 'dist'), 'dist');
  for (const name of ['ajv', 'fast-deep-equal', 'fast-uri', 'json-schema-traverse', 'require-from-string']) {
    const dep = path.join(sdk, 'node_modules', name);
    assert(fs.readdirSync(dep).some((f) => /^license/i.test(f)));
    copy(dep, 'node_modules/' + name);
  }
  const records = {};
  for (const file of fs.readdirSync(destination, { recursive: true }).sort()) {
    const name = path.join(destination, file);
    const stat = fs.lstatSync(name);
    assert(!stat.isSymbolicLink());
    if (stat.isFile()) records[file.replaceAll('\\', '/')] = hash(fs.readFileSync(name));
  }
  const manifest = JSON.stringify(records);
  console.log('Managed Jcode', Object.keys(records).length, hash(manifest));
  assert.equal(hash(manifest), pin.tree);
  fs.writeFileSync(path.join(destination, 'inventory.json'), manifest);
}
module.exports = { prepare };
if (require.main === module) prepare(fs.mkdtempSync(path.join(lab, 'verify-')));
