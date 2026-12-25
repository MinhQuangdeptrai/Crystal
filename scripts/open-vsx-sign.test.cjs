'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

function loadVerifier(dir) {
  let target = path.resolve(__dirname, '../registry/open-vsx-sign/verify.mjs');
  if (process.env.CRYSTAL_TEST_EXTENSION) {
    const staged = path.resolve(
      process.env.CRYSTAL_TEST_EXTENSION,
      '../../node_modules/@vscode/vsce-sign/verify.mjs',
    );
    if (fs.existsSync(staged)) target = staged;
  }
  const source = fs.readFileSync(target, 'utf8');
  const yauzl = path.resolve(__dirname, '../.crystal-local/m1-code-oss/node_modules/yauzl');
  const temp = path.join(dir, 'verify-test.mjs');
  fs.writeFileSync(temp, source.replace('../../../node_modules.asar/yauzl', yauzl.replaceAll('\\', '/')));
  return import(pathToFileURL(temp).href);
}

function yazlModule() {
  return require(path.resolve(__dirname, '../.crystal-local/m1-code-oss/node_modules/yazl'));
}

async function buildZip(entries) {
  const { ZipFile } = yazlModule();
  const zip = new ZipFile();
  for (const [name, data, compress = true] of entries) {
    zip.addBuffer(Buffer.from(data), name, { compress });
  }
  zip.end();
  const chunks = [];
  for await (const chunk of zip.outputStream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function spoofUncompressedSize(buf, claimed) {
  const out = Buffer.from(buf);
  let foundLocal = 0;
  let foundCentral = 0;
  for (let i = 0; i <= out.length - 4; i++) {
    const sig = out.readUInt32LE(i);
    if (sig === 0x04034b50 && i + 26 <= out.length) {
      out.writeUInt32LE(claimed, i + 22);
      foundLocal++;
    } else if (sig === 0x08074b50 && i + 16 <= out.length) {
      out.writeUInt32LE(claimed, i + 12);
    } else if (sig === 0x02014b50 && i + 28 <= out.length) {
      out.writeUInt32LE(claimed, i + 24);
      foundCentral++;
    }
  }
  assert.ok(foundLocal >= 1 && foundCentral >= 1);
  return out;
}

test('Open VSX verifier rejects oversized decompressed entry with spoofed ZIP header', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crystal-vsx-verify-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { verify } = await loadVerifier(dir);
  const vsix = path.join(dir, 'test.vsix');
  const sig = path.join(dir, 'test.sigzip');
  const validSig = path.join(dir, 'valid.sigzip');
  fs.writeFileSync(
    vsix,
    await buildZip([
      ['extension/package.json', JSON.stringify({ publisher: 'test', name: 'pkg', version: '1.0.0' })],
      ['extension.vsixmanifest', '<Identity TargetPlatform="universal" />'],
    ]),
  );
  const rawSig = await buildZip([['.signature.sig', Buffer.alloc(4096)]]);
  fs.writeFileSync(sig, spoofUncompressedSize(rawSig, 64));
  fs.writeFileSync(validSig, await buildZip([['.signature.sig', Buffer.alloc(64)]]));

  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls++;
    throw Error('network blocked in unit test');
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  assert.deepEqual(await verify(vsix, sig), { code: 'UnknownError', didExecute: false });
  assert.equal(fetchCalls, 0);
  // Confirm a real 64-byte signature passes readEntry and reaches metadata download.
  assert.deepEqual(await verify(vsix, validSig), { code: 'UnknownError', didExecute: false });
  assert.equal(fetchCalls, 1);
});
