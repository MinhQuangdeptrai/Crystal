import { strict as assert } from 'node:assert';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rmdir, unlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';

const [appPath, vsix, signature] = process.argv.slice(2);
if (!appPath || !vsix || !signature) throw Error('Pass the packaged app directory, a signed VSIX and its signature archive.');
const app = resolve(appPath);
const require = createRequire(import.meta.url);
const { ZipFile } = require(join(app, 'node_modules.asar', 'yazl'));
const { verify } = await import(pathToFileURL(join(app, 'node_modules/@vscode/vsce-sign/verify.mjs')).href);

assert.deepEqual(await verify(vsix, signature), { code: 'Success', didExecute: true });

const directory = await mkdtemp(join(tmpdir(), 'crystal-signature-check-'));
const incorrect = join(directory, 'incorrect.sigzip');
try {
  const zip = new ZipFile();
  zip.addBuffer(Buffer.alloc(64), '.signature.sig');
  zip.end();
  await pipeline(zip.outputStream, createWriteStream(incorrect, { flags: 'wx' }));
  assert.deepEqual(await verify(vsix, incorrect), { code: 'SignatureIsInvalid', didExecute: true });
  console.log('Open VSX verifier accepted the original package signature and rejected a wrong signature.');
} finally {
  await unlink(incorrect).catch((error) => { if (error.code !== 'ENOENT') throw error; });
  await rmdir(directory);
}
