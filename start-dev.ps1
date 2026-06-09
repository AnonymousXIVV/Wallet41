# Start Chain-IQ local dev (frontend + PHP API). Run from project root.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$env:Path = [System.Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path', 'User')
$env:PHPRC = Join-Path $root 'api\php.ini'

Write-Host 'Applying migrations...'
Set-Location $root
php api/migrate.php

Write-Host 'Starting PHP API on http://0.0.0.0:8000 ...'
Start-Process powershell -ArgumentList @(
  '-NoExit', '-Command',
  "`$env:PHPRC='$env:PHPRC'; Set-Location '$root'; php -S 0.0.0.0:8000 -t api/public"
)

Write-Host 'Starting React + API (npm start runs both with PHPRC) ...'
Start-Process powershell -ArgumentList @(
  '-NoExit', '-Command',
  "`$env:PHPRC='$env:PHPRC'; Set-Location '$root'; npm start"
)

Write-Host 'Done. Open http://localhost:5000'
Write-Host 'Phone on same Wi-Fi: run  .\scripts\mobile-access.ps1  (opens firewall + shows LAN URL)'
