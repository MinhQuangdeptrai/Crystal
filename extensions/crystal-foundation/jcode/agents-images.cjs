'use strict';
const path = require('node:path');
const { execFile } = require('node:child_process');
const max = 4 * 1024 * 1024;
// Decode and re-encode pixels with Windows Imaging Component, dropping metadata.
const decode = `$ErrorActionPreference='Stop'
Add-Type -AssemblyName PresentationCore
$m=[IO.MemoryStream]::new()
[Console]::OpenStandardInput().CopyTo($m)
$m.Position=0
$d=[Windows.Media.Imaging.BitmapDecoder]::Create($m, 2, 2)
if ($d.Frames.Count -ne 1) {exit 2}
$f=$d.Frames[0]
if ($f.PixelWidth -gt 8192 -or $f.PixelHeight -gt 8192 -or [long]$f.PixelWidth*$f.PixelHeight -gt 12000000) {exit 3}
$b=[Windows.Media.Imaging.FormatConvertedBitmap]::new($f,[Windows.Media.PixelFormats]::Bgra32,$null,0)
$e=[Windows.Media.Imaging.PngBitmapEncoder]::new()
$e.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($b))
$o=[IO.MemoryStream]::new()
$e.Save($o)
if($o.Length -gt 4194304){exit 4}
$o.WriteTo([Console]::OpenStandardOutput())`;
function pixels(data, mime, signal) {
  if (typeof data !== 'string' || !data.length || data.length > Math.ceil(max / 3) * 4)
    throw Error('Invalid image size.');
  const bytes = Buffer.from(data, 'base64');
  const signature = mime === 'image/png' ? '89504e470d0a1a0a' : mime === 'image/jpeg' ? 'ffd8ff' : '52494646';
  if (
    bytes.length > max ||
    bytes.toString('base64') !== data ||
    !bytes.subarray(0, signature.length / 2).equals(Buffer.from(signature, 'hex')) ||
    (mime === 'image/webp' && bytes.toString('ascii', 8, 12) !== 'WEBP')
  )
    throw Error('Invalid image encoding.');
  const { SystemRoot, TEMP } = process.env;
  return new Promise((resolve, reject) => {
    const proc = execFile(
      path.join(SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command', decode],
      {
        windowsHide: true,
        signal,
        timeout: 8000,
        maxBuffer: max,
        encoding: 'buffer',
        env: { SystemRoot, TEMP, WINDIR: SystemRoot, PATH: path.join(SystemRoot, 'System32') },
      },
      (err, out) => {
        if (err || out.length > max || out.toString('hex', 0, 8) !== '89504e470d0a1a0a')
          return reject(Error('Invalid or unsupported image.'));
        resolve(['image/png', out.toString('base64')]);
      },
    );
    proc.stdin.on('error', () => {});
    proc.stdin.end(bytes);
  });
}
module.exports = { pixels };
