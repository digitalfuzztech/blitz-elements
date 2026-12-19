param([int]$FrontendPort = 3001, [int]$BackendPort = 8083)
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path -LiteralPath (Split-Path -Parent $PSScriptRoot)).Path
$privateRoot = Join-Path $env:LOCALAPPDATA 'BlitzElements/foundation'
$statePath = Join-Path $privateRoot 'servers.json'
$configPath = Join-Path $privateRoot 'owner.php'
if ($FrontendPort -ne 3001 -or $BackendPort -ne 8083) { throw 'Owner development uses frontend 3001 and PHP 8083; no alternate private configuration is selected.' }
if (!(Test-Path -LiteralPath $configPath)) { throw 'Private owner.php is missing; configure the existing owner runtime before starting.' }
foreach ($port in @($FrontendPort, $BackendPort)) {
    $connections = @(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
    foreach ($connection in $connections) {
        $conflict = Get-CimInstance Win32_Process -Filter "ProcessId=$($connection.OwningProcess)" -ErrorAction SilentlyContinue
        throw "Port $port is occupied by PID $($connection.OwningProcess) ($($conflict.Name)). No process was stopped. Stop its owning development terminal before retrying."
    }
}
$env:BLITZ_FOUNDATION_LOCAL = '1'
$env:BLITZ_LEGACY_PHP = '1'
$env:BLITZ_NODE_RUNTIME = $null
$env:BLITZ_LOCAL_RUNTIME = $null
$env:BLITZ_CONFIG_FILE = $configPath
$env:BLITZ_LOCAL_PHP_PORT = [string]$BackendPort
$backendEnvPath = Join-Path $privateRoot 'backend.env'
if (Test-Path -LiteralPath $backendEnvPath) { $env:BLITZ_ENV_FILE = $backendEnvPath }
if (Test-Path -LiteralPath (Join-Path $privateRoot 'owner-mail.php')) { $env:BLITZ_MAIL_CONFIG_FILE = Join-Path $privateRoot 'owner-mail.php' }
$phpExe = (& php -r 'echo PHP_BINARY;').Trim()
if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $phpExe)) { throw 'Cannot resolve the existing PHP executable.' }
$nodeExe = (Get-Command node -ErrorAction Stop).Source
Push-Location -LiteralPath $projectRoot
$session = $null
$result = 1
try {
    & $phpExe 'backend/bin/foundation-health.php' "http://localhost:$FrontendPort"
    if ($LASTEXITCODE -ne 0) { throw 'Foundation health check failed; no application servers started.' }
    if (!('BlitzDevSession' -as [type])) { Add-Type -Path (Join-Path $PSScriptRoot 'windows-dev-session.cs') }
    $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$PID"
    $session = New-Object BlitzDevSession([int]$owner.ParentProcessId)
    $session.Start($phpExe, [string[]]@('-S', "127.0.0.1:$BackendPort", '-t', 'backend/public', 'backend/bin/dev-router.php'), $projectRoot)
    $session.Start($nodeExe, [string[]]@('node_modules/vite/bin/vite.js', 'dev', '--host', '127.0.0.1', '--port', [string]$FrontendPort, '--strictPort'), $projectRoot)
    $session.Start($phpExe, [string[]]@('backend/bin/owner-mail-loop.php', '--local-owner-loop'), $projectRoot)
    @{
        mode = 'foreground-job'; projectRoot = $projectRoot; ownerPid = $PID; jobName = $session.JobName
        ownerIdentity = @{ CommandLine = $owner.CommandLine; Created = $owner.CreationDate.ToString('o') }
        childPids = $session.ProcessIds; frontendUrl = "http://localhost:$FrontendPort"; backendUrl = "http://127.0.0.1:$BackendPort"
    } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $statePath -Encoding UTF8
    $ready = $false
    $deadline = [DateTime]::UtcNow.AddSeconds(45)
    while (!$session.StopRequested -and $session.ChildrenRunning() -and [DateTime]::UtcNow -lt $deadline) {
        try {
            $reply = Invoke-WebRequest -Uri "http://127.0.0.1:$FrontendPort/api/v1/auth/session" -Headers @{Host="localhost:$FrontendPort"} -UseBasicParsing -TimeoutSec 5
            $state = $reply.Content | ConvertFrom-Json
            if ($reply.StatusCode -eq 200 -and $state.stage -eq 'anonymous' -and $state.csrfToken) { $ready = $true; break }
        } catch { }
        Start-Sleep -Milliseconds 200
    }
    if ($session.StopRequested) { $result = 0 }
    elseif (!$ready) { throw 'Foundation services did not become ready; the entire session will be stopped.' }
    else {
        Write-Host "Foundation frontend: http://localhost:$FrontendPort; backend: http://127.0.0.1:$BackendPort"
        Write-Host 'Foreground session: Ctrl+C stops frontend, PHP and mail worker together.'
        $result = $session.Wait()
    }
} finally {
    if ($session) {
        $session.Dispose()
        if (Test-Path -LiteralPath $statePath) {
            $record = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
            if ($record.ownerPid -eq $PID) { Remove-Item -LiteralPath $statePath }
        }
        Write-Host 'Development application processes stopped. XAMPP and MariaDB were not stopped.'
    }
    Pop-Location
}
exit $result
