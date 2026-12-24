'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const identity = require('../release/identity.json');
const freeze = require('../evidence/m5/freeze.json');
const base = path.resolve('.crystal-local/rc1'),
  staging = path.resolve('.crystal-local/m1-code-oss');
const source = path.resolve('.crystal-local/VSCode-win32-x64'),
  candidate = path.join(base, 'candidate');
const out = path.resolve('dist/rc1'),
  product = 'resources/app/product.json';
const installer = 'Crystal-0.1-Alpha-RC1-win32-x64-user-UNSIGNED.exe';
const manifest = path.resolve('release/rc1-payload.json');
const hash = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex');
function inventory(root, installed = false) {
  const list = {};
  for (const p of fs.readdirSync(root, { recursive: true }).sort()) {
    const real = path.join(root, p),
      stat = fs.lstatSync(real);
    assert.ok(!stat.isSymbolicLink(), p);
    if (!stat.isFile()) continue;
    const key = p.replaceAll('\\', '/');
    if (installed && /^unins000\.(exe|dat|msg)$/i.test(key)) continue;
    assert.ok(
      !/\.vsix$|\/extensions\/(?:anthropic\.|google\.|copilot\/)|(?:^|\/)(?:user-data|\.env|\.git|\.claude|\.agents)(?:\/|$)/i.test(
        key,
      ),
      key,
    );
    list[key] = hash(real);
  }
  return list;
}
function verify(dir, installed) {
  const actual = inventory(dir, installed),
    expected = JSON.parse(fs.readFileSync(manifest));
  const delta = [...new Set([...Object.keys(actual), ...Object.keys(expected)])].filter(
    (k) => actual[k] !== expected[k],
  );
  if (delta.length) throw Error('Payload mismatch ' + delta.length + ' ' + delta.slice(0, 8));
  if (installed) assert.ok(fs.existsSync(path.join(dir, 'unins000.exe')));
  console.log('SHA256 match', Object.keys(actual).length, hash(manifest));
}
async function stage() {
  assert.equal(
    execFileSync('git', ['-C', staging, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    freeze.upstream,
  );
  assert.equal(hash(path.join(source, 'Crystal.exe')), freeze.exe.toLowerCase());
  fs.mkdirSync(base, { recursive: true });
  fs.mkdirSync(out, { recursive: true });
  assert.ok(!fs.existsSync(candidate), 'Use a fresh staging directory');
  fs.cpSync(source, candidate, {
    recursive: true,
    filter: (p) =>
      ![
        'resources/app/extensions/copilot',
        'bin/copilot-shim',
        'resources/app/extensions/crystal-foundation',
        'resources/app/node_modules/@vscode/vsce-sign',
      ].includes(path.relative(source, p).replaceAll('\\', '/')),
  });
  await (await import('./foundation-overlay.mjs')).applyFoundation(candidate);
  const file = path.join(candidate, product),
    p = JSON.parse(fs.readFileSync(file));
  assert.equal(p.commit, freeze.upstream);
  assert.equal(p.win32NameVersion, identity.releaseName);
  p.target = 'user';
  fs.writeFileSync(file, JSON.stringify(p, null, '\t'));
  const list = inventory(candidate);
  for (const [k, v] of Object.entries(list)) {
    if (k === product) continue;
    const local = k
      .replace(/^resources\/app\/extensions\/crystal-foundation\//, 'extensions/crystal-foundation/')
      .replace(/^resources\/app\/node_modules\/@vscode\/vsce-sign\//, 'registry/open-vsx-sign/');
    assert.equal(v, hash(local === k ? path.join(source, k) : local), k);
  }
  for (const name of ['LICENSE.txt', 'ThirdPartyNotices.txt'])
    assert.equal(list['resources/app/' + name], hash('upstream/code-oss/' + name));
  fs.writeFileSync(manifest, JSON.stringify(list, null, 2) + '\n');
  console.log('Staged', Object.keys(list).length, hash(manifest));
}
function build() {
  verify(candidate, false);
  const p = JSON.parse(fs.readFileSync(path.join(candidate, product)));
  const defs = {
    NameLong: p.nameLong,
    NameShort: p.nameShort,
    DirName: p.win32DirName,
    Version: '0.1.0-alpha-rc1',
    RawVersion: '0.1.0.1',
    Commit: p.commit,
    NameVersion: identity.releaseName + ' RC1 (User, unsigned development build)',
    ExeBasename: p.nameShort,
    RegValueName: p.win32RegValueName,
    ShellNameShort: p.win32ShellNameShort,
    AppMutex: p.win32MutexName,
    TunnelMutex: p.win32TunnelMutex,
    TunnelServiceMutex: p.win32TunnelServiceMutex,
    TunnelApplicationName: p.tunnelApplicationName,
    ApplicationName: p.applicationName,
    Arch: 'x64',
    AppId: p.win32x64UserAppId,
    IncompatibleTargetAppId: p.win32x64AppId,
    AppUserId: p.win32AppUserModelId,
    ArchitecturesAllowed: 'x64',
    ArchitecturesInstallIn64BitMode: 'x64',
    SourceDir: candidate,
    RepoDir: staging,
    OutputDir: base,
    InstallTarget: 'user',
    ProductJsonRelativePath: product.replaceAll('/', '\\'),
    ProductJsonPath: path.join(candidate, product),
    VersionedResourcesFolder: '',
    Quality: 'dev',
  };
  const script = path.join(staging, 'build/win32/code.iss'),
    iscc = path.join(staging, 'node_modules/innosetup/bin/ISCC.exe');
  const destination = path.join(out, installer);
  assert.ok(!fs.existsSync(destination));
  // Upstream always splits and rewrites PATH, even with PATH integration off.
  // Keep SourcePath next to the branded includes. Never edit the M1 script.
  const input = fs.readFileSync(script, 'utf8');
  const split = "  Explode(Parts, Path, ';');";
  assert.equal(input.split(split).length, 2);
  const guarded = input.replace(split, [
    "  if Pos(';' + Lowercase(VSCodePath) + ';', ';' + Lowercase(Path) + ';') = 0 then begin",
    '    exit;',
    '  end;',
    split,
  ].join(input.includes('\r\n') ? '\r\n' : '\n'));
  const setup = path.join(path.dirname(script), 'crystal-rc1.iss');
  fs.writeFileSync(setup, guarded, { flag: 'wx' });
  const start = Date.now(),
    log = fs.openSync(path.join(base, 'compiler.log'), 'w');
  try {
    execFileSync(iscc, ['/Qp', ...Object.entries(defs).map(([k, v]) => '/D' + k + '=' + v), setup], {
      windowsHide: true,
      stdio: ['ignore', log, log],
    });
  } finally {
    fs.closeSync(log);
    if (fs.readFileSync(setup, 'utf8') === guarded) fs.unlinkSync(setup);
  }
  verify(candidate, false);
  fs.copyFileSync(path.join(base, 'CrystalSetup.exe'), destination, fs.constants.COPYFILE_EXCL);
  const report = {
    installer,
    bytes: fs.statSync(destination).size,
    sha256: hash(destination),
    manifestSHA256: hash(manifest),
    compilerSHA256: hash(iscc),
    scriptSHA256: hash(script),
    compiledScriptSHA256: createHash('sha256').update(guarded).digest('hex'),
    start,
    seconds: (Date.now() - start) / 1000,
  };
  fs.writeFileSync('evidence/rc1/build.json', JSON.stringify(report, null, 2) + '\n');
  console.log(report);
}
module.exports = { verify, base, candidate, hash, installer, out };
if (require.main === module) {
  const task = process.argv[2];
  if (task === 'stage') stage();
  else if (task === 'build') build();
  else if (task === 'verify') verify(path.join(base, 'installed'), true);
  else throw Error('stage | build | verify');
}
