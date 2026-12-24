# Run alongside the first Claude request. Retain no endpoints or command lines.
param([ValidateRange(1,180)][int]$Seconds = 60)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/../.crystal-local/m1-runtime").Path
. "$PSScriptRoot/desktop-environment.ps1"
Set-IsolatedClaudeSession "$root/claude-config"
if ($env:CLAUDE_CONFIG_DIR -ne "$root\claude-config") { throw 'Gateway environment unavailable' }
$uri = [uri]$env:ANTHROPIC_BASE_URL
$peers = [Net.Dns]::GetHostAddresses($uri.Host).IPAddressToString
$timer = [Diagnostics.Stopwatch]::StartNew()
do {
    $ids = @(Get-Process claude -ErrorAction Ignore |
        Where-Object Path -Like "$root\extensions\anthropic.claude-code-*\*" |
        ForEach-Object Id)
    if ($ids.Count -eq 1) {
        $matchesFound = @(Get-NetTCPConnection -State Established -OwningProcess $ids -ErrorAction Ignore |
            Where-Object { $_.RemoteAddress -in $peers -and $_.RemotePort -eq $uri.Port })
        if ($matchesFound.Count) {
            [pscustomobject]@{
                epoch = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
                FixtureClaudeProcesses = $ids.Count
                GatewayPeerMatches = $matchesFound.Count
            } | ConvertTo-Json -Compress | Add-Content -LiteralPath "$root/peers.jsonl"
        }
    }
    Start-Sleep -Milliseconds 500
} while ($timer.Elapsed.TotalSeconds -lt $Seconds)
