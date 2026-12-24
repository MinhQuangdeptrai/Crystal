param([switch]$Restore)
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$manifest=Get-Content release/current-candidate.json -Raw | ConvertFrom-Json
$env:PLAYWRIGHT_BROWSERS_PATH=Join-Path $PWD '.crystal-local/c13/browsers'
$env:PLAYWRIGHT_SKIP_BROWSER_GC='1'
$env:CRYSTAL_TEST_EXTENSION=Join-Path (Split-Path (Resolve-Path $manifest.executable).Path) 'resources/app/extensions/crystal-foundation'
if ($Restore) {
  foreach ($pkg in 'playwright','playwright-core') {
    & node ".crystal-local/m1-code-oss/node_modules/$pkg/cli.js" install chromium
    if ($LASTEXITCODE) {throw "Installation failed for $pkg"}
  }
}
& node scripts/c13-runtime.cjs
if ($LASTEXITCODE) {throw 'Runtime mismatch'}
& node scripts/m7-release.mjs verify $manifest.stage
if ($LASTEXITCODE) {throw 'Payload mismatch'}
& node --test 'scripts/*.test.cjs'
if ($LASTEXITCODE) {throw 'Regression failed'}
