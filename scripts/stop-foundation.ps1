param()
$ErrorActionPreference='Stop'
$projectRoot=(Resolve-Path -LiteralPath (Split-Path -Parent $PSScriptRoot)).Path
$statePath=Join-Path $env:LOCALAPPDATA 'BlitzElements/foundation/servers.json'
$state=Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
if ($state.projectRoot -ne $projectRoot) { throw 'Project identity mismatch; no process stopped.' }
$entries=@(@{Pid=$state.backendPid;Identity=$state.backendIdentity},@{Pid=$state.frontendPid;Identity=$state.frontendIdentity})
if($state.mailPid) { $entries+=@{Pid=$state.mailPid;Identity=$state.mailIdentity} }
foreach ($entry in $entries) {
  $process=Get-CimInstance Win32_Process -Filter "ProcessId=$($entry.Pid)" -ErrorAction SilentlyContinue
  if (!$process) { continue }
  if (!$entry.Identity -or $process.CommandLine -ne $entry.Identity.CommandLine -or $process.CreationDate.ToString('o') -ne $entry.Identity.Created) { throw 'Process identity changed; no further processes stopped.' }
  Stop-Process -Id $entry.Pid
}
Write-Output 'Recorded foundation processes stopped.'
