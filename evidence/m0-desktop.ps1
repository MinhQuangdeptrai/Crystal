param(
    [Parameter(Mandatory)]
    [ValidateSet('launch', 'install-extensions')]
    [string]$Mode
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root 'upstream\code-oss'
$audit = Join-Path $root '.crystal-local'
$node = Join-Path $audit 'toolchain\node-v24.22.3-win-x64'
$pnpm = Get-ChildItem (Join-Path $audit 'toolchain\pnpm\node_modules\@pnpm\exe.win32-x64') -Recurse -File -Filter pnpm.exe |
    Select-Object -First 1
if (-not $pnpm) { throw 'Pinned pnpm is missing.' }
if (-not (Test-Path (Join-Path $source 'out\main.js'))) { throw 'Compile the pinned desktop before launching it.' }
$env:Path = "$node;$($pnpm.DirectoryName);$env:Path"
$env:NODE_ENV = 'development'
$env:VSCODE_DEV = '1'
$exe = Join-Path $source '.build\electron\Code - OSS.exe'
$profileArgs = @('--user-data-dir', (Join-Path $audit 'user-data'), '--extensions-dir', (Join-Path $audit 'extensions'))
$evidence = (New-Item -ItemType Directory -Force (Join-Path $audit 'desktop-evidence')).FullName

function ConvertTo-GitParameter([AllowEmptyString()][string]$value) {
    return "'" + $value.Replace("'", "'\''") + "'"
}

function Preserve-GitConfigForDesktop {
    $count = 0
    if (-not [int]::TryParse($env:GIT_CONFIG_COUNT, [ref]$count) -or $count -le 0) { return }
    $entries = for ($index = 0; $index -lt $count; $index++) {
        $name = [Environment]::GetEnvironmentVariable("GIT_CONFIG_KEY_$index")
        $value = [Environment]::GetEnvironmentVariable("GIT_CONFIG_VALUE_$index")
        if ([string]::IsNullOrEmpty($name) -or $null -eq $value) {
            throw "Missing inherited Git configuration entry at index $index."
        }
        (ConvertTo-GitParameter $name) + '=' + (ConvertTo-GitParameter $value)
    }
    $env:GIT_CONFIG_PARAMETERS = (($entries -join ' ') + ' ' + $env:GIT_CONFIG_PARAMETERS).Trim()
    Remove-Item Env:GIT_CONFIG_COUNT
    for ($index = 0; $index -lt $count; $index++) {
        Remove-Item "Env:GIT_CONFIG_KEY_$index", "Env:GIT_CONFIG_VALUE_$index"
    }
}

Push-Location -LiteralPath $source
try {
    if ($Mode -eq 'install-extensions') {
        if (-not (Test-Path -LiteralPath $exe)) { throw 'First launch the baseline to prepare Electron.' }
        $env:ELECTRON_RUN_AS_NODE = '1'
        $downloads = Join-Path $audit 'vsix'
        $packages = @(
            'Anthropic.claude-code-2.1.358@win32-x64.vsix'
            'Google.google-antigravity-1.14.0.vsix'
            'EditorConfig.EditorConfig-0.18.2.vsix'
        )
        foreach ($package in $packages) {
            & $exe 'out\cli.js' '.' @profileArgs --install-extension (Join-Path $downloads $package) 2>&1 |
                Tee-Object -Append (Join-Path $evidence 'extension-install.log')
            if ($LASTEXITCODE -ne 0) { throw "Installation failed for $package." }
        }
        & $exe 'out\cli.js' '.' @profileArgs --list-extensions --show-versions |
            Tee-Object (Join-Path $evidence 'extensions.txt')
        if ($LASTEXITCODE -ne 0) { throw 'Could not list the audit extensions.' }
        return
    }

    & node '.\build\lib\preLaunch.ts' 2>&1 | Tee-Object -Append (Join-Path $evidence 'prelaunch.log')
    if ($LASTEXITCODE -ne 0) { throw 'Upstream prelaunch failed.' }
    $env:ELECTRON_ENABLE_LOGGING = '1'
    $env:ELECTRON_ENABLE_STACK_DUMPING = '1'
    Preserve-GitConfigForDesktop
    $claudeSource = Join-Path $HOME '.claude\settings.json'
    if (Test-Path -LiteralPath $claudeSource) {
        $claudeSettings = Get-Content -LiteralPath $claudeSource -Raw | ConvertFrom-Json -AsHashtable
        if ($env:ANTHROPIC_BASE_URL -and $env:ANTHROPIC_AUTH_TOKEN -and
            $env:ANTHROPIC_BASE_URL -ceq $claudeSettings.env.ANTHROPIC_BASE_URL -and
            $env:ANTHROPIC_AUTH_TOKEN -ceq $claudeSettings.env.ANTHROPIC_AUTH_TOKEN) {
            $env:CLAUDE_CONFIG_DIR = (New-Item -ItemType Directory -Force (Join-Path $audit 'claude-config')).FullName
            foreach ($tier in 'HAIKU', 'SONNET', 'OPUS', 'FABLE') {
                $variable = "ANTHROPIC_DEFAULT_${tier}_MODEL"
                if ($claudeSettings.env[$variable]) {
                    Set-Item -Path "Env:$variable" -Value $claudeSettings.env[$variable]
                }
            }
        }
    }
    $fixture = Join-Path $audit 'live-fixture'
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $startupArgs = @('.') + $profileArgs + @('--new-window', '--disable-extension=vscode.vscode-api-tests', '--log', 'info', $fixture)
    $launch = @{
        FilePath = $exe
        ArgumentList = $startupArgs | ForEach-Object { '"' + $_ + '"' }
        WorkingDirectory = $source
        RedirectStandardOutput = Join-Path $evidence "launch-$stamp.stdout.log"
        RedirectStandardError = Join-Path $evidence "launch-$stamp.stderr.log"
        PassThru = $true
    }
    $watch = [Diagnostics.Stopwatch]::StartNew()
    $process = Start-Process @launch
    do {
        Start-Sleep -Milliseconds 250
        $process.Refresh()
    } while (-not $process.HasExited -and $process.MainWindowHandle -eq 0 -and $watch.Elapsed.TotalSeconds -lt 90)
    $watch.Stop()
    $startup = [ordered]@{
        utc = [DateTime]::UtcNow.ToString('o')
        pid = $process.Id
        secondsUntilWindowObservation = [Math]::Round($watch.Elapsed.TotalSeconds, 2)
        windowFound = -not $process.HasExited -and $process.MainWindowHandle -ne 0
        title = $process.MainWindowTitle
    }
    $startup | ConvertTo-Json -Compress | Tee-Object -Append (Join-Path $evidence 'startup.jsonl')
    if (-not $startup.windowFound) { throw 'No desktop window observed within the startup test.' }
}
finally {
    Pop-Location
}
