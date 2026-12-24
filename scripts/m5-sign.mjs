// Run via ELECTRON_RUN_AS_NODE with NODE_PATH pointing to the packaged modules.
import { createHash, createPublicKey } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync, unlinkSync, rmdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import assert from 'node:assert/strict';
const app = resolve('.crystal-local/VSCode-win32-x64/resources/app');
const modulePath = join(app, 'node_modules/@vscode/vsce-sign/verify.mjs');
assert.ok(readFileSync(modulePath).equals(readFileSync('registry/open-vsx-sign/verify.mjs')));
const { verify } = await import(pathToFileURL(modulePath));
const { ZipFile } = createRequire(import.meta.url)(join(app, 'node_modules.asar/yazl'));
const vsix = resolve('.crystal-local/vsix/EditorConfig.EditorConfig-0.18.2.vsix');
const base = 'https://open-vsx.org/api/EditorConfig/EditorConfig/0.18.2';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const meta = await (await fetch(base, { redirect: 'error' })).json();
const key = new URL(meta.files.publicKey);
assert.match(key.href, /^https:\/\/open-vsx.org\/api\/-\/public-key\/[a-f0-9-]{36}$/);
const pem = await (await fetch(key, { redirect: 'error' })).text();
const publicKey = createPublicKey(pem);
assert.equal(publicKey.asymmetricKeyType, 'ed25519');
const report = {
  at: Date.now(),
  adapter: digest(readFileSync(modulePath)),
  package: digest(readFileSync(vsix)),
  metadata: base,
  key: key.href,
  type: publicKey.asymmetricKeyType,
  spkiSHA256: digest(publicKey.export({ type: 'spki', format: 'der' })),
  tests: [],
};
const folder = mkdtempSync(resolve('.crystal-local/m5-lab/verify-'));
const raw = join(folder, 'package.vsix'),
  sig = join(folder, 'signed.sigzip'),
  bad = join(folder, 'bad.sigzip');
const network = globalThis.fetch;
async function test(label, expected, packagePath = vsix, signature = sig) {
  const r = await verify(packagePath, signature);
  report.tests.push({ label, ...r });
  assert.equal(r.code, expected);
}
try {
  assert.equal(new URL(meta.files.signature).origin, 'https://open-vsx.org');
  const redirect = await fetch(meta.files.signature, { redirect: 'manual' });
  const link = new URL(redirect.headers.get('location'));
  assert.equal(link.origin, 'https://openvsx.eclipsecontent.org');
  report.signatureHost = link.host;
  const response = await fetch(link, { redirect: 'error' });
  assert.ok(response.ok);
  writeFileSync(sig, new Uint8Array(await response.arrayBuffer()), { flag: 'wx' });
  await test('registry original', 'Success');
  // Keep the ZIP readable and change the archive comment only.
  const bytes = readFileSync(vsix);
  assert.equal(bytes.readUInt32LE(bytes.length - 22), 0x06054b50);
  bytes.writeUInt16LE(1, bytes.length - 2);
  writeFileSync(raw, Buffer.concat([bytes, Buffer.from('x')]), { flag: 'wx' });
  await test('modified VSIX', 'SignatureIsInvalid', raw);
  const zip = new ZipFile();
  zip.addBuffer(Buffer.alloc(64), '.signature.sig');
  zip.end();
  await pipeline(zip.outputStream, createWriteStream(bad, { flags: 'wx' }));
  await test('wrong signature', 'SignatureIsInvalid', vsix, bad);
  writeFileSync(bad, 'invalid');
  await test('invalid ZIP', 'UnknownError', vsix, bad);
  await test('missing signature', 'UnknownError', vsix, join(folder, 'absent'));
  // Test-only fault injection inside this verifier process. No registry or product settings changed.
  globalThis.fetch = async () => {
    throw Error('unavailable');
  };
  await test('simulated offline metadata', 'UnknownError');
  globalThis.fetch = async () => Response.json({ files: { publicKey: 'https://example.invalid/key' } });
  await test('simulated foreign key URL', 'Untrusted');
  globalThis.fetch = async (url) =>
    String(url) === key.href ? new Response('no key', { status: 503 }) : Response.json(meta);
  await test('simulated key outage', 'UnknownError');
  console.log(JSON.stringify(report, null, 2));
} finally {
  globalThis.fetch = network;
  for (const f of [raw, bad, sig])
    try {
      unlinkSync(f);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  rmdirSync(folder);
}
