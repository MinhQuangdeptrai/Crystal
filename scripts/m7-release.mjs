import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, constants, existsSync, mkdirSync, readFileSync, readdirSync, lstatSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const lab = resolve('.crystal-local/m7');
const identity = JSON.parse(readFileSync('release/identity.json', 'utf8'));
const exeName = 'Crystal-0.2-Alpha-Windows-x64-User-UNSIGNED.exe';
const out = resolve('dist/m7');
const stage = process.argv[3] || 'c';
assert.match(stage, /^c(?:-[1-9]\d*)?$/);
const source = join(lab, 'package-' + stage);
const sourceManifest = join(lab, 'payload-' + stage + '.json');
const staged = JSON.parse(readFileSync(sourceManifest, 'utf8'));
const setupOut = join(lab, 'setup-' + stage);
const productRelative = 'resources/app/product.json';
const hash = (data) => createHash('sha256').update(data).digest('hex');
const fileHash = (file) => hash(readFileSync(file));

function verify(target, installed = false) {
  assert.equal(realpathSync(target).toLowerCase(), target.toLowerCase());
  const files = [];
  for (const relative of readdirSync(target, { recursive: true })) {
    const abs = join(target, relative);
    const stat = lstatSync(abs);
    assert.ok(!stat.isSymbolicLink(), relative);
    if (!stat.isFile()) continue;
    const file = relative.replaceAll('\\', '/');
    if (installed && /^unins000\.(exe|dat|msg)$/i.test(file)) continue;
    assert.equal(fileHash(abs), staged[file], file);
    assert.ok(!/\.vsix$|\/extensions\/(?:anthropic\.|google\.|copilot\/)/i.test(file), file);
    files.push(file);
  }
  assert.equal(files.length, Object.keys(staged).length);
  return files.length;
}

function compile() {
  verify(source);
  mkdirSync(out, { recursive: true });
  const destination = join(out, exeName);
  assert.ok(!existsSync(destination), 'Archive the previous unsigned setup separately');
  mkdirSync(setupOut);
  const activeProduct = JSON.parse(readFileSync(join(source, productRelative), 'utf8'));
  assert.equal(activeProduct.nameShort, identity.releaseName);
  assert.equal(activeProduct.win32RegValueName, 'CrystalAlpha02');
  const repo = resolve('.crystal-local/m1-code-oss');
  const script = join(repo, 'build/win32/code.iss');
  const compiler = join(repo, 'node_modules/innosetup/bin/ISCC.exe');
  const approvedCompiler = JSON.parse(readFileSync('evidence/rc1/build.json', 'utf8')).compilerSHA256;
  assert.equal(fileHash(compiler), approvedCompiler);
  const raw = readFileSync(script, 'utf8');
  const split = "  Explode(Parts, Path, ';');";
  assert.equal(raw.split(split).length, 2);
  const guarded = raw.replace(split, [
    "  if Pos(';' + Lowercase(VSCodePath) + ';', ';' + Lowercase(Path) + ';') = 0 then begin",
    '    exit;',
    '  end;',
    split,
  ].join(raw.includes('\r\n') ? '\r\n' : '\n'))
    .replaceAll('App Paths\\{#ApplicationName}.exe', 'App Paths\\crystal-alpha02.exe')
    .replaceAll('Software\\Classes\\Applications\\{#ExeBasename}.exe', 'Software\\Classes\\Applications\\CrystalAlpha02.exe');
  assert.ok(guarded.includes('App Paths\\crystal-alpha02.exe') && guarded.includes('Applications\\CrystalAlpha02.exe'));
  const tempScript = join(dirname(script), 'crystal-m7.iss');
  writeFileSync(tempScript, guarded, { flag: 'wx' });
  const def = {
    NameLong: identity.releaseName, NameShort: identity.productName, DirName: activeProduct.win32DirName,
    Version: '0.2.0-alpha', RawVersion: '0.2.0.0', Commit: activeProduct.commit,
    NameVersion: identity.releaseName + ' (User, unsigned development build)',
    ExeBasename: 'Crystal', RegValueName: activeProduct.win32RegValueName, ShellNameShort: activeProduct.win32ShellNameShort,
    AppMutex: activeProduct.win32MutexName, TunnelMutex: activeProduct.win32TunnelMutex,
    TunnelServiceMutex: activeProduct.win32TunnelServiceMutex, TunnelApplicationName: activeProduct.tunnelApplicationName,
    ApplicationName: 'crystal', Arch: 'x64', AppId: activeProduct.win32x64UserAppId,
    IncompatibleTargetAppId: activeProduct.win32x64AppId, AppUserId: activeProduct.win32AppUserModelId,
    ArchitecturesAllowed: 'x64', ArchitecturesInstallIn64BitMode: 'x64',
    SourceDir: source, RepoDir: repo, OutputDir: setupOut, InstallTarget: 'user',
    ProductJsonRelativePath: productRelative.replaceAll('/', '\\'), ProductJsonPath: join(source, productRelative),
    VersionedResourcesFolder: '', Quality: 'dev',
  };
  const start = Date.now();
  try {
    const compilerOutput = execFileSync(compiler, ['/Q', ...Object.entries(def).map(([k, v]) => '/D' + k + '=' + v), tempScript], {
      windowsHide: true,
      encoding: 'utf8',
      maxBuffer: 2 * 1024 * 1024,
    });
    writeFileSync(join(setupOut, 'compiler.log'), compilerOutput, 'utf8');
  } finally {
    if (readFileSync(tempScript, 'utf8') === guarded) rmSync(tempScript);
  }
  verify(source);
  copyFileSync(join(setupOut, 'CrystalSetup.exe'), destination, constants.COPYFILE_EXCL);
  const manifest = {
    release: identity.releaseName, stage, platform: 'win32-x64', unsigned: true,
    installer: { file: exeName, bytes: lstatSync(destination).size, sha256: fileHash(destination) },
    payload: { file: 'm7-payload.json', files: Object.keys(staged).length, sha256: fileHash(sourceManifest), executable: staged['Crystal.exe'] },
    upstream: activeProduct.commit, compiler: approvedCompiler, innoScript: hash(guarded), buildSeconds: (Date.now() - start) / 1000,
  };
  const receipt = 'release/m7.json';
  writeFileSync(receipt, JSON.stringify(manifest, null, 2) + '\n');
  copyFileSync(sourceManifest, 'release/m7-payload.json');
  const names = ['m7.json', 'm7-payload.json'];
  for (const name of names) copyFileSync(join('release', name), join(out, name));
  const checksums = [exeName, ...names].map((name) => fileHash(join(out, name)) + '  ' + name).join('\n') + '\n';
  writeFileSync('release/m7.sha256', checksums);
  copyFileSync('release/m7.sha256', join(out, 'm7.sha256'));
  console.log(JSON.stringify(manifest, null, 2));
}

if (process.argv[2] === 'build') compile();
else if (process.argv[2] === 'installed') console.log('Verified installed payload files', verify(join(lab, 'installed'), true));
else if (process.argv[2] === 'verify') console.log('Verified candidate payload files', verify(source));
else throw Error('build | installed | verify');
