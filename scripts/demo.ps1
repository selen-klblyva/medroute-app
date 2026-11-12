<#
.SYNOPSIS
  MedRoute demo day: reset DB, seed, start backend (8000) + web (3000), print URLs incl. laptop IP.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\demo.ps1              # reset + start
  powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -AutoPlay    # ... and run the canonical scenario
  powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Lan         # web calls the API via the laptop IP (other devices)
  powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Mobile      # ... and open Expo in a new window
  powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Stop        # stop backend + web

  Windows PowerShell 5.1 compatible. First run on a clean clone also creates .env (random secrets),
  mobile\.env, backend\.venv (py -3.12) and installs web dependencies. Logs: .tools\logs\.
#>
param(
  [switch]$AutoPlay,
  [switch]$Lan,
  [switch]$Mobile,
  [switch]$Prod,
  [switch]$Stop,
  [int]$ApiPort = 8000,
  [int]$WebPort = 3000
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $Root "backend"
$Web = Join-Path $Root "web"
$Tools = Join-Path $Root ".tools"
$Logs = Join-Path $Tools "logs"
$PidFile = Join-Path $Tools "demo.pids"
$Py = Join-Path $Backend ".venv\Scripts\python.exe"
New-Item -ItemType Directory -Force $Logs | Out-Null

function Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }
function Warn($msg) { Write-Host "    ! $msg" -ForegroundColor Yellow }

function Stop-Port([int]$port) {
  $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    if ($c.OwningProcess -gt 4) {
      try { Stop-Process -Id $c.OwningProcess -Force -ErrorAction Stop } catch {}
    }
  }
}

function Stop-Demo {
  if (Test-Path $PidFile) {
    foreach ($id in (Get-Content $PidFile)) {
      # taskkill /T also ends child processes (uvicorn / node spawned by npm).
      if ($id) { & taskkill.exe /PID $id /T /F 2>$null | Out-Null }
    }
    Remove-Item $PidFile -Force
  }
  Stop-Port $ApiPort
  Stop-Port $WebPort
}

function Get-LaptopIp {
  # The adapter with a default gateway (Wi-Fi / Ethernet / phone hotspot), not vEthernet/WSL.
  $cfg = Get-NetIPConfiguration -ErrorAction SilentlyContinue |
    Where-Object { $_.IPv4DefaultGateway -ne $null -and $_.NetAdapter.Status -eq "Up" -and
                   $_.InterfaceAlias -notmatch "vEthernet|WSL|VirtualBox|VMware|Hyper-V|Loopback" }
  foreach ($c in $cfg) {
    foreach ($a in $c.IPv4Address) {
      if ($a.IPAddress -notlike "169.254.*") { return $a.IPAddress }
    }
  }
  return $null
}

function New-Secret([int]$bytes = 24) {
  $b = New-Object byte[] $bytes
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  return ([Convert]::ToBase64String($b) -replace "[+/=]", "")
}

function Read-DotEnv([string]$path) {
  $map = @{}
  foreach ($line in (Get-Content $path -Encoding UTF8)) {
    if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$') { $map[$Matches[1]] = $Matches[2] }
  }
  return $map
}

function Wait-Http([string]$url, [int]$seconds) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    try {
      $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5
      if ($r.StatusCode -lt 500) { return $true }
    } catch {}
    Start-Sleep -Milliseconds 700
  }
  return $false
}

