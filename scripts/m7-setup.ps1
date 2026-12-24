param(
    [Parameter(Mandatory)][ValidateSet('install', 'remove')][string]$Stage
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
$lab = Get-Item -LiteralPath .crystal-local/m7
if ($lab.FullName -ne 'D:\Crystal\.crystal-local\m7' -or
    ($lab.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'Expected the dedicated M7 test directory.'
}
$target = Join-Path $lab.FullName installed
$snapshot = Join-Path $lab.FullName setup-isolation.json
$installerKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\{D4F788A1-1911-4881-BA2A-24F798B626B0}_is1'
$appPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\crystal-alpha02.exe'
$classes = 'HKCU:\Software\Classes\Applications\CrystalAlpha02.exe'
$shortcut = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Crystal 0.2 Alpha Audit\Crystal 0.2 Alpha.lnk'
$manifest = Get-Content -LiteralPath release/m7.json -Raw | ConvertFrom-Json

function Get-ProtectedState {
    $files = @(
        "$env:APPDATA\Code\User\settings.json",
        "$env:APPDATA\Crystal\User\settings.json",
        "$env:APPDATA\Crystal 0.2 Alpha\User\settings.json",
        "$env:USERPROFILE\.vscode\extensions\extensions.json",
        "$env:USERPROFILE\.crystal\extensions\extensions.json",
        "$env:USERPROFILE\.gitconfig",
        "$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe",
        'dist/rc1/Crystal-0.1-Alpha-RC1-win32-x64-user-UNSIGNED.exe'
    )
    $keys = @(
        'HKCU:\Software\Classes\vscode',
        'HKCU:\Software\Classes\crystal',
        'HKCU:\Software\Classes\Applications\Crystal.exe',
        'HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\crystal.exe',
        'HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\Code.exe'
    )
    $state = [ordered]@{
        files = @(foreach ($file in $files) {
            if (Test-Path -LiteralPath $file -PathType Leaf) { (Get-FileHash -LiteralPath $file).Hash } else { 'absent' }
        })
        registry = @(foreach ($key in $keys) {
            if (Test-Path -LiteralPath $key) { (Get-Item -LiteralPath $key).GetValue('') } else { 'absent' }
        })
        path = (Get-Item -LiteralPath 'HKCU:\Environment').GetValue('Path', $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
    }
    $bytes = [Text.Encoding]::UTF8.GetBytes(($state | ConvertTo-Json -Depth 3 -Compress))
    [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes))
}

$before = Get-ProtectedState
$argsList = @('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', "/LOG=$($lab.FullName)\m7-$Stage.log")
if ($Stage -eq 'install') {
    foreach ($item in @($target, $installerKey, $appPath, $classes, (Split-Path $shortcut))) {
        if (Test-Path -LiteralPath $item) { throw 'An M7 installation or integration already exists.' }
    }
    if (Test-Path -LiteralPath $snapshot) { throw 'Preserve the original setup snapshot.' }
    $exe = Join-Path (Resolve-Path -LiteralPath dist/m7).Path $manifest.installer.file
    if ((Get-FileHash -LiteralPath $exe).Hash -ne $manifest.installer.sha256) { throw 'Installer differs from manifest.' }
    $signature = (Get-AuthenticodeSignature -LiteralPath $exe).Status.ToString()
    if ($signature -ne 'NotSigned') { throw 'Expected the unsigned candidate.' }
    @{ digest = $before } | ConvertTo-Json | Set-Content -LiteralPath $snapshot
    $argsList += @("/DIR=$target", '/GROUP="Crystal 0.2 Alpha Audit"',
        '/MERGETASKS="!runcode,!addtopath,!associatewithfiles,!desktopicon,!quicklaunchicon,!addcontextmenufiles,!addcontextmenufolders"',
        '/NOCLOSEAPPLICATIONS', '/NORESTARTAPPLICATIONS', '/SP-')
} else {
    $expected = (Get-Content -LiteralPath $snapshot -Raw | ConvertFrom-Json).digest
    if ($before -ne $expected) { throw 'Protected state differs from the original snapshot.' }
    $info = Get-ItemProperty -LiteralPath $installerKey
    if ($info.InstallLocation.TrimEnd('\') -ne $target -or
        ((Get-Item -LiteralPath $target).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unexpected install location.' }
    $exe = Join-Path $target unins000.exe
    if ($info.UninstallString.Trim('"') -ne $exe) { throw 'Unexpected uninstaller.' }
    if (Get-Process Crystal -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq (Join-Path $target Crystal.exe) }) {
        throw 'Close the isolated installed copy before removal.'
    }
}

$clock = [Diagnostics.Stopwatch]::StartNew()
$operation = Start-Process -FilePath $exe -ArgumentList $argsList -PassThru -Wait -WindowStyle Hidden
$after = Get-ProtectedState
$receipt = [ordered]@{
    stage = $Stage
    exit = $operation.ExitCode
    seconds = [math]::Round($clock.Elapsed.TotalSeconds, 2)
    protectedStateMatched = ($after -eq $before)
    targetExists = Test-Path -LiteralPath $target
    shortcutExists = Test-Path -LiteralPath $shortcut
    registryExists = Test-Path -LiteralPath $installerKey
    appPathExists = Test-Path -LiteralPath $appPath
    appClassExists = Test-Path -LiteralPath $classes
    installerSha256 = $manifest.installer.sha256
}
if ($Stage -eq 'install' -and !$receipt.exit -and $receipt.targetExists) {
    $receipt.authenticode = $signature
    $receipt.version = (Get-ItemProperty -LiteralPath $installerKey).DisplayVersion
    $receipt.shortcutTargetMatched = ((New-Object -ComObject WScript.Shell).CreateShortcut($shortcut).TargetPath -eq (Join-Path $target Crystal.exe))
    $receipt.appPathTargetMatched = ((Get-Item -LiteralPath $appPath).GetValue('').Trim('"') -eq (Join-Path $target Crystal.exe))
    try {
        node scripts/m7-release.mjs installed $manifest.stage
        $receipt.payloadVerified = $true
    } catch { $receipt.payloadVerified = $false }
}
$receipt | ConvertTo-Json | Tee-Object -FilePath "evidence/m7/setup-$Stage.json"
$installed = $Stage -eq 'install'
if ($receipt.exit -or !$receipt.protectedStateMatched -or
    ($receipt.targetExists -ne $installed) -or ($receipt.shortcutExists -ne $installed) -or
    ($receipt.registryExists -ne $installed) -or ($receipt.appPathExists -ne $installed) -or
    ($receipt.appClassExists -ne $installed) -or
    ($installed -and (!$receipt.payloadVerified -or !$receipt.shortcutTargetMatched -or !$receipt.appPathTargetMatched))) {
    throw 'M7 setup acceptance failed.'
}
