import { createPublicKey, verify as verifySignature } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname } from 'node:path';

const require = createRequire(import.meta.url);
const yauzl = require('../../../node_modules.asar/yauzl');
const registry = 'https://open-vsx.org';

async function download(url, limit) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!response.ok || !response.body) throw Error('Open VSX verification resource unavailable.');
  const chunks = [];
  let size = 0;
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.byteLength;
      if (size > limit) throw Error('Open VSX verification resource too large.');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

async function readEntry(bytes, name, limit) {
  const zip = await new Promise((resolve, reject) =>
    yauzl.fromBuffer(bytes, { lazyEntries: true, autoClose: false },
      (error, file) => error ? reject(error) : resolve(file)));
  try {
    if (zip.entryCount > 100000) throw Error('Too many ZIP entries.');
    const match = await new Promise((resolve, reject) => {
      let found;
      zip.on('error', reject);
      zip.on('end', () => resolve(found));
      zip.on('entry', (entry) => {
        if (entry.fileName === name) {
          if (found || entry.uncompressedSize > limit) return reject(Error('Invalid verification ZIP entry.'));
          found = entry;
        }
        zip.readEntry();
      });
      zip.readEntry();
    });
    if (!match) throw Error('Missing verification ZIP entry.');
    const stream = await new Promise((resolve, reject) =>
      zip.openReadStream(match, (error, result) => error ? reject(error) : resolve(result)));
    const chunks = [];
    let size = 0;
    for await (const chunk of stream) {
      size += chunk.byteLength;
      if (size > limit) {
        stream.destroy();
        throw Error('Open VSX verification entry too large.');
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, size);
  } finally {
    zip.close();
  }
}

export async function verify(packagePath, signaturePath) {
  try {
    const [packageInfo, signatureInfo] = await Promise.all([stat(packagePath), stat(signaturePath)]);
    if (packageInfo.size > 512 * 1024 ** 2 || signatureInfo.size > 1024 ** 2)
      throw Error('Open VSX verification input too large.');

    const [packageBytes, signatureBytes] = await Promise.all([readFile(packagePath), readFile(signaturePath)]);
    const [packageJson, xml, signature] = await Promise.all([
      readEntry(packageBytes, 'extension/package.json', 1024 ** 2),
      readEntry(packageBytes, 'extension.vsixmanifest', 128 * 1024),
      readEntry(signatureBytes, '.signature.sig', 64),
    ]);
    const { publisher, name, version } = JSON.parse(packageJson);
    if (![publisher, name].every((value) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/i.test(value)) ||
        typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:[-+][a-z0-9.+-]{1,80})?$/i.test(version) ||
        signature.length !== 64)
      return { code: 'SignatureIsInvalid', didExecute: false };

    const target = /<Identity\b[^>]*\bTargetPlatform="([a-z0-9-]{1,40})"/i.exec(xml.toString('utf8'))?.[1];
    // The pinned gallery downloader names its cache entry after the requested ExtensionKey.
    // The verification service passes paths only. Bind this entry to the signed package.
    if (basename(dirname(packagePath)).toLowerCase() === 'cachedextensionvsixs') {
      const id = (publisher + '.' + name + '-' + version).toLowerCase();
      const keys = target && target !== 'universal' ? [id + '-' + target] : [id, id + '-universal'];
      if (!keys.includes(basename(packagePath).toLowerCase())) {
        return { code: 'Untrusted', didExecute: false };
      }
    }
    const path = `/api/${publisher}/${name}/${target && target !== 'universal' ? target + '/' : ''}${encodeURIComponent(version)}`;
    const metadata = JSON.parse(await download(registry + path, 2 * 1024 ** 2));
    const keyUrl = new URL(metadata.files?.publicKey);
    if (keyUrl.origin !== registry || keyUrl.username || keyUrl.password || keyUrl.search || keyUrl.hash ||
        !/^\/api\/-\/public-key\/[a-f0-9-]{36}$/i.test(keyUrl.pathname))
      return { code: 'Untrusted', didExecute: false };

    const key = createPublicKey({ key: await download(keyUrl, 4096), format: 'pem' });
    if (key.asymmetricKeyType !== 'ed25519') return { code: 'Untrusted', didExecute: false };
    const valid = verifySignature(null, packageBytes, key, signature);
    return { code: valid ? 'Success' : 'SignatureIsInvalid', didExecute: true };
  } catch {
    return { code: 'UnknownError', didExecute: false };
  }
}
