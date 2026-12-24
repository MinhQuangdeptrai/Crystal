param([Parameter(Mandatory)][ValidateSet('preflight','install','probe','repair','uninstall','reinstall','remove')][string]$Stage)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
$lab=(Resolve-Path -LiteralPath '.crystal-local\rc1').Path
$target=Join-Path $lab 'installed'
$record=Join-Path $lab 'isolation.json'
$uninstall='HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\{FC46C67E-8C1F-4EC8-83FA-A40DB278E0E6}_is1'
$appKey='HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\crystal.exe'
$shortcut="$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Crystal RC1 Audit\Crystal.lnk"
$protections=@("$env:APPDATA\Code\User\settings.json","$env:APPDATA\Code\User\keybindings.json","$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe","$env:ProgramFiles\Microsoft VS Code\Code.exe","$env:USERPROFILE\.vscode\extensions\extensions.json","$env:APPDATA\Crystal\User\settings.json","$env:USERPROFILE\.crystal\extensions\extensions.json","$env:USERPROFILE\.gitconfig","$lab\unrelated.txt")
function Get-IsolationSnapshot {
 $res=foreach($f in $protections){if(Test-Path -LiteralPath $f){(Get-FileHash -LiteralPath $f).Hash}else{'absent'}}
 foreach($reg in @('HKCU:\Software\Classes\vscode','HKCU:\Software\Classes\crystal','HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\Code.exe','HKCU:\Software\Classes\.js','HKCU:\Software\Classes\.ts','HKCU:\Software\Classes\.txt')){
 if(Test-Path -LiteralPath $reg){$res+=@((Get-Item -LiteralPath $reg).GetValue(''))}else{$res+='absent'}
 }
 $res+=[Environment]::GetEnvironmentVariable('Path','User')
 [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes(($res|ConvertTo-Json -Compress))))
}
if($lab -ne 'D:\Crystal\.crystal-local\rc1' -or (Get-Item -LiteralPath $lab).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Unexpected audit path'}
if(Get-Process Crystal -ErrorAction SilentlyContinue){throw 'Crystal running. Do not interrupt unrelated sessions.'}
if($Stage -in 'preflight','install','reinstall'){
 foreach($k in @($target,$uninstall,$appKey,(Split-Path $shortcut),"$env:LOCALAPPDATA\Programs\Crystal",'HKCU:\Software\Classes\*\shell\CrystalIDE','HKCU:\Software\Classes\Directory\shell\CrystalIDE','HKCU:\Software\Classes\Directory\Background\shell\CrystalIDE','HKCU:\Software\Classes\Drive\shell\CrystalIDE','HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\{F3FAC801-84EE-4251-903A-97453DADDF43}_is1')){
 if(Test-Path -LiteralPath $k){throw 'Pre-existing installation or integration. Stop.'}
 }
}
if($Stage -eq 'preflight'){
 if(Test-Path -LiteralPath $record){throw 'Snapshot already taken'}
 [IO.File]::WriteAllText("$lab\unrelated.txt",[guid]::NewGuid().ToString())
 @{digest=Get-IsolationSnapshot;present=@($protections | Where-Object {Test-Path -LiteralPath $_}).Count}|ConvertTo-Json|Set-Content -LiteralPath $record
 return
}
$before=Get-Content $record -Raw|ConvertFrom-Json
$build=Get-Content evidence/rc1/build.json -Raw|ConvertFrom-Json
if((Get-IsolationSnapshot) -ne $before.digest){throw 'Protected state differs from preflight. Inspect before continuing.'}
if($Stage -in 'probe','repair','uninstall','remove'){
 if((Get-ItemProperty -LiteralPath $uninstall).InstallLocation.TrimEnd('\') -ne $target -or (Get-Item -LiteralPath $target).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Wrong install location'}
 if((Get-FileHash "$target\Crystal.exe").Hash -ne (Get-Content evidence/rc1/native.json -Raw|ConvertFrom-Json).executable){throw 'Wrong executable'}
}
if($Stage -eq 'probe'){
 $relative='resources/app/extensions/crystal-foundation/README.md'
 $file=Join-Path $target $relative
 $expected=(Get-Content release/rc1-payload.json -Raw|ConvertFrom-Json -AsHashtable)[$relative]
 if((Resolve-Path -LiteralPath $file).Path -ne $file.Replace('/','\') -or (Get-FileHash -LiteralPath $file).Hash -ne $expected){throw 'Unexpected repair probe'}
 $backup=Join-Path $lab 'repair-readme-guarded.bak'
 if(Test-Path -LiteralPath $backup){throw 'Preserve prior backup'}
 Move-Item -LiteralPath $file -Destination $backup
 @{removed=$relative;missing=!(Test-Path -LiteralPath $file);original=(Get-FileHash -LiteralPath $backup).Hash}|ConvertTo-Json|Set-Content evidence/rc1/repair-probe.json
 return
}
$exe=Join-Path 'dist/rc1' $build.installer
if((Get-FileHash $exe).Hash -ne $build.sha256){throw 'Invalid installer'}
$remove=$Stage -in 'uninstall','remove'
$argsList=@('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART',"/LOG=$lab\$Stage.log")
if($remove){
 $exe="$target\unins000.exe"
 if((Get-ItemProperty -LiteralPath $uninstall).UninstallString.Trim('"') -ne $exe){throw 'Unexpected uninstaller'}
}else{
 $argsList+=@("/DIR=$target",'/GROUP="Crystal RC1 Audit"','/MERGETASKS="!runcode,!addtopath,!associatewithfiles,!desktopicon,!quicklaunchicon,!addcontextmenufiles,!addcontextmenufolders"','/NOCLOSEAPPLICATIONS','/NORESTARTAPPLICATIONS','/SP-')
}
$timer=[Diagnostics.Stopwatch]::StartNew()
$proc=Start-Process -FilePath $exe -ArgumentList $argsList -Wait -PassThru -WindowStyle Hidden
if($proc.ExitCode -ne 0){throw "Installer exit $($proc.ExitCode)"}
Start-Sleep -Seconds 2
$res=[ordered]@{stage=$Stage;time=Get-Date -Format o;exit=$proc.ExitCode;seconds=[math]::Round($timer.Elapsed.TotalSeconds,2);targetExists=Test-Path -LiteralPath $target;appPath=Test-Path -LiteralPath $appKey;uninstallKey=Test-Path -LiteralPath $uninstall;shortcut=Test-Path -LiteralPath $shortcut;protectedFilesPresent=$before.present;snapshotMatches=((Get-IsolationSnapshot) -eq $before.digest)}
if(!$remove){
 $res.version=(Get-ItemProperty -LiteralPath $uninstall).DisplayVersion
 $res.shortcutTarget=((New-Object -ComObject WScript.Shell).CreateShortcut($shortcut).TargetPath -eq "$target\Crystal.exe")
 $res.appPathTarget=((Get-Item -LiteralPath $appKey).GetValue('').Trim('"') -eq "$target\Crystal.exe")
 $msg=node scripts/rc1-build.cjs verify
 $res.payloadMatches=$LASTEXITCODE -eq 0
}
$res.installerSHA256=$build.sha256
$res|ConvertTo-Json | Tee-Object -FilePath "evidence/rc1/setup-$Stage.json"
if(!$res.snapshotMatches -or ($remove -and ($res.targetExists -or $res.appPath -or $res.uninstallKey -or $res.shortcut)) -or (!$remove -and (!$res.shortcutTarget -or !$res.appPathTarget -or !$res.payloadMatches))){throw 'Installation acceptance mismatch'}
