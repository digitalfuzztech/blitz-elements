param()
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path -LiteralPath (Split-Path -Parent $PSScriptRoot)).Path
$statePath = Join-Path $env:LOCALAPPDATA 'BlitzElements/foundation/servers.json'
if (!(Test-Path -LiteralPath $statePath)) { Write-Output 'No recorded foundation session.'; exit 0 }
$state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
if ($state.projectRoot -ne $projectRoot) { throw 'Project identity mismatch; no process stopped.' }
if ($state.mode -eq 'foreground-job') {
    $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($state.ownerPid)" -ErrorAction SilentlyContinue
    if (!$owner) { Remove-Item -LiteralPath $statePath; Write-Output 'Foreground owner exited; its kill-on-close job has already stopped the children.'; exit 0 }
    if ($owner.CommandLine -ne $state.ownerIdentity.CommandLine -or $owner.CreationDate.ToString('o') -ne $state.ownerIdentity.Created -or $state.jobName -notmatch '^Local\\BlitzElementsDev-[a-f0-9]{32}$') { throw 'Foreground session identity changed; no process stopped.' }
    if (!('BlitzDevSession' -as [type])) { Add-Type -Path (Join-Path $PSScriptRoot 'windows-dev-session.cs') }
    [BlitzDevSession]::Stop($state.jobName)
    Write-Output 'Stopped the verified foreground application job; its owning terminal will return.'
    exit 0
}
# Legacy cleanup only: verify all recorded identities before stopping any of them.
$entries = @(@{Pid=$state.backendPid;Identity=$state.backendIdentity}, @{Pid=$state.frontendPid;Identity=$state.frontendIdentity})
if ($state.mailPid) { $entries += @{Pid=$state.mailPid;Identity=$state.mailIdentity} }
$verified = @()
foreach ($entry in $entries) {
    $process = Get-CimInstance Win32_Process -Filter "ProcessId=$($entry.Pid)" -ErrorAction SilentlyContinue
    if (!$process) { continue }
    if (!$entry.Identity -or $process.CommandLine -ne $entry.Identity.CommandLine -or $process.CreationDate.ToString('o') -ne $entry.Identity.Created) { throw 'Process identity changed; no processes stopped.' }
    $verified += $process.ProcessId
}
foreach ($processId in $verified) { Stop-Process -Id $processId }
Remove-Item -LiteralPath $statePath
Write-Output 'Verified legacy foundation processes stopped.'
