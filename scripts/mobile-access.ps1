# Opens firewall + prints URLs for phone access (same Wi-Fi or Cloudflare tunnel).
# Run from project root:  .\scripts\mobile-access.ps1

$ErrorActionPreference = 'Stop'
$ports = @(5000, 8000)

function Get-LanIp {
  $ip = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
    Sort-Object InterfaceMetric |
    Select-Object -First 1 -ExpandProperty IPAddress
  if ($ip) { return $ip }
  return (Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } |
    ForEach-Object { $_.IPv4Address.IPAddress } | Select-Object -First 1)
}

Write-Host ""
Write-Host "=== Chain-IQ mobile access ===" -ForegroundColor Cyan
Write-Host ""

foreach ($p in $ports) {
  $ruleName = "ChainIQ-Dev-Port-$p"
  $existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
  if (-not $existing) {
    try {
      New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Action Allow `
        -Protocol TCP -LocalPort $p -Profile Private,Domain -ErrorAction Stop | Out-Null
      Write-Host "Firewall: opened TCP $p (Private/Domain)" -ForegroundColor Green
    } catch {
      Write-Host "Firewall: could not add rule for port $p - run as Administrator" -ForegroundColor Yellow
      Write-Host $_.Exception.Message
    }
  } else {
    Write-Host "Firewall: port $p already allowed" -ForegroundColor DarkGray
  }
}

$lan = Get-LanIp
if ($lan) {
  Write-Host ""
  Write-Host "Same Wi-Fi (recommended):" -ForegroundColor Cyan
  Write-Host "  App:  http://${lan}:5000"
  Write-Host "  Use port 5000 in your phone browser (API is proxied automatically)."
  Write-Host ""
  Write-Host "On your phone: same Wi-Fi as this PC, then open http://${lan}:5000"
  Write-Host ""
} else {
  Write-Host "Could not detect LAN IP. Run ipconfig and use IPv4 with :5000" -ForegroundColor Yellow
}

$cloudflared = Get-Command cloudflared -ErrorAction SilentlyContinue
if ($cloudflared) {
  Write-Host "Starting Cloudflare quick tunnel to http://127.0.0.1:5000 ..."
  Write-Host "Leave this window open; copy the https URL when it appears."
  Write-Host ""
  & cloudflared tunnel --url http://127.0.0.1:5000
} else {
  Write-Host "Outside Wi-Fi: install Cloudflare tunnel:" -ForegroundColor Yellow
  Write-Host "  winget install Cloudflare.cloudflared"
  Write-Host "  Then run this script again."
  Write-Host ""
  Write-Host "Or: npx localtunnel --port 5000"
  Write-Host ""
}
