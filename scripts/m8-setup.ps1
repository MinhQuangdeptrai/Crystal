param([string]$HomeDir = (Join-Path $env:LOCALAPPDATA 'Crystal\Arduino'), [switch]$Offline)
$ErrorActionPreference='Stop'
$bin=Join-Path $HomeDir 'bin'
$cli=Join-Path $bin 'arduino-cli.exe'
$hash='af2575009a30a0e7963985322857c8ec2439f8ed026c06f293219ee314f99d87'
$archive=Join-Path $HomeDir 'arduino-cli_1.6.1_Windows_64bit.zip'
New-Item -ItemType Directory -Force -Path $bin | Out-Null
if (!(Test-Path -LiteralPath $archive)) {
  if ($Offline) {throw 'Official archive unavailable'}
  $temp=$archive+'.'+[guid]::NewGuid().ToString()+'.part'
  & "$env:SystemRoot\System32\curl.exe" --fail --silent --show-error --location --proto '=https' --retry 2 -o $temp 'https://github.com/arduino/arduino-cli/releases/download/v1.6.1/arduino-cli_1.6.1_Windows_64bit.zip'
  if ($LASTEXITCODE -ne 0 -or (Get-FileHash -LiteralPath $temp).Hash -ne $hash) {throw 'Arduino archive verification failed'}
  Move-Item -LiteralPath $temp -Destination $archive
}
if ((Get-FileHash -LiteralPath $archive).Hash -ne $hash) {throw 'Unexpected archive hash'}
Expand-Archive -LiteralPath $archive -DestinationPath $bin -Force
if (!(& $cli version | Select-String 'Version: 1\.6\.1\b')) {throw 'Unexpected CLI version'}
& $cli version
