param([Parameter(Mandatory)][ValidatePattern('^COM[1-9]\d{0,3}$')][string]$Port,
 [Parameter(Mandatory)][ValidateRange(300,2000000)][int]$Baud)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System
$serial=[System.IO.Ports.SerialPort]::new($Port,$Baud)
$serial.Encoding=[Text.Encoding]::UTF8
$serial.WriteTimeout=1000
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
try {
  $serial.Open()
  [Console]::Error.WriteLine('READY')
  $reader=[IO.StreamReader]::new([Console]::OpenStandardInput(),[Text.Encoding]::ASCII)
  $task=$reader.ReadLineAsync()
  while ($serial.IsOpen) {
    if ($task.IsCompleted) {
      $line=$task.GetAwaiter().GetResult()
      if ($null -eq $line) {break}
      $bytes=[Convert]::FromBase64String($line)
      if ($bytes.Length -le 1025) {$serial.Write($bytes,0,$bytes.Length)}
      $task=$reader.ReadLineAsync()
    }
    if ($serial.BytesToRead -gt 0) {[Console]::Out.Write($serial.ReadExisting())}
    Start-Sleep -Milliseconds 15
  }
} catch {
  [Console]::Error.WriteLine('PORT_ERROR')
  exit 1
} finally {
  $serial.Dispose()
}
