param(
  [string]$Serial = 'adb-6614893d-kIGWNQ._adb-tls-connect._tcp',
  [int]$WaitSeconds = 0
)

$ErrorActionPreference = 'Continue'
$raiz = Split-Path -Parent $PSScriptRoot
$adbCmd = Get-Command adb -ErrorAction SilentlyContinue
if ($adbCmd) {
  $adb = $adbCmd.Source
} else {
  $adb = 'C:\Users\Marcus\AppData\Local\Microsoft\WinGet\Packages\Google.PlatformTools_Microsoft.Winget.Source_8wekyb3d8bbwe\platform-tools\adb.exe'
}
$apk = Join-Path $raiz 'backups\anime-ia-debug-tts.apk'
$storage = Join-Path $raiz 'backups\animeia-storage-pt.bin'

if (-not (Test-Path $apk)) { throw "APK nao encontrado: $apk" }
if (-not (Test-Path $storage)) { throw "Backup de preferencias nao encontrado: $storage" }

$fim = (Get-Date).AddSeconds([Math]::Max(0, $WaitSeconds))
while ($true) {
  $dispositivos = & $adb devices 2>$null
  if ($dispositivos -match [regex]::Escape($Serial) + '\s+device') { break }
  if ((Get-Date) -ge $fim) {
    Write-Host 'Celular offline no ADB. Desbloqueie o aparelho, mantenha a depuracao sem fio ativa e rode este script novamente.'
    exit 1
  }
  Start-Sleep -Seconds 3
}

Write-Host '1/4 Instalando APK final (saves preservados)...'
& $adb -s $Serial install -r $apk | Out-Host

Write-Host '2/4 Restaurando preferencia de idioma PT sem apagar saves...'
& $adb -s $Serial push $storage /data/local/tmp/animeia-db-pt.bin | Out-Host
& $adb -s $Serial shell chmod 644 /data/local/tmp/animeia-db-pt.bin | Out-Host
& $adb -s $Serial shell am force-stop com.animeia
& $adb -s $Serial shell run-as com.animeia rm -f databases/AsyncStorage-wal | Out-Host
& $adb -s $Serial shell run-as com.animeia rm -f databases/AsyncStorage-shm | Out-Host
& $adb -s $Serial shell run-as com.animeia cp /data/local/tmp/animeia-db-pt.bin databases/AsyncStorage | Out-Host
& $adb -s $Serial shell cmd locale set-app-locales com.animeia --locales pt-BR 2>$null | Out-Host

Write-Host '3/4 Reabrindo o app...'
& $adb -s $Serial shell am start -n com.animeia/.MainActivity 2>$null | Out-Null
Start-Sleep -Seconds 8

Write-Host '4/4 Conferindo textos da tela inicial...'
& $adb -s $Serial shell uiautomator dump /sdcard/ui-pt.xml 2>$null | Out-Null
$xml = (& $adb -s $Serial shell cat /sdcard/ui-pt.xml) -join ''
$textos = [regex]::Matches($xml, 'text="([^"]+)"') | ForEach-Object { $_.Groups[1].Value } | Where-Object { $_ } | Select-Object -First 8
$textos | ForEach-Object { Write-Host "  $_" }
if ($xml -match 'Qual mar voc') {
  Write-Host 'OK: app abriu em portugues.'
} else {
  Write-Host 'App abriu, mas confira o idioma em Config. > Idioma se necessario.'
}
