import { createHash } from 'node:crypto';
import { cpSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { applyFoundation } from './foundation-overlay.mjs';

const rc = resolve('.crystal-local/rc1/candidate');
const lab = resolve('.crystal-local/m7');
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const digestFile = 'release/rc1-payload.json';
const release = JSON.parse(readFileSync('release/rc1.json', 'utf8'));
const identity = JSON.parse(readFileSync('release/identity.json', 'utf8'));
assert.equal(sha(digestFile), release.payload.sha256);
const approved = JSON.parse(readFileSync(digestFile, 'utf8'));
for (const directory of [resolve('.crystal-local'), rc]) {
  assert.equal(realpathSync(directory).toLowerCase(), directory.toLowerCase());
}
for (const [file, digest] of Object.entries(approved)) {
  const source = join(rc, file);
  assert.equal(realpathSync(source).toLowerCase(), source.toLowerCase(), file);
  assert.equal(sha(source), digest, file);
}
const stage = process.argv[2];
assert.match(stage, /^[abc](?:-[1-9]\d*)?$/);
mkdirSync(lab, { recursive: true });
assert.equal(realpathSync(lab).toLowerCase(), lab.toLowerCase());
const packagePath = join(lab, 'package-' + stage);
const temp = packagePath + '.staging';
mkdirSync(temp);
for (const file of Object.keys(approved)) {
  if (file.startsWith('resources/app/extensions/crystal-foundation/') ||
      file.startsWith('resources/app/node_modules/@vscode/vsce-sign/')) continue;
  cpSync(join(rc, file), join(temp, file), { errorOnExist: true, force: false });
}
await applyFoundation(temp);
if (process.argv.includes('--private-sidebar')) {
  const sdk = 'node_modules/@anthropic-ai/claude-agent-sdk';
  const source = join(lab, 'sidebar-sdk', sdk);
  const pin = JSON.parse(readFileSync('scripts/sidebar-sdk/package.json','utf8')).dependencies['@anthropic-ai/claude-agent-sdk'];
  assert.equal(JSON.parse(readFileSync(join(source,'package.json'),'utf8')).version,pin);
  cpSync(source,join(temp,'resources/app/extensions/crystal-foundation',sdk),{recursive:true});
}
const productFile = 'resources/app/product.json';
const productPath = join(temp, productFile);
const product = JSON.parse(readFileSync(productPath, 'utf8'));
product.extensionEnabledApiProposals ??= {};
product.extensionEnabledApiProposals['crystal.crystal-foundation'] = ['browser'];
product.nameShort = identity.releaseName;
product.nameLong = identity.releaseName;
product.win32NameVersion = identity.releaseName;
product.win32DirName = identity.releaseName;
product.dataFolderName = '.crystal-0.2-alpha';
product.win32AppUserModelId = 'CrystalIDE.Crystal.Alpha02';
product.win32RegValueName = 'CrystalAlpha02';
product.win32ShellNameShort = 'Crystal 0.2 Alpha';
product.win32MutexName = 'crystal-alpha02';
product.win32TunnelMutex = 'crystal-alpha02-tunnel';
product.win32TunnelServiceMutex = 'crystal-alpha02-tunnelservice';
product.tunnelApplicationName = 'crystal-alpha02-tunnel';
product.urlProtocol = 'crystal-alpha02';
product.win32x64UserAppId = '{{D4F788A1-1911-4881-BA2A-24F798B626B0}';
product.win32x64AppId = '{{5142E795-B846-45C3-BC3E-39BD08CFC797}';
writeFileSync(productPath, JSON.stringify(product, null, '\t') + '\n');
const inventory = {};
for (const relative of readdirSync(temp, { recursive: true }).sort()) {
  const file = relative.replaceAll('\\', '/');
  const full = join(temp, file);
  const stat = lstatSync(full);
  assert.ok(!stat.isSymbolicLink(), file);
  if (!stat.isFile()) continue;
  inventory[file] = sha(full);
  if (file !== productFile && !file.startsWith('resources/app/extensions/crystal-foundation/')) {
    assert.equal(inventory[file], approved[file], file);
  }
}
assert.equal(inventory['Crystal.exe'], release.payload.exeSha256);
renameSync(temp, packagePath);
const inventoryFile = join(lab, 'payload-' + stage + '.json');
writeFileSync(inventoryFile, JSON.stringify(inventory, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ stage, files: Object.keys(inventory).length, packagePath, payloadSha256: sha(inventoryFile) }));
