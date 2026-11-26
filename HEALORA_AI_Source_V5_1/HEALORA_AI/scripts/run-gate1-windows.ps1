# HEALORA AI - Phase 1 verification on the USER'S Windows computer.
# No purchases and no live payments. Logs are stored locally and may contain paths;
# review before sharing. Uses npm lockfiles; never uploads credentials.
param([switch]$InstallDependencies, [switch]$CreateLocalConfig)
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'docs\audit\windows-evidence'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$items = [System.Collections.Generic.List[object]]::new()
function Record-Result([string]$Name,[string]$State,[string]$Details) {
  $items.Add([pscustomobject]@{name=$Name; status=$State; detail=$Details})
  Write-Host "[$State] $Name - $Details"
}
function Invoke-Check([string]$Name,[string]$WorkingFolder,[string]$Command,[string[]]$ArgsList) {
  $stamp = ($Name -replace '[^a-zA-Z0-9_-]','_')
  $out = Join-Path $logDir "$stamp.log"
  Push-Location $WorkingFolder
  try {
    & $Command @ArgsList *> $out
    $code = $LASTEXITCODE
    if ($code -eq 0) { Record-Result $Name 'PASS' "Exit 0; $out" }
    else { Record-Result $Name 'FAIL' "Exit $code; $out" }
  } catch { $_ | Out-String | Set-Content $out; Record-Result $Name 'BLOCKED' "Command error; $out" }
  finally { Pop-Location }
}
$backend = Join-Path $root 'back_end'
try {
  $nodeVersion = (& node --version 2>&1 | Out-String).Trim()
  if ($LASTEXITCODE -eq 0) { Record-Result 'Node.js installed' 'PASS' $nodeVersion }
  else { Record-Result 'Node.js installed' 'BLOCKED' 'Install Node.js 22+ first' }
} catch { Record-Result 'Node.js installed' 'BLOCKED' 'Install Node.js 22+ first' }
if ($CreateLocalConfig) { Invoke-Check 'Generate local configs' $root 'node' @('scripts/create-local-config.mjs') }
if ($InstallDependencies) {
  Invoke-Check 'Frontend npm ci' $root 'npm.cmd' @('ci','--no-audit','--no-fund')
  Invoke-Check 'Backend npm ci' $backend 'npm.cmd' @('ci','--no-audit','--no-fund')
}
$frontBin = Join-Path $root 'node_modules\.bin\vite.cmd'
$backBin = Join-Path $backend 'node_modules\.bin\vitest.cmd'
if (Test-Path $frontBin) {
  Invoke-Check 'Frontend production build' $root 'npm.cmd' @('run','build')
  Invoke-Check 'Frontend unit tests' $root 'npm.cmd' @('test','--','--run')
} else { Record-Result 'Frontend build and tests' 'BLOCKED' 'Missing Vite: rerun with -InstallDependencies' }
if (Test-Path $backBin) { Invoke-Check 'Backend unit tests' $backend 'npm.cmd' @('test') }
else { Record-Result 'Backend unit tests' 'BLOCKED' 'Missing Vitest: rerun with -InstallDependencies' }
Invoke-Check 'Static gate checks' $root 'npm.cmd' @('run','verify:gate1')
Invoke-Check 'Node-based preflight unit tests' $root 'npm.cmd' @('run','test:preflight')
Invoke-Check 'Ollama probe unit tests (mocked)' $root 'node' @('--test','scripts/verify-ollama-inference.test.mjs')
Invoke-Check 'Real Ollama chat and embedding' $root 'node' @('scripts/verify-ollama-inference.mjs')
Invoke-Check 'Medical disclaimer contract tests' $root 'node' @('--test','scripts/medical-disclaimer.test.mjs')
Invoke-Check 'Chat payload security tests' $root 'node' @('--test','back_end/src/routes/chatPayloadValidation.test.mjs')
Invoke-Check 'Trusted proxy security tests' $root 'node' @('--test','back_end/src/config/proxyTrust.test.mjs')
Invoke-Check 'Live local service preflight' $root 'npm.cmd' @('run','preflight:local')
$final = if (@($items | Where-Object status -eq 'FAIL').Count) {'FAIL'} elseif (@($items | Where-Object status -eq 'BLOCKED').Count) {'BLOCKED'} else {'PASS'}
# A PASS on this runner does NOT certify payment, user workflows, license or medical safety.
$report = [pscustomobject]@{timestamp=(Get-Date).ToString('o'); stage='GATE_1_VERIFICATION_ONLY'; result=$final; limitations=@('Not a complete end-to-end acceptance','No live payment or medical advice testing','Do not share .env files'); checks=$items}
$report | ConvertTo-Json -Depth 7 | Set-Content -Encoding utf8 (Join-Path $logDir 'result.json')
Write-Host "Verification summary: $final. Review $logDir\result.json"
if ($final -ne 'PASS') { exit 1 }
