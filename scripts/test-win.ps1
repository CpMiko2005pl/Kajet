# Instaluje zbudowany instalator po cichu, uruchamia program i sprawdza, czy żyje i założył folder danych; potem odinstalowuje.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$baza = if ($env:RUNNER_TEMP) { $env:RUNNER_TEMP } else { $env:TEMP }
$praca = Join-Path $baza "kajet-test-$PID"
$cel = Join-Path $praca 'Kajet'
$dane = Join-Path $praca 'dane'
New-Item -ItemType Directory -Force $praca, (Join-Path $root 'test-wynik') | Out-Null
$instalator = @(Get-ChildItem (Join-Path $root 'wydanie') -Filter 'Kajet-Setup-*.exe')
if ($instalator.Count -ne 1) { throw "Oczekiwano jednego instalatora, jest: $($instalator.Count)" }

$p = Start-Process $instalator[0].FullName -ArgumentList '/S', "/D=$cel" -PassThru
if (!$p.WaitForExit(240000)) { $p.Kill(); throw 'Instalator nie skończył w 4 minuty' }
if ($p.ExitCode) { throw "Instalator zakończył się kodem $($p.ExitCode)" }
$exe = Join-Path $cel 'Kajet.exe'
if (!(Test-Path $exe)) { throw "Brak $exe" }

$env:KAJET_DANE = $dane
$app = Start-Process $exe -PassThru
try {
  for ($i = 0; $i -lt 60 -and !$app.HasExited -and !(Get-ChildItem $dane -Force -ErrorAction SilentlyContinue); $i++) { Start-Sleep 1 }
  Start-Sleep 6
  if ($app.HasExited) { throw "Kajet zamknął się z kodem $($app.ExitCode)" }
  if (!(Get-ChildItem $dane -Force -ErrorAction SilentlyContinue)) { throw 'Kajet nie założył folderu danych' }
  "OK: Kajet działa, folder danych: $((Get-ChildItem $dane -Force).Name -join ', ')"
} finally {
  if (!$app.HasExited) { & taskkill.exe /PID $app.Id /T /F | Out-Null; $app.WaitForExit(10000) | Out-Null }
}

Start-Sleep 2
$u = Start-Process (Join-Path $cel 'Uninstall Kajet.exe') -ArgumentList '/S', "_?=$cel" -PassThru
if (!$u.WaitForExit(120000)) { $u.Kill(); throw 'Deinstalator nie skończył w 2 minuty' }
if (Test-Path $exe) { throw 'Po odinstalowaniu Kajet.exe nadal istnieje' }
'OK: odinstalowanie działa'
$global:LASTEXITCODE = 0