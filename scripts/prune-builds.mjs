import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const stage = process.argv[2];
assert.match(stage || '', /^c-\d+$/, 'Usage: node scripts/prune-builds.mjs c-<N>');

const lab = resolve('.crystal-local/m7');
const dist = resolve('dist');
const keepPkg = 'package-' + stage;
const keepPayload = 'payload-' + stage + '.json';
const keepZip = `Crystal-0.3-Alpha-${stage}-win32-x64-private.zip`;

for (const required of [
  join(lab, keepPkg, 'Crystal.exe'),
  join(lab, keepPayload),
  join(lab, 'payload-c-13.json'),
  join(lab, 'product-c-13.json'),
  join(dist, keepZip),
]) {
  assert.ok(existsSync(required), 'Refusing to prune; missing required artifact: ' + required);
}

const running = execFileSync(
  'powershell.exe',
  ['-NoProfile', '-NonInteractive', '-Command', "Get-Process | Where-Object { $_.Name -match '^(Crystal|jcode|bridge|arduino-cli)' } | Select-Object -ExpandProperty Id"],
  { encoding: 'utf8', windowsHide: true },
).trim();
assert.equal(running, '', 'Refusing to prune while Crystal processes are running: ' + running);

const skippedLocked = [];
function removePath(target, isDir, allowLockedSkip = false) {
  try {
    rmSync(target, { recursive: isDir, force: true, maxRetries: 3, retryDelay: 150 });
  } catch (err) {
    if (!['EPERM', 'EBUSY'].includes(err.code) || process.platform !== 'win32') throw err;
    if (!allowLockedSkip) {
      execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', 'Remove-Item -LiteralPath $env:CRYSTAL_PRUNE_TARGET -Recurse -Force'],
        { windowsHide: true, env: { ...process.env, CRYSTAL_PRUNE_TARGET: target } },
      );
      return;
    }
    try {
      execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', 'Remove-Item -LiteralPath $env:CRYSTAL_PRUNE_TARGET -Recurse -Force -ErrorAction SilentlyContinue'],
        { windowsHide: true, env: { ...process.env, CRYSTAL_PRUNE_TARGET: target } },
      );
    } catch {}
    if (existsSync(target)) skippedLocked.push(basename(target));
  }
}

const removedLab = [];
for (const entry of readdirSync(lab, { withFileTypes: true })) {
  const name = entry.name;
  if (entry.isDirectory() && /^package-/.test(name) && name !== keepPkg) {
    removePath(join(lab, name), true, false);
    removedLab.push(name);
  } else if (entry.isDirectory() && /^(?:profile-|screens-|setup-|ui-check$)/.test(name)) {
    removePath(join(lab, name), true, true);
    if (!existsSync(join(lab, name))) removedLab.push(name);
  } else if (entry.isFile() && /^payload-.*\.json$/.test(name) && name !== keepPayload && name !== 'payload-c-13.json') {
    removePath(join(lab, name), false, false);
    removedLab.push(name);
  }
}

const removedDist = [];
for (const entry of readdirSync(dist, { withFileTypes: true })) {
  if (entry.name === keepZip) continue;
  removePath(join(dist, entry.name), entry.isDirectory(), false);
  removedDist.push(entry.name);
}

console.log(JSON.stringify({
  kept: { lab: [keepPkg, keepPayload, 'payload-c-13.json', 'product-c-13.json'], dist: [keepZip] },
  removedLabCount: removedLab.length,
  removedDistCount: removedDist.length,
  skippedLocked,
  remainingLabDirs: readdirSync(lab, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name),
  remainingPayloads: readdirSync(lab).filter(f => /^payload-.*\.json$/.test(f)),
  remainingDist: readdirSync(dist),
}, null, 2));
