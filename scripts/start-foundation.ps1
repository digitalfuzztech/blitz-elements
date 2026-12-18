param([int]$FrontendPort=3001,[int]$BackendPort=8083)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$privateRoot=Join-Path $env:LOCALAPPDATA 'BlitzElements/foundation'
$configPath=Join-Path $privateRoot 'owner.php'
if (!(Test-Path -LiteralPath $configPath)) { throw 'Run foundation-local.php --create-isolated first.' }
if ((Get-NetTCPConnection -State Listen -LocalPort $FrontendPort -ErrorAction SilentlyContinue) -or (Get-NetTCPConnection -State Listen -LocalPort $BackendPort -ErrorAction SilentlyContinue)) { throw 'Foundation port occupied; do not replace unrelated processes.' }
$env:BLITZ_FOUNDATION_LOCAL='1'
$env:BLITZ_LOCAL_RUNTIME=$null
$env:BLITZ_CONFIG_FILE=$configPath
$env:BLITZ_LOCAL_PHP_PORT=[string]$BackendPort
$backendEnvPath=Join-Path $privateRoot 'backend.env'
if(Test-Path -LiteralPath $backendEnvPath) { $env:BLITZ_ENV_FILE=$backendEnvPath }
if (Test-Path -LiteralPath (Join-Path $privateRoot 'owner-mail.php')) { $env:BLITZ_MAIL_CONFIG_FILE=Join-Path $privateRoot 'owner-mail.php' }
$phpExe=(& php -r 'echo PHP_BINARY;').Trim()
Push-Location -LiteralPath $projectRoot
try {
  & $phpExe 'backend/bin/foundation-health.php' "http://localhost:$FrontendPort"
  if ($LASTEXITCODE -ne 0) { throw 'Foundation health check failed.' }
} finally { Pop-Location }
$backend=Start-Process -FilePath $phpExe -ArgumentList @('-S',"127.0.0.1:$BackendPort",'-t','backend/public','backend/bin/dev-router.php') -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $privateRoot 'php.out.log') -RedirectStandardError (Join-Path $privateRoot 'php.err.log') -PassThru
$frontend=Start-Process -FilePath (Get-Command node).Source -ArgumentList @('node_modules/vite/bin/vite.js','dev','--host','127.0.0.1','--port',[string]$FrontendPort,'--strictPort') -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $privateRoot 'vite.out.log') -RedirectStandardError (Join-Path $privateRoot 'vite.err.log') -PassThru
$mail=Start-Process -FilePath $phpExe -ArgumentList @('backend/bin/owner-mail-loop.php','--local-owner-loop') -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $privateRoot 'mail.out.log') -RedirectStandardError (Join-Path $privateRoot 'mail.err.log') -PassThru
function ProcessIdentity($id) {
  $process=Get-CimInstance Win32_Process -Filter "ProcessId=$id"
  return @{CommandLine=$process.CommandLine;Created=$process.CreationDate.ToString('o')}
}
@{frontendPid=$frontend.Id;backendPid=$backend.Id;mailPid=$mail.Id;mailIdentity=(ProcessIdentity $mail.Id);frontendIdentity=(ProcessIdentity $frontend.Id);backendIdentity=(ProcessIdentity $backend.Id);frontendUrl="http://localhost:$FrontendPort";backendUrl="http://127.0.0.1:$BackendPort";projectRoot=$projectRoot} | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $privateRoot 'servers.json')
$ready=$false
$deadline=[DateTime]::UtcNow.AddSeconds(40)
while([DateTime]::UtcNow -lt $deadline) {
  try {
    $reply=Invoke-WebRequest -Uri "http://127.0.0.1:$FrontendPort/api/v1/auth/session" -UseBasicParsing -TimeoutSec 5
    $sessionState=$reply.Content | ConvertFrom-Json
    if($reply.StatusCode -eq 200 -and $sessionState.stage -eq 'anonymous' -and $sessionState.csrfToken) { $ready=$true; break }
  } catch { }
  Start-Sleep -Milliseconds 300
}
if(!$ready) { throw 'Foundation services did not become ready. Inspect private runtime logs; no authentication checks were bypassed.' }
Write-Output "Foundation frontend: http://localhost:$FrontendPort; backend: http://127.0.0.1:$BackendPort"