function Start-Logged([string]$name, [string]$file, [string]$argLine, [string]$cwd) {
  $out = Join-Path $Logs "$name.log"
  $err = Join-Path $Logs "$name.err.log"
  $p = Start-Process -FilePath $file -ArgumentList $argLine -WorkingDirectory $cwd -WindowStyle Hidden `
    -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
  Add-Content -Path $PidFile -Value $p.Id
  return $p
}

# ------------------------------------------------------------------------------------- stop
Step "Stopping previous backend/web (ports $ApiPort, $WebPort)"
Stop-Demo
if ($Stop) { Write-Host "Stopped."; exit 0 }

# ------------------------------------------------------------------------------- 1. config
$EnvFile = Join-Path $Root ".env"
if (-not (Test-Path $EnvFile)) {
  Step "Creating .env from .env.example (random JWT secret + demo password)"
  $pw = "demo-" + (New-Secret 6)
  $text = Get-Content (Join-Path $Root ".env.example") -Raw -Encoding UTF8
  $text = $text -replace "(?m)^JWT_SECRET=.*$", ("JWT_SECRET=" + (New-Secret 32))
  $text = $text -replace "(?m)^(NEXT_PUBLIC_)?DEMO_PASSWORD_(CITIZEN|DISPATCHER|HOSPITAL|CREW|ADMIN)=.*$", ('$1DEMO_PASSWORD_$2=' + $pw)
  $text = $text -replace "(?m)^EXPO_PUBLIC_DEMO_PASSWORD_CITIZEN=.*$", ("EXPO_PUBLIC_DEMO_PASSWORD_CITIZEN=" + $pw)
  [System.IO.File]::WriteAllText($EnvFile, $text, (New-Object System.Text.UTF8Encoding $false))
}
$envMap = Read-DotEnv $EnvFile
if (-not $envMap["JWT_SECRET"] -or $envMap["JWT_SECRET"] -eq "change-me-in-local-env") {
  Warn "JWT_SECRET in .env is empty or the example value; set a random value before a public demo."
}
if (-not $envMap["NEXT_PUBLIC_DEMO_PASSWORD_ADMIN"]) {
  Warn "NEXT_PUBLIC_DEMO_PASSWORD_ADMIN is empty: /demo cannot sign in (set it to DEMO_PASSWORD_ADMIN)."
}
$MobileEnv = Join-Path $Root "mobile\.env"
if (-not (Test-Path $MobileEnv) -and $envMap["DEMO_PASSWORD_CITIZEN"]) {
  Step "Creating mobile\.env (citizen demo login)"
  [System.IO.File]::WriteAllText($MobileEnv, "EXPO_PUBLIC_DEMO_PASSWORD_CITIZEN=$($envMap['DEMO_PASSWORD_CITIZEN'])`r`n",
    (New-Object System.Text.UTF8Encoding $false))
}

# ------------------------------------------------------------------------- 2. dependencies
if (-not (Test-Path $Py)) {
  Step "Creating backend\.venv (Python 3.12)"
  & py -3.12 -m venv (Join-Path $Backend ".venv")
  if ($LASTEXITCODE -ne 0) { throw "py -3.12 not found: install Python 3.12 (not 3.14)" }
}
$req = Join-Path $Backend "requirements.txt"
$stamp = Join-Path $Backend ".venv\.requirements.sha"
$hash = (Get-FileHash $req -Algorithm SHA256).Hash
if (-not (Test-Path $stamp) -or (Get-Content $stamp) -ne $hash) {
  Step "Installing backend requirements"
  & $Py -m pip install -q -r $req
  if ($LASTEXITCODE -ne 0) { throw "pip install failed" }
  Set-Content -Path $stamp -Value $hash
}
if (-not (Test-Path (Join-Path $Web "node_modules"))) {
  Step "Installing web dependencies (npm ci)"
  Push-Location $Web; & npm.cmd ci --no-audit --no-fund; $code = $LASTEXITCODE; Pop-Location
  if ($code -ne 0) { throw "npm ci failed" }
}

# ---------------------------------------------------------------------- 3. reset + seed DB
Step "Resetting and seeding the database (canonical scenario)"
Push-Location $Backend
& $Py -m app.seed
$code = $LASTEXITCODE
Pop-Location
if ($code -ne 0) { throw "Seeding failed" }

# --------------------------------------------------------------------------- 4. start apps
$Ip = Get-LaptopIp
$origins = @("http://localhost:$WebPort", "http://127.0.0.1:$WebPort", "http://localhost:8081")
if ($Ip) { $origins += @("http://${Ip}:$WebPort", "http://${Ip}:8081") }
# Real env vars win over .env in both backend (python-dotenv) and web (next.config.ts).
$env:CORS_ORIGINS = ($origins -join ",")
$env:NEXT_PUBLIC_API_URL = "http://localhost:$ApiPort"
if ($Lan -and $Ip) { $env:NEXT_PUBLIC_API_URL = "http://${Ip}:$ApiPort" }
elseif ($Lan) { Warn "No LAN IP found: web keeps using localhost for the API." }

Step "Starting backend on 0.0.0.0:$ApiPort"
Start-Logged "backend" $Py "-m uvicorn app.main:app --host 0.0.0.0 --port $ApiPort" $Backend | Out-Null
if ($Prod) {
  Step "Building web (production)"
  Push-Location $Web; & npm.cmd run build; $code = $LASTEXITCODE; Pop-Location
  if ($code -ne 0) { throw "next build failed" }
  Step "Starting web (next start) on :$WebPort"
  Start-Logged "web" "cmd.exe" "/c npx next start -p $WebPort -H 0.0.0.0" $Web | Out-Null
} else {
  Step "Starting web (next dev) on :$WebPort"
  Start-Logged "web" "cmd.exe" "/c npx next dev -p $WebPort -H 0.0.0.0" $Web | Out-Null
}

if (-not (Wait-Http "http://localhost:$ApiPort/" 60)) { throw "Backend did not start: see .tools\logs\backend.err.log" }
Write-Host "    backend OK" -ForegroundColor Green
# First dev compile can take a while; warm up the demo pages so the first click is fast.
if (-not (Wait-Http "http://localhost:$WebPort/login" 180)) { throw "Web did not start: see .tools\logs\web.log" }
foreach ($p in @("/dispatcher", "/demo", "/city", "/hospital", "/crew")) { [void](Wait-Http "http://localhost:$WebPort$p" 120) }
Write-Host "    web OK" -ForegroundColor Green

if ($Mobile) {
  Step "Opening Expo in a new window (scan the QR code with Expo Go)"
  Start-Process powershell.exe -WorkingDirectory (Join-Path $Root "mobile") -ArgumentList "-NoExit", "-Command", "npx expo start"
}

if ($AutoPlay) {
  Step "Starting auto-play of MR-2026-0148 (admin, demo mode)"
  $adminPw = $envMap["DEMO_PASSWORD_ADMIN"]
  if (-not $adminPw) { $adminPw = $envMap["DEMO_PASSWORD"] }
  try {
    $body = @{ email = "admin@medroute.demo"; password = $adminPw } | ConvertTo-Json
    $tok = (Invoke-RestMethod -Method Post -Uri "http://localhost:$ApiPort/auth/login" -ContentType "application/json" -Body $body).access_token
    $h = @{ Authorization = "Bearer $tok" }
    Invoke-RestMethod -Method Post -Uri "http://localhost:$ApiPort/demo/auto-play" -Headers $h -ContentType "application/json" -Body "{}" | Out-Null
    Write-Host "    auto-play running: open /dispatcher (no clicks needed)" -ForegroundColor Green
  } catch { Warn "Auto-play could not start: $($_.Exception.Message)" }
}

# ------------------------------------------------------------------------------- 5. URLs
Write-Host ""
Write-Host "MedRoute demo is running  (Demo məlumatları — real 103 məlumatı deyil)" -ForegroundColor Green
Write-Host ("  Laptop IP        : " + $(if ($Ip) { $Ip } else { "not found (offline?) - use localhost" }))
Write-Host "  Web              : http://localhost:$WebPort/login"
if ($Ip) { Write-Host "  Web (LAN)        : http://${Ip}:$WebPort/login$(if (-not $Lan) { '   (API calls need -Lan)' })" }
Write-Host "  Dispatcher       : http://localhost:$WebPort/dispatcher"
Write-Host "  Demo panel       : http://localhost:$WebPort/demo"
Write-Host "  City overview    : http://localhost:$WebPort/city"
Write-Host "  Hospital / Crew  : http://localhost:$WebPort/hospital   http://localhost:$WebPort/crew"
Write-Host "  API              : http://localhost:$ApiPort/   docs: http://localhost:$ApiPort/docs"
if ($Ip) { Write-Host "  API for the phone: http://${Ip}:$ApiPort/   (open it in the phone browser to test)" }
Write-Host "  Mobile (Expo Go) : cd mobile; npx expo start"
Write-Host "  Accounts         : <role>@medroute.demo  (citizen, dispatcher, hospital, crew, admin); passwords in .env"
Write-Host "  Logs             : .tools\logs\   Stop: scripts\demo.ps1 -Stop"
