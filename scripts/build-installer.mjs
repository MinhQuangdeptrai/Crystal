import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const stage = process.argv[2] || 'c-46';
assert.match(stage, /^c-\d+$/);

const root = resolve('.');
const sourceDir = resolve('.crystal-local/m7/package-' + stage);
assert.ok(existsSync(join(sourceDir, 'Crystal.exe')), 'Missing staged package: ' + sourceDir);

const isccCandidates = [
  resolve('upstream/code-oss/node_modules/.pnpm/innosetup@6.4.1/node_modules/innosetup/bin/ISCC.exe'),
  resolve('.crystal-local/m1-code-oss/node_modules/.pnpm/innosetup@6.4.1/node_modules/innosetup/bin/ISCC.exe'),
  resolve('.crystal-local/m1-code-oss/node_modules/innosetup/bin/ISCC.exe'),
];
const iscc = isccCandidates.find((p) => existsSync(p));
assert.ok(iscc, 'Inno Setup compiler (ISCC.exe) not found');

const product = JSON.parse(readFileSync(join(sourceDir, 'resources/app/product.json'), 'utf8'));
const iconFile = resolve('branding/crystal.ico');
assert.ok(existsSync(iconFile), 'Missing branding/crystal.ico');

const outDir = resolve('dist');
mkdirSync(outDir, { recursive: true });
const outBase = `Crystal-0.3-Alpha-${stage}-Setup-win32-x64`;
const outExe = join(outDir, outBase + '.exe');
const issFile = resolve(`.crystal-local/m7/installer-${stage}.iss`);
const appId = String(product.win32x64UserAppId || '{{B9378C55-94D8-44E2-AC29-8CCE654DA730}');
const version = '0.3.0.' + stage.slice(2);

const iss = `; Crystal ${stage} User-Level Windows x64 Installer
[Setup]
AppId=${appId}
AppName=Crystal 0.3 Alpha
AppVersion=0.3.0-alpha.${stage}
AppVerName=Crystal 0.3 Alpha (${stage})
AppPublisher=Crystal IDE
AppPublisherURL=https://github.com/MinhQuangdeptrai/Crystal
AppSupportURL=https://github.com/MinhQuangdeptrai/Crystal/issues
DefaultDirName={autopf}\\Crystal 0.3 Alpha
DefaultGroupName=Crystal 0.3 Alpha
AllowNoIcons=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableProgramGroupPage=yes
OutputDir=${outDir}
OutputBaseFilename=${outBase}
SetupIconFile=${iconFile}
UninstallDisplayIcon={app}\\Crystal.exe
UninstallDisplayName=Crystal 0.3 Alpha (${stage})
Compression=lzma2/fast
SolidCompression=no
WizardStyle=modern
CloseApplications=yes
RestartApplications=no
VersionInfoVersion=${version}
VersionInfoDescription=Crystal 0.3 Alpha Setup (${stage})

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; GroupDescription: "Additional shortcuts:"

[Files]
Source: "${sourceDir}\\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\\Crystal 0.3 Alpha"; Filename: "{app}\\Crystal.exe"; WorkingDir: "{app}"; IconFilename: "{app}\\Crystal.exe"; AppUserModelID: "${product.win32AppUserModelId || 'CrystalIDE.Crystal.Alpha03'}"
Name: "{autodesktop}\\Crystal 0.3 Alpha"; Filename: "{app}\\Crystal.exe"; WorkingDir: "{app}"; IconFilename: "{app}\\Crystal.exe"; AppUserModelID: "${product.win32AppUserModelId || 'CrystalIDE.Crystal.Alpha03'}"; Tasks: desktopicon

[Run]
Filename: "{app}\\Crystal.exe"; Description: "Launch Crystal 0.3 Alpha"; Flags: nowait postinstall skipifsilent
`;

writeFileSync(issFile, iss, 'utf8');
const started = Date.now();
try {
  execFileSync(iscc, ['/Qp', issFile], { windowsHide: true, stdio: 'inherit' });
} finally {
  if (existsSync(issFile)) unlinkSync(issFile);
}

assert.ok(existsSync(outExe), 'Installer not produced: ' + outExe);
const sha256 = createHash('sha256').update(readFileSync(outExe)).digest('hex');
const bytes = statSync(outExe).size;
console.log(
  JSON.stringify(
    {
      stage,
      installer: outExe,
      bytes,
      MiB: Math.round((bytes / 1048576) * 10) / 10,
      sha256,
      seconds: Math.round(((Date.now() - started) / 1000) * 10) / 10,
    },
    null,
    2,
  ),
);
