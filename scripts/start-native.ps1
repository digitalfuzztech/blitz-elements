param()
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path -LiteralPath (Split-Path -Parent $PSScriptRoot)).Path
$privateRoot = Join-Path $projectRoot '.local/runtime'
$devUrl = [Uri]$env:APP_URL
$devPort = $devUrl.Port
$statePath = Join-Path $privateRoot 'session.json'
foreach ($connection in @(Get-NetTCPConnection -State Listen -LocalPort $devPort -ErrorAction SilentlyContinue)) {
    throw "Port $devPort is already in use by PID $($connection.OwningProcess). No process was stopped; close its owning terminal before retrying."
}
if (!(Test-Path -LiteralPath $privateRoot)) { New-Item -ItemType Directory -Path $privateRoot | Out-Null }
if (!('BlitzDevSession' -as [type])) { Add-Type -Path (Join-Path $PSScriptRoot 'windows-dev-session.cs') }
$nodeExe = $env:BLITZ_NATIVE_NODE
if (!$nodeExe) { $nodeExe = (Get-Command node -ErrorAction Stop).Source }
$owner = Get-CimInstance Win32_Process -Filter "ProcessId=$PID"
$session = $null
$result = 1
Push-Location -LiteralPath $projectRoot
try {
    $session = New-Object BlitzDevSession([int]$owner.ParentProcessId)
    $ancestor = Get-CimInstance Win32_Process -Filter "ProcessId=$($owner.ParentProcessId)"
    $watched = @()
    while ($ancestor -and $ancestor.Name -in @('node.exe','cmd.exe','powershell.exe','pwsh.exe')) {
        $session.WatchOwner([int]$ancestor.ProcessId)
        $watched += @{ pid=$ancestor.ProcessId; name=$ancestor.Name }
        if (!$ancestor.ParentProcessId -or $watched.pid -contains $ancestor.ParentProcessId) { break }
        $ancestor = Get-CimInstance Win32_Process -Filter "ProcessId=$($ancestor.ParentProcessId)"
    }
    $session.Start($nodeExe, [string[]]@('scripts/dev-server.mjs'), $projectRoot)
    @{ mode='native-foreground-job'; projectRoot=$projectRoot; ownerPid=$PID; parentPid=$owner.ParentProcessId; watchedOwners=$watched; jobName=$session.JobName; childPids=$session.ProcessIds; frontendUrl=$env:APP_URL } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $statePath -Encoding UTF8
    Write-Host ('Development: ' + $env:APP_URL + '. Ctrl+C or terminal closure stops the owned application tree. MariaDB remains manually controlled.')
    $result = $session.Wait()
} finally {
    if ($session) {
        $session.Dispose()
        if (Test-Path -LiteralPath $statePath) {
            $record = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
            if ($record.ownerPid -eq $PID) { Remove-Item -LiteralPath $statePath }
        }
        Write-Host 'Native application processes stopped. XAMPP and MariaDB were not stopped.'
    }
    Pop-Location
}
exit $result
