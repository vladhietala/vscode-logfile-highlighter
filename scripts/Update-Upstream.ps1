[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

function Invoke-Checked {
    param([string]$Command, [string[]]$Arguments)
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Command $($Arguments -join ' ') failed (exit $LASTEXITCODE). Resolve the reported problem before continuing."
    }
}

Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    $branch = & git branch --show-current
    if ($LASTEXITCODE -ne 0 -or $branch -ne 'custom-timestamps') {
        throw 'Run this update on the custom-timestamps branch.'
    }
    & git diff --quiet
    if ($LASTEXITCODE -ne 0) { throw 'Commit or otherwise preserve tracked working-tree changes before updating.' }
    & git diff --cached --quiet
    if ($LASTEXITCODE -ne 0) { throw 'Commit or otherwise preserve staged changes before updating.' }

    Invoke-Checked git @('fetch', 'upstream', 'master')
    # Merge preserves the fork commits. A conflict stops here, leaving Git available for resolution.
    Invoke-Checked git @('merge', '--no-edit', 'upstream/master')
    Invoke-Checked npm @('ci', '--ignore-scripts')
    Invoke-Checked npm @('run', 'vsix')
    Invoke-Checked npm @('run', 'test:local')
    Write-Host 'Upstream merged and VSIX rebuilt. Review locally before pushing or installing.'
}
finally {
    Pop-Location
}
