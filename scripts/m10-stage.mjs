import job from '../extensions/crystal-foundation/jcode/job.cjs';
import runtime from './jcode-runtime.cjs';
import {
  patchWorkbenchBundle,
  patchSessionsBundle,
  patchProgressStylesheet,
  patchAgentHostMain,
} from './workbench-overlay.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, linkSync, readFileSync, writeFileSync, mkdirSync, readdirSync, lstatSync, renameSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const hash = (file, encoding = 'hex') => createHash('sha256').update(readFileSync(file)).digest(encoding).replace(/=+$/, '');
const identity = json('release/identity.json');
assert.equal(identity.releaseName, 'Crystal 0.3 Alpha');
const stage = process.argv[2];
assert.match(stage, /^c-\d+$/);
assert.ok(Number(stage.slice(2)) >= 14);
const lab = resolve('.crystal-local/m7');
const destination = join(lab, 'package-' + stage);
const inventory = join(lab, 'payload-' + stage + '.json');
const temp = destination + '.staging';
assert.ok(!existsSync(destination) && !existsSync(inventory));
const baseline = join(lab, 'payload-c-13.json');
assert.equal(hash(baseline), 'fae5bd1176877116a9edb6bdbe1b6e6ebda257502ddf17f082b4d87cee9e8573');
const approved = json(baseline);
const productFile = 'resources/app/product.json';
const savedProduct = join(lab, 'product-c-13.json');
if (!existsSync(savedProduct) && existsSync(join(lab, 'package-c-13', productFile))) {
  cpSync(join(lab, 'package-c-13', productFile), savedProduct);
}
const existingStages = readdirSync(lab, { withFileTypes: true })
  .filter(d => d.isDirectory() && /^package-c-\d+$/.test(d.name))
  .map(d => d.name)
  .sort((a, b) => Number(b.slice(10)) - Number(a.slice(10)));
const ext = 'resources/app/extensions/crystal-foundation/';
const vscePrefix = 'resources/app/node_modules/@vscode/vsce-sign/';
const bundle = 'vs/workbench/workbench.desktop.main.js';
const relative = 'resources/app/out/' + bundle;
const sessionsBundle = 'vs/sessions/sessions.desktop.main.js';
const sessionsFile = 'resources/app/out/' + sessionsBundle;
const progressStyles = ['vs/workbench/workbench.desktop.main.css', 'vs/sessions/sessions.desktop.main.css'];
const host = 'resources/app/out/vs/platform/agentHost/node/agentHostMain.js';
const mutated = new Set([productFile, relative, host, sessionsFile, ...progressStyles.map(s => 'resources/app/out/' + s)]);
mkdirSync(temp);
for (const [file, digest] of Object.entries(approved)) {
  if (file.startsWith(ext) && !file.startsWith(ext + 'node_modules/')) continue;
  if (file.startsWith(vscePrefix)) continue;
  const candidates = [
    file === productFile ? savedProduct : null,
    join(lab, 'package-c-13', file),
    resolve('.crystal-local/VSCode-win32-x64', file),
    ...existingStages.map(d => join(lab, d, file)),
  ].filter(Boolean);
  const source = candidates.find(c => existsSync(c) && hash(c) === digest);
  assert.ok(source, 'Missing baseline source for ' + file);
  const dest = join(temp, file);
  mkdirSync(dirname(dest), { recursive: true });
  if (mutated.has(file)) {
    cpSync(source, dest);
  } else {
    try {
      linkSync(source, dest);
    } catch {
      cpSync(source, dest);
    }
  }
}
cpSync('extensions/crystal-foundation', join(temp, ext), { recursive: true });
cpSync('registry/open-vsx-sign', join(temp, vscePrefix), { recursive: true });
cpSync(job.launcher(), join(temp, ext, 'jcode/job.exe'));
runtime.prepare(join(temp,ext,'jcode/runtime'));
cpSync('branding/crystal-symbol.svg', join(temp, ext, 'sidebar/symbol.svg'));
cpSync('scripts/m8-setup.ps1', join(temp, ext, 'm8-setup.ps1'));
const product = json(join(temp, productFile));
for (const [key, value] of Object.entries(product)) {
  if (typeof value === 'string' && /^(nameShort|nameLong|win32.*|dataFolderName|tunnelApplicationName|urlProtocol)$/.test(key))
    product[key] = value.replaceAll('Crystal 0.2 Alpha', identity.releaseName).replace('crystal-0.2-alpha','crystal-0.3-alpha').replace(/alpha02/i, v => v.slice(0,-1)+'3');
}
product.win32x64UserAppId = '{{B9378C55-94D8-44E2-AC29-8CCE654DA730}';
product.win32x64AppId = '{{51076573-D31B-4422-B215-6DF88F91249D}';
const target = join(temp, relative);
assert.equal(hash(target,'base64'), product.checksums[bundle]);
writeFileSync(target, patchWorkbenchBundle(read(target), read('scripts/m10-layout.js'), read('scripts/m10-trust.js')));
product.checksums[bundle] = hash(target, 'base64');
// Respect explicit picker choices. Prefer local Jcode only in the native fallback.
const sessionsPath = join(temp, sessionsFile);
assert.equal(hash(sessionsPath,'base64'), product.checksums[sessionsBundle]);
writeFileSync(sessionsPath, patchSessionsBundle(read(sessionsPath)));
product.checksums[sessionsBundle] = hash(sessionsPath, 'base64');
// Keep the native status label, spacing and hidden-icon preference. Replace
// all artwork layers (static, drawing and atlas) only inside chat progress.
const mark = readFileSync('branding/crystal-symbol.svg').toString('base64');
for (const sheet of progressStyles) {
  const cssPath = join(temp, 'resources/app/out', sheet);
  assert.equal(hash(cssPath, 'base64'), product.checksums[sheet]);
  writeFileSync(cssPath, patchProgressStylesheet(read(cssPath), mark));
  product.checksums[sheet] = hash(cssPath, 'base64');
}
const hostPath = join(temp, host);
assert.equal(hash(hostPath), approved[host]);
writeFileSync(hostPath, patchAgentHostMain(read(hostPath)));
writeFileSync(join(temp,productFile), JSON.stringify(product,null,'\t')+'\n');
const files = {};
for (const name of readdirSync(temp, { recursive: true }).sort()) {
  const path = join(temp,name);
  const stat = lstatSync(path);
  assert.ok(!stat.isSymbolicLink());
  if (!stat.isFile()) continue;
  const file = name.replaceAll('\\','/');
  files[file] = hash(path);
  if (!mutated.has(file) && !file.startsWith(vscePrefix) && (!file.startsWith(ext) || file.startsWith(ext+'node_modules/')))
    assert.equal(files[file], approved[file], file);
}
renameSync(temp,destination);
writeFileSync(inventory, JSON.stringify(files,null,2)+'\n', {flag:'wx'});
console.log(stage, Object.keys(files).length, hash(inventory));
