'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const stage = process.argv[2];
assert.match(stage, /^c-\d+$/);
const base = path.resolve('.crystal-local/m7'),
  root = path.join(base, 'package-' + stage);
const inventory = fs.readFileSync(path.join(base, 'payload-' + stage + '.json'));
const hash = (data) => crypto.createHash('sha256').update(data).digest('hex');
const rows = JSON.parse(inventory);
const prefix = 'resources/app/extensions/crystal-foundation/';
let total = 0;
for (const name of fs.readdirSync(root, { recursive: true })) {
  const file = path.join(root, name);
  const stat = fs.lstatSync(file);
  assert(!stat.isSymbolicLink());
  if (stat.isDirectory()) continue;
  const rel = name.replaceAll('\\', '/');
  const bytes = fs.readFileSync(file);
  assert.equal(hash(bytes), rows[rel], rel);
  if (process.env.VILAO_API_KEY && bytes.includes(process.env.VILAO_API_KEY)) throw Error('Credential leak');
  if (rel.startsWith(prefix)) {
    const local = path.join('extensions/crystal-foundation', rel.slice(prefix.length));
    if (fs.existsSync(local)) assert.equal(hash(fs.readFileSync(local)), rows[rel], rel);
  }
  total++;
}
assert.equal(total, Object.keys(rows).length);
const app = path.join(root, 'resources/app');
const product = JSON.parse(fs.readFileSync(path.join(app, 'product.json')));
for (const [name, digest] of Object.entries(product.checksums)) {
  const data = fs.readFileSync(path.join(app, 'out', name));
  assert.equal(crypto.createHash('sha256').update(data).digest('base64').replace(/=+$/, ''), digest, name);
}
console.log(
  JSON.stringify(
    {
      stage,
      files: total,
      checksums: Object.keys(product.checksums).length,
      executable: path.join(root, 'Crystal.exe'),
      sha256: rows['Crystal.exe'],
      payloadSha256: hash(inventory),
      jcode: rows[prefix + 'jcode/runtime/jcode.exe'],
      job: rows[prefix+'jcode/job.exe'],
      bridge: rows[prefix + 'jcode/runtime/bridge.exe'],
    },
    null,
    2,
  ),
);
