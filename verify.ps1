# Runs typecheck, tests, and production builds for backend and frontend, saving output to verify.log.
$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Log = Join-Path $Root "verify.log"

"=== CareerOS RepoLens Verification ($(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')) ===" | Out-File -FilePath $Log -Encoding utf8

function Run-Step {
    param([string]$Label, [string]$Dir, [string]$Cmd)
    Write-Host ">>> $Label" -ForegroundColor Cyan
    "`n--- $Label ---" | Out-File -FilePath $Log -Append -Encoding utf8
    Push-Location $Dir
    try {
        Invoke-Expression $Cmd 2>&1 | Tee-Object -FilePath $Log -Append
        "EXIT_CODE=$LASTEXITCODE" | Out-File -FilePath $Log -Append -Encoding utf8
    } finally {
        Pop-Location
    }
}

Run-Step "Backend: typecheck" "$Root\backend" "npm run typecheck"
Run-Step "Backend: test"      "$Root\backend" "npm run test"
Run-Step "Backend: build"     "$Root\backend" "npm run build"

Run-Step "Frontend: typecheck" "$Root\frontend" "npm run typecheck"
Run-Step "Frontend: test"      "$Root\frontend" "npm run test"
Run-Step "Frontend: build"     "$Root\frontend" "npm run build"

Write-Host "`nDone. Full output saved to $Log" -ForegroundColor Green

