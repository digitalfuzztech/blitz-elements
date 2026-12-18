param([int]$FrontendPort = 3000, [int]$BackendPort = 8082)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimeRoot = Join-Path $env:LOCALAPPDATA 'BlitzElements/local-runtime'
New-Item -ItemType Directory -Force -Path $runtimeRoot | Out-Null
$statePath = Join-Path $runtimeRoot 'servers.json'
if (Test-Path -LiteralPath $statePath) {
  $previous = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
  if ((Get-Process -Id $previous.frontendPid -ErrorAction SilentlyContinue) -or (Get-Process -Id $previous.backendPid -ErrorAction SilentlyContinue)) { throw 'Recorded local servers still exist. Run scripts/stop-local.ps1 before restarting.' }
}
while (Get-NetTCPConnection -State Listen -LocalPort $FrontendPort -ErrorAction SilentlyContinue) { $FrontendPort++ }
while (Get-NetTCPConnection -State Listen -LocalPort $BackendPort -ErrorAction SilentlyContinue) { $BackendPort++ }
$env:BLITZ_LOCAL_RUNTIME = '1'
$env:BLITZ_CONFIG_FILE = Join-Path $runtimeRoot 'runtime.php'
$env:BLITZ_LOCAL_PHP_PORT = [string]$BackendPort
$phpExe = (& php -r 'echo PHP_BINARY;').Trim()
Push-Location -LiteralPath $projectRoot
$backend = $null
$frontend = $null
try {
  & $phpExe 'backend/bin/local-setup.php' $FrontendPort
  if ($LASTEXITCODE -ne 0) { throw 'Local setup failed; servers not started.' }
  & icacls $runtimeRoot /inheritance:r /grant:r "$($env:USERDOMAIN)\$($env:USERNAME):(OI)(CI)F" 'SYSTEM:(OI)(CI)F' | Out-Null
  $backend = Start-Process -FilePath $phpExe -ArgumentList @('-S',"127.0.0.1:$BackendPort",'-t',('"' + $projectRoot + '\backend\public"'),('"' + $projectRoot + '\backend\bin\dev-router.php"')) -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtimeRoot 'php.stdout.log') -RedirectStandardError (Join-Path $runtimeRoot 'php.stderr.log') -PassThru
  $frontend = Start-Process -FilePath (Get-Command node).Source -ArgumentList @(('"' + $projectRoot + '\node_modules\vite\bin\vite.js"'),'dev','--host','127.0.0.1','--port',[string]$FrontendPort,'--strictPort') -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtimeRoot 'vite.stdout.log') -RedirectStandardError (Join-Path $runtimeRoot 'vite.stderr.log') -PassThru
  $ready = $false
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    if ($backend.HasExited -or $frontend.HasExited) { throw 'A local server exited; inspect private runtime logs.' }
    try {
      $healthStatus = & curl.exe --max-time 2 --silent --output NUL --write-out '%{http_code}' "http://127.0.0.1:$FrontendPort/api/v1/auth/session"
      if ($LASTEXITCODE -eq 0 -and $healthStatus -eq '200') { $ready = $true; break }
    } catch { }
    Start-Sleep -Milliseconds 300
  }
  if (!$ready) { throw 'Local frontend/API did not become ready; inspect private logs.' }
  $state = @{ frontendPid=$frontend.Id; backendPid=$backend.Id; frontendUrl="http://localhost:$FrontendPort"; backendUrl="http://127.0.0.1:$BackendPort"; projectRoot=$projectRoot; phpExe=$phpExe }
  $state | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8
  $state | ConvertTo-Json
} catch {
  if ($frontend -and !$frontend.HasExited) { Stop-Process -Id $frontend.Id }
  if ($backend -and !$backend.HasExited) { Stop-Process -Id $backend.Id }
  throw
} finally { Pop-Location }
