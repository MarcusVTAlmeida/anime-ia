# Sobe/reaproveita o Metro, reconecta o adb por Wi-Fi e reabre o app.
# Uso: powershell -ExecutionPolicy Bypass -File scripts\dev.ps1

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$porta = 34629
$pacote = 'com.animeia'

function Achar-Comando($nome, $fallback) {
  $cmd = Get-Command $nome -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  if ($fallback -and (Test-Path $fallback)) { return $fallback }
  return $null
}

$nodeDir = 'C:\Program Files\nodejs'
$env:Path = "$nodeDir;" + $env:Path

$adb = Achar-Comando 'adb' (Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter adb.exe -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName)
if (-not $adb) { throw 'adb não encontrado. Instale o Android SDK Platform-Tools.' }

$metro = Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue
if (-not $metro) {
  Write-Host "Iniciando Metro na porta $porta..." -ForegroundColor Cyan
  Start-Process -FilePath "$nodeDir\npx.cmd" `
    -ArgumentList @('react-native', 'start', '--port', "$porta", '--host', '0.0.0.0') `
    -WorkingDirectory $project | Out-Null

  $limite = (Get-Date).AddSeconds(40)
  while ((Get-Date) -lt $limite) {
    Start-Sleep -Seconds 2
    if (Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue) { break }
  }
}

if (-not (Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue)) {
  throw "Metro não subiu na porta $porta."
}

& $adb start-server | Out-Null
Start-Sleep -Seconds 1
$dispositivos = (& $adb devices) -join "`n"

if ($dispositivos -notmatch '\bdevice\b') {
  $servicos = & $adb mdns services
  $linha = $servicos | Where-Object { $_ -match '_adb-tls-connect' } | Select-Object -Last 1
  if ($linha) {
    $endereco = ($linha -split '\s+')[-1]
    Write-Host "Conectando em $endereco..." -ForegroundColor Cyan
    & $adb connect $endereco | Out-Null
    Start-Sleep -Seconds 2
    $dispositivos = (& $adb devices) -join "`n"
  }
}

$linhaDispositivo = ($dispositivos -split "`r?`n") |
  Where-Object { $_ -match '\sdevice(\s|$)' } |
  Select-Object -First 1

if (-not $linhaDispositivo) {
  Write-Host 'Nenhum aparelho conectado. Ative a Depuração sem fio e rode de novo.' -ForegroundColor Yellow
  & $adb mdns services
  exit 1
}

$serial = ($linhaDispositivo -split '\s+')[0]
Write-Host "Aparelho: $serial" -ForegroundColor Cyan

& $adb -s $serial reverse "tcp:8081" "tcp:$porta" | Out-Null
& $adb -s $serial shell am force-stop $pacote
& $adb -s $serial shell am start -n "$pacote/.MainActivity" | Out-Null

Write-Host "Metro: http://localhost:$porta" -ForegroundColor Green
Write-Host 'App reaberto com o bundle atual. Se ainda mostrar código antigo, agite o aparelho e toque em Reload.' -ForegroundColor Green
