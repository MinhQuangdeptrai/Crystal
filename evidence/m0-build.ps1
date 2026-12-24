$ErrorActionPreference = 'Stop'
$crystalRoot = Split-Path -Parent $PSScriptRoot
$audit = Join-Path $crystalRoot '.crystal-local'
$upstream = Join-Path $crystalRoot 'upstream\code-oss'
$run = New-Item -ItemType Directory -Path (Join-Path $audit ('baseline-' + (Get-Date -Format 'yyyyMMdd-HHmmss')))
$vswhere = Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Microsoft Visual Studio\Installer\vswhere.exe'
$components = @(
    'Microsoft.VisualStudio.Workload.VCTools'
    'Microsoft.VisualStudio.Component.VC.Tools.x86.x64'
    'Microsoft.VisualStudio.Component.Windows11SDK.26100'
    'Microsoft.VisualStudio.Component.VC.Runtimes.x86.x64.Spectre'
    'Microsoft.VisualStudio.Component.VC.ATL.Spectre'
    'Microsoft.VisualStudio.Component.VC.ATLMFC.Spectre'
)

$sha = & git -C $upstream rev-parse HEAD
$sha | Tee-Object -FilePath (Join-Path $run 'upstream.txt')
if ($sha -ne '5333c1dd678257d8b3d71cbd683e0923ad2d3d0d') { throw 'Unexpected upstream SHA.' }
if (& git -C $upstream status --porcelain) { throw 'The baseline source must be clean.' }
if (-not (Test-Path -LiteralPath $vswhere)) { throw 'Visual Studio Installer has not installed vswhere.' }
$ide = & $vswhere -latest -products Microsoft.VisualStudio.Product.BuildTools -requires @components -format json | ConvertFrom-Json
if (-not $ide -or -not $ide.isComplete) { throw 'No complete Build Tools instance with all required components.' }
$ide | ConvertTo-Json -Depth 8 | Out-File (Join-Path $run 'vswhere.json')

$nodeHome = Join-Path $audit 'toolchain\node-v24.22.3-win-x64'
$pnpm = Get-ChildItem (Join-Path $audit 'toolchain\pnpm\node_modules\@pnpm\exe.win32-x64') -Recurse -Filter pnpm.exe -File |
    Select-Object -First 1
if (-not $pnpm) { throw 'The pinned pnpm executable is missing.' }
$python = & uv python find 3.14 --no-project --no-python-downloads
if ($LASTEXITCODE -ne 0 -or -not $python) { throw 'The audit Python is missing.' }
$nodeGypBin = Join-Path $nodeHome 'node_modules\npm\bin\node-gyp-bin'
if (-not (Test-Path -LiteralPath (Join-Path $nodeGypBin 'node-gyp.cmd'))) {
    throw 'The pinned Node distribution is missing its node-gyp command launcher.'
}
$env:Path = "$nodeHome;$($pnpm.DirectoryName);$nodeGypBin;$env:Path"
$env:npm_config_node_gyp = Join-Path $nodeHome 'node_modules\npm\node_modules\node-gyp\bin\node-gyp.js'
$env:NODE_GYP_FORCE_PYTHON = $python
$env:PNPM_CONFIG_FROZEN_LOCKFILE = 'true'
@(& node --version; & pnpm.exe --version; & $python --version; & node $env:npm_config_node_gyp --version) |
    Tee-Object -FilePath (Join-Path $run 'versions.txt')

$dev = Join-Path $ide.installationPath 'Common7\Tools\VsDevCmd.bat'
$check = Join-Path $run 'verify-x64.cmd'
@(
    '@echo off'
    ('call "' + $dev + '" -arch=x64 -host_arch=x64 || exit /b 1')
    'where cl.exe || exit /b 1'
    'where msbuild.exe || exit /b 1'
    'where rc.exe || exit /b 1'
    'echo WindowsSDKVersion=%WindowsSDKVersion%'
    'if not exist "%VCToolsInstallDir%lib\spectre\x64\libcmt.lib" exit /b 1'
    'if not exist "%VCToolsInstallDir%atlmfc\lib\spectre\x64\atls.lib" exit /b 1'
    'if not exist "%VCToolsInstallDir%atlmfc\lib\spectre\x64\mfc140u.lib" exit /b 1'
) | Set-Content -Encoding ascii $check
& $check | Tee-Object -FilePath (Join-Path $run 'native-tools.txt')
if ($LASTEXITCODE -ne 0) { throw 'The x64 compiler, SDK tools, or Spectre libraries failed verification.' }

function Invoke-BuildStep($name, $command) {
    $runner = Join-Path $run "$name.cmd"
    @('@echo off', $command, 'exit /b %errorlevel%') | Set-Content -Encoding ascii $runner
    $launch = @{
        FilePath = $env:ComSpec
        ArgumentList = '/d', '/c', $runner
        WorkingDirectory = $upstream
        RedirectStandardOutput = Join-Path $run "$name.stdout.log"
        RedirectStandardError = Join-Path $run "$name.stderr.log"
        WindowStyle = 'Hidden'
        PassThru = $true
    }
    $watch = [Diagnostics.Stopwatch]::StartNew()
    $process = Start-Process @launch
    $peak = 0L
    do {
        $snapshot = Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,WorkingSetSize
        $ids = [System.Collections.Generic.HashSet[uint32]]::new()
        [void]$ids.Add([uint32]$process.Id)
        do {
            $before = $ids.Count
            foreach ($item in $snapshot) {
                if ($ids.Contains($item.ParentProcessId)) { [void]$ids.Add($item.ProcessId) }
            }
        } while ($before -ne $ids.Count)
        $sum = ($snapshot | Where-Object { $ids.Contains($_.ProcessId) } | Measure-Object WorkingSetSize -Sum).Sum
        $peak = [Math]::Max($peak, [long]$sum)
    } while (-not $process.WaitForExit(3000))
    $result = [ordered]@{ step = $name; seconds = [Math]::Round($watch.Elapsed.TotalSeconds, 2)
        sampledPeakTreeWorkingSetBytes = $peak; exitCode = $process.ExitCode }
    $result | ConvertTo-Json -Compress | Tee-Object -FilePath (Join-Path $run 'metrics.jsonl') -Append
    if ($result.exitCode -ne 0) { throw "$name failed. See $run." }
}

Invoke-BuildStep 'install' ('pnpm.exe install --frozen-lockfile --store-dir "' + (Join-Path $audit 'pnpm-store') + '"')
Invoke-BuildStep 'compile-client' 'pnpm.exe run compile-client'
Invoke-BuildStep 'compile-copilot' 'pnpm.exe run compile-copilot'
