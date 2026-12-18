$ErrorActionPreference = 'Stop'
$statePath = Join-Path $env:LOCALAPPDATA 'BlitzElements/local-runtime/servers.json'
if (!(Test-Path -LiteralPath $statePath)) { Write-Output 'No recorded local servers.'; exit }
$state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
foreach ($serverId in @($state.frontendPid, $state.backendPid)) {
  $server = Get-CimInstance Win32_Process -Filter "ProcessId=$serverId" -ErrorAction SilentlyContinue
  if ($server) {
    $expected = $server.CommandLine -like ('*' + $state.projectRoot + '*') -and ($server.Name -eq 'node.exe' -or $server.Name -eq 'php.exe')
    if (!$expected) { throw "PID $serverId no longer identifies the expected project server; refusing to stop it." }
    Stop-Process -Id $serverId
  }
}
Remove-Item -LiteralPath $statePath
Write-Output 'Stopped only the recorded local frontend and backend.'
