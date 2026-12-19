param()
$ErrorActionPreference = 'Stop'
# A development invocation owns its servers; it must never attach and return.
& (Join-Path $PSScriptRoot 'start-foundation.ps1')
exit $LASTEXITCODE
