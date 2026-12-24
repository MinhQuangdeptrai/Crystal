param(
    [Parameter(Mandatory)]
    [ValidateSet('install', 'package', 'refresh', 'repackage', 'installer', 'extensions', 'launch')]
    [string]$Mode
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$audit = Join-Path $root '.crystal-local'
$stage = Join-Path $audit 'm1-code-oss'
$candidate = Join-Path $audit 'VSCode-win32-x64'
$pin = '5333c1dd678257d8b3d71cbd683e0923ad2d3d0d'
$artifacts = (New-Item -ItemType Directory -Force (Join-Path $audit 'm1-runtime')).FullName
$identity = Get-Content -Raw (Join-Path $root 'release/identity.json') | ConvertFrom-Json
$profileArgs = @('--user-data-dir', (Join-Path $artifacts 'user-data'),
    '--extensions-dir', (Join-Path $artifacts 'extensions'))

if ($Mode -eq 'extensions') {
    $cli = Join-Path $candidate 'bin/crystal.cmd'
    $log = Join-Path $artifacts 'extensions.log'
    $packages = @(
        'Anthropic.claude-code-2.1.358@win32-x64.vsix',
        'Google.google-antigravity-1.14.0.vsix',
        'EditorConfig.EditorConfig-0.18.2.vsix'
    )
    foreach ($package in $packages) {
        & $cli @profileArgs --install-extension (Join-Path $audit "vsix/$package") 2>&1 |
            Tee-Object -Append $log
        if ($LASTEXITCODE -ne 0) { throw "Crystal could not install $package." }
    }
    & $cli @profileArgs --list-extensions --show-versions | Tee-Object -Append $log
    if ($LASTEXITCODE -ne 0) { throw 'Crystal could not list installed extensions.' }
    return
}
if ($Mode -eq 'launch') {
    $exe = Join-Path $candidate $identity.executableName
    if (-not (Test-Path -LiteralPath $exe)) { throw 'Build the Windows candidate first.' }
    . (Join-Path $root 'scripts/desktop-environment.ps1')
    Preserve-GitConfigForDesktop
    Set-IsolatedClaudeSession (Join-Path $artifacts 'claude-config')
    $paths = $profileArgs
    $workspace = Join-Path $artifacts 'fixture'
    if (Test-Path -LiteralPath $workspace) { $paths += $workspace }
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $launch = @{
        FilePath = $exe
        WorkingDirectory = $candidate
        ArgumentList = $paths | ForEach-Object { '"' + $_ + '"' }
        RedirectStandardOutput = Join-Path $artifacts "launch-$stamp.stdout.log"
        RedirectStandardError = Join-Path $artifacts "launch-$stamp.stderr.log"
        PassThru = $true
    }
    $timer = [Diagnostics.Stopwatch]::StartNew()
    $process = Start-Process @launch
    do {
        Start-Sleep -Milliseconds 250
        $process.Refresh()
    } while (-not $process.HasExited -and $process.MainWindowHandle -eq 0 -and $timer.Elapsed.TotalSeconds -lt 90)
    $result = @{
        pid = $process.Id
        secondsUntilWindowObservation = [Math]::Round($timer.Elapsed.TotalSeconds, 2)
        windowFound = -not $process.HasExited -and $process.MainWindowHandle -ne 0
        title = $process.MainWindowTitle
    }
    $result | ConvertTo-Json -Compress | Tee-Object -Append (Join-Path $artifacts 'startup.jsonl')
    if (-not $result.windowFound) { throw 'No Crystal desktop window was observed.' }
    return
}

if (-not (Test-Path -LiteralPath $stage)) {
    & git -C (Join-Path $root 'upstream/code-oss') worktree add --detach $stage $pin
    if ($LASTEXITCODE -ne 0) { throw 'M1 worktree initialization failed.' }
}
if ((& git -C $stage rev-parse HEAD) -ne $pin) { throw 'Unexpected Code - OSS revision in the M1 staging worktree.' }
$env:BUILD_SOURCEVERSION = $pin

$node = Join-Path $audit 'toolchain/node-v24.22.3-win-x64'
$pnpm = Get-ChildItem (Join-Path $audit 'toolchain/pnpm/node_modules/@pnpm/exe.win32-x64') -Recurse -Filter pnpm.exe -File |
    Select-Object -First 1
if (-not $pnpm) { throw 'Pinned pnpm is missing. See the M0 environment evidence.' }
$env:Path = "$node;$($pnpm.DirectoryName);$node/node_modules/npm/bin/node-gyp-bin;$env:Path"
$env:npm_config_node_gyp = Join-Path $node 'node_modules/npm/node_modules/node-gyp/bin/node-gyp.js'
$env:NODE_GYP_FORCE_PYTHON = & uv python find 3.14 --no-project --no-python-downloads
if ($LASTEXITCODE -ne 0 -or -not $env:NODE_GYP_FORCE_PYTHON) { throw 'Pinned build Python was not found.' }
$env:PNPM_CONFIG_FROZEN_LOCKFILE = 'true'
$log = Join-Path $audit "m1-$Mode.log"
$timer = [Diagnostics.Stopwatch]::StartNew()
Push-Location -LiteralPath $stage
try {
    switch ($Mode) {
        'install' { & pnpm.exe install --frozen-lockfile --store-dir (Join-Path $audit 'pnpm-store') *> $log }
        'package' {
            & node (Join-Path $PSScriptRoot 'apply.mjs')
            if ($LASTEXITCODE -ne 0) { throw 'The branding overlay failed.' }
            & pnpm.exe run gulp vscode-win32-x64 *> $log
        }
        'refresh' {
            if (-not (Test-Path -LiteralPath (Join-Path $stage '.build/extensions'))) {
                throw 'Complete the full package step before refreshing the desktop bundle.'
            }
            & node (Join-Path $PSScriptRoot 'apply.mjs')
            if ($LASTEXITCODE -ne 0) { throw 'The branding overlay failed.' }
            & node build/next/index.ts bundle --out out-vscode --target desktop --nls *> $log
            if ($LASTEXITCODE -ne 0) { throw "The desktop bundle failed. See $log." }
            & pnpm.exe run gulp vscode-win32-x64-ci *>> $log
        }
        'repackage' {
            if (-not (Test-Path -LiteralPath (Join-Path $stage 'out-vscode/main.js'))) {
                throw 'Bundle the Crystal workbench before rerunning the package stage.'
            }
            & node (Join-Path $PSScriptRoot 'apply.mjs')
            if ($LASTEXITCODE -ne 0) { throw 'The branding overlay failed.' }
            & pnpm.exe run gulp vscode-win32-x64-ci *> $log
        }
        'installer' {
            if (-not (Test-Path -LiteralPath (Join-Path $candidate $identity.executableName))) {
                throw 'Package the Crystal candidate before building an installer.'
            }
            & node (Join-Path $PSScriptRoot 'apply.mjs')
            if ($LASTEXITCODE -ne 0) { throw 'The branding overlay failed.' }
            $tools = New-Item -ItemType Directory -Force (Join-Path $candidate 'tools')
            Copy-Item -LiteralPath @('build/win32/inno_updater.exe', 'build/win32/vcruntime140.dll') -Destination $tools.FullName
            & pnpm.exe run gulp vscode-win32-x64-user-setup *> $log
        }
    }
    $exit = $LASTEXITCODE
    if ($exit -eq 0 -and $Mode -in @('package', 'refresh', 'repackage')) {
        & node (Join-Path $root 'scripts/foundation-overlay.mjs')
        $exit = $LASTEXITCODE
    }
    $result = @{ mode = $Mode; seconds = [Math]::Round($timer.Elapsed.TotalSeconds, 2); exitCode = $exit; log = $log }
    $result | ConvertTo-Json -Compress | Tee-Object -Append (Join-Path $artifacts 'build.jsonl')
    if ($exit -ne 0) { throw "M1 $Mode failed. See $log." }
}
finally {
    Pop-Location
}
