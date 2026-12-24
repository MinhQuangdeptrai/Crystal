# Run only after the isolated 'preview' manual action opens the native Windows dialog.
param([Parameter(Mandatory)][int]$LauncherPid)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$profile = Join-Path $root '.crystal-local/m1-runtime'
$target = Join-Path $root '.crystal-local/VSCode-win32-x64/Crystal.exe'
$hosts = @(Get-CimInstance Win32_Process -Filter "Name='Crystal.exe' AND ParentProcessId=$LauncherPid" |
    Where-Object { $_.ExecutablePath -eq $target -and $_.CommandLine.Contains($profile) })
if ($hosts.Count -ne 1) { throw 'Expected one isolated workbench' }
$storage = Join-Path $profile 'user-data/User/globalStorage/crystal.crystal-foundation'
$grants = @(Get-ChildItem -LiteralPath $storage -Filter 'integration*').Count
if ($grants) { throw 'Revoke fixture grants first' }
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$ae = [System.Windows.Automation.AutomationElement]
$scope = [System.Windows.Automation.TreeScope]
$process = [System.Windows.Automation.PropertyCondition]::new($ae::ProcessIdProperty, [int]$hosts[0].ProcessId)
$window = $ae::RootElement.FindFirst($scope::Children, $process)
$dialog = [System.Windows.Automation.PropertyCondition]::new($ae::ClassNameProperty, '#32770')
$box = $window.FindFirst($scope::Descendants, $dialog)
$text = ($box.FindAll($scope::Descendants, [System.Windows.Automation.Condition]::TrueCondition) |
    ForEach-Object { $_.Current.Name }) -join ' '
if (!$text.Contains('Review before copying') -or !$text.Contains('Copy context') -or !$text.Contains('Cancel')) {
    throw 'Unexpected dialog'
}
# Compare in memory. Do not print the preview or invoke the Copy button.
$check = $text | node -e "const value=require('./scripts/m3-fixture.cjs').expected();console.log(JSON.stringify({current:require('node:fs').readFileSync(0,'utf8').includes(value.tag),verified:value.status==='verified'}))" | ConvertFrom-Json
if ($LASTEXITCODE) { throw 'Comparison failed' }
Add-Type 'using System; using System.Runtime.InteropServices; public class PreviewClose { [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l); }'
if (![PreviewClose]::PostMessage($box.Current.NativeWindowHandle, 16, 0, 0)) { throw 'Dialog not closed' }
Start-Sleep -Milliseconds 600
[ordered]@{
    timestamp = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
    pid = $window.Current.ProcessId
    current = $check.current
    verified = $check.verified
    copyOffered = $text.Contains('Copy context')
    warning = $text.Contains('untrusted')
    bytes = [int][regex]::Match($text, 'copying (\d+) bytes').Groups[1].Value
    cancelled = $null -eq $window.FindFirst($scope::Descendants, $dialog)
    grants = $grants
} | ConvertTo-Json | Out-File -NoClobber -Encoding utf8NoBOM (Join-Path $profile 'm3-acceptance/reliability/manual-ui.json')
