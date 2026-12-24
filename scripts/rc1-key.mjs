import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { createPublicKey, createHash } from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const { base, hash } = createRequire(import.meta.url)('./rc1-build.cjs');
const fixture = resolve('.crystal-local/vsix/EditorConfig.EditorConfig-0.18.2.vsix');
const record = JSON.parse(fs.readFileSync('evidence/m5/signature.json'));
const meta = await (await fetch(record.metadata, { redirect: 'error' })).json();
const url = new URL(meta.files.publicKey);
assert.equal(url.origin, 'https://open-vsx.org');
assert.match(url.pathname, /^\/api\/-\/public-key\/[a-f0-9-]{36}$/i);
const key = createPublicKey(await (await fetch(url, { redirect: 'error' })).text());
assert.equal(key.asymmetricKeyType, 'ed25519');
const fingerprint = createHash('sha256')
  .update(key.export({ type: 'spki', format: 'der' }))
  .digest('hex');
const adapter = join(base, 'installed/resources/app/node_modules/@vscode/vsce-sign/verify.mjs');
assert.equal(hash(adapter), hash('registry/open-vsx-sign/verify.mjs'));
const { verify } = await import(pathToFileURL(adapter));
const folder = join(fs.mkdtempSync(join(base, 'identity-')), 'CachedExtensionVSIXs');
fs.mkdirSync(folder);
const tests = [];
for (const name of [
  'editorconfig.editorconfig-0.18.2-universal',
  'unrelated.fixture-0.18.2-universal',
  'editorconfig.editorconfig-0.18.1-universal',
  'editorconfig.editorconfig-0.18.2-linux-x64',
]) {
  const file = join(folder, name);
  fs.copyFileSync(fixture, file);
  const result = await verify(file, resolve('.crystal-local/m5-lab/editorconfig.sigzip'));
  tests.push({ name, ...result });
  assert.equal(result.code, tests.length === 1 ? 'Success' : 'Untrusted');
}
const r = {
  at: Date.now(),
  metadata: record.metadata,
  key: url.href,
  fingerprint,
  sameAsM5: fingerprint === record.spkiSHA256,
  tests,
};
console.log(r);
fs.writeFileSync('evidence/rc1/key.json', JSON.stringify(r, null, 2) + '\n');
