param([Parameter(Mandatory)][ValidatePattern('^c-\d+$')][string]$Stage)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$root = Join-Path $repo ".crystal-local/m7/package-$Stage"
$payload = Get-Content -LiteralPath (Join-Path $repo ".crystal-local/m7/payload-$Stage.json") -Raw | ConvertFrom-Json -AsHashtable
$notices = (Resolve-Path (Join-Path $repo '.crystal-local/jcode-lab/notices')).Path
$destination = Join-Path $repo "dist/Crystal-0.3-Alpha-$Stage-win32-x64-private.zip"
$expected = @{}
$zip = [IO.Compression.ZipFile]::Open($destination, 'Create')
try {
    foreach ($file in $payload.Keys) {
        $name = 'Crystal/' + $file
        $expected[$name] = $payload[$file]
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, (Join-Path $root $file), $name, 'Fastest')
    }
    foreach ($file in Get-ChildItem -LiteralPath $notices -Recurse -File) {
        $name = 'Crystal/ThirdParty/' + [IO.Path]::GetRelativePath($notices, $file.FullName).Replace('\','/')
        $expected[$name] = (Get-FileHash -LiteralPath $file.FullName).Hash
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $file.FullName, $name, 'Fastest')
    }
} finally { $zip.Dispose() }
$zip = [IO.Compression.ZipFile]::OpenRead($destination)
try {
    $count = $zip.Entries.Count
    foreach ($entry in $zip.Entries) {
        $stream = $entry.Open()
        try { $digest = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream)) }
        finally { $stream.Dispose() }
        if ($digest -ne $expected[$entry.FullName]) { throw "Invalid entry $($entry.FullName)" }
        $expected.Remove($entry.FullName)
    }
    if ($expected.Count) { throw 'Incomplete archive' }
} finally { $zip.Dispose() }
[ordered]@{path=$destination;entries=$count;sha256=(Get-FileHash -LiteralPath $destination).Hash} | ConvertTo-Json
