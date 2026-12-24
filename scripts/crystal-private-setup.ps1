param(
    [string]$CrystalDirectory,
    [string]$AuthorizedVsixDirectory = (Join-Path $PSScriptRoot '../.crystal-local/vsix'),
    [string]$UserDataDirectory,
    [string]$ExtensionsDirectory,
    [switch]$Launch
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$candidate = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../release/current-candidate.json') -Raw | ConvertFrom-Json
if (!$CrystalDirectory) {
    $CrystalDirectory = Split-Path (Join-Path $PSScriptRoot "../$($candidate.executable)")
}
$root = (Resolve-Path -LiteralPath $CrystalDirectory).Path
$exe = Join-Path $root 'Crystal.exe'
$cli = Join-Path $root 'bin/crystal.cmd'
$product = Get-Content -LiteralPath (Join-Path $root 'resources/app/product.json') -Raw | ConvertFrom-Json
$extension = Get-Content -LiteralPath (Join-Path $root 'resources/app/extensions/crystal-foundation/package.json') -Raw | ConvertFrom-Json
if ($product.win32AppUserModelId -notin @('CrystalIDE.Crystal.Alpha02','CrystalIDE.Crystal.Alpha03') -or
    $extension.version -notin @('0.5.1', '0.6.0', '0.6.1', '0.6.2', '0.6.3','0.8.0','0.8.1','0.9.0','0.9.1','0.10.0',$candidate.foundation) -or !(Test-Path -LiteralPath $cli -PathType Leaf)) {
    throw 'Select the Crystal native workbench package or its private installation.'
}
$pins = @(
    @{ id = 'anthropic.claude-code'; version = '2.1.358'; file = 'Anthropic.claude-code-2.1.358@win32-x64.vsix'; sha = '0309e42bf264800b0c4a15a0d1c4f9d615591d9bb2e71f80047384aeb2f63914' },
    @{ id = 'google.google-antigravity'; version = '1.14.0'; file = 'Google.google-antigravity-1.14.0.vsix'; sha = 'f01dafcc8d7fcf1e8f23178dd0de7f178c5b1485c331ccd87e03feb9b7ea0da1' }
)
$options = @()
if ($UserDataDirectory) { $options += @('--user-data-dir', [IO.Path]::GetFullPath($UserDataDirectory)) }
if ($ExtensionsDirectory) { $options += @('--extensions-dir', [IO.Path]::GetFullPath($ExtensionsDirectory)) }
$installed = @(& $cli @options --list-extensions --show-versions)
$pending = @()
foreach ($pin in $pins) {
    if ($installed -match ('^' + [regex]::Escape($pin.id) + '@')) { continue }
    $file = Join-Path (Resolve-Path -LiteralPath $AuthorizedVsixDirectory).Path $pin.file
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $pin.sha) {
        throw "The approved package hash did not match for $($pin.id)."
    }
    $pending += $file
}
foreach ($file in $pending) { & $cli @options --install-extension $file }
$final = @(& $cli @options --list-extensions --show-versions)
foreach ($pin in $pins) {
    if (!($final -match ('^' + [regex]::Escape($pin.id) + '@'))) { throw "Extension missing $($pin.id)" }
}
$final | Where-Object { $_ -match '^(anthropic\.claude-code|google\.google-antigravity)@' }
Write-Output 'Installed. Account sign-in and permissions are managed by the official extensions.'
if ($Launch) {
    $quoted = foreach ($option in $options) { '"' + $option + '"' }
    if ($options.Count) { Start-Process -FilePath $exe -ArgumentList ($quoted -join ' ') }
    else { Start-Process -FilePath $exe }
}
