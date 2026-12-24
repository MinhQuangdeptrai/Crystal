$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$local = Join-Path $root '.crystal-local'
$stage = Join-Path $local 'm1-code-oss'
$package = Join-Path $local 'VSCode-win32-x64'
$app = Join-Path $package 'resources/app'

$expectedExe = '39B14A08F09302266335AEEC9DE64754C48080336B2174A6DDC5E06F90CE1501'
$exe = (Get-FileHash -LiteralPath (Join-Path $package 'Crystal.exe')).Hash
if ($exe -ne $expectedExe) { throw 'Crystal.exe differs from the approved M1 executable.' }

$native = @{
    'tools/inno_updater.exe' = 'build/win32/inno_updater.exe'
    'tools/vcruntime140.dll' = 'build/win32/vcruntime140.dll'
    'resources/app/node_modules.asar.unpacked/node-pty/build/Release/conpty/conpty.dll' = 'node_modules/node-pty/build/Release/conpty/conpty.dll'
    'resources/app/node_modules.asar.unpacked/node-pty/build/Release/conpty/OpenConsole.exe' = 'node_modules/node-pty/build/Release/conpty/OpenConsole.exe'
}
$results = foreach ($path in ($native.Keys | Sort-Object)) {
    $actual = Join-Path $package $path
    $original = Join-Path $stage $native[$path]
    $hash = (Get-FileHash -LiteralPath $actual).Hash
    if ($hash -ne (Get-FileHash -LiteralPath $original).Hash) { throw "Native dependency differs: $path" }
    $signature = (Get-AuthenticodeSignature -LiteralPath $actual).Status.ToString()
    $originalSignature = (Get-AuthenticodeSignature -LiteralPath $original).Status.ToString()
    if ($signature -ne $originalSignature) { throw "Signature status changed: $path" }
    [ordered]@{ file = $path; sha256 = $hash; authenticode = $signature }
}

$notices = foreach ($name in 'LICENSE.txt', 'ThirdPartyNotices.txt') {
    $hash = (Get-FileHash -LiteralPath (Join-Path $app $name)).Hash
    $pinned = Join-Path $root "upstream/code-oss/$name"
    if ($hash -ne (Get-FileHash -LiteralPath $pinned).Hash) { throw "Upstream notice differs: $name" }
    [ordered]@{ file = $name; sha256 = $hash }
}
[ordered]@{ executable = $exe; native = @($results); notices = @($notices) } | ConvertTo-Json -Depth 4
