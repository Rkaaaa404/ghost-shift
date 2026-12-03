<#
.SYNOPSIS
Proxy wrapper invoked by Antigravity (AGY) to execute scoped tasks via Kiro CLI 3.8+
using tiered Anthropic model routing (opus / sonnet / haiku).

.EXAMPLE
powershell -NoProfile -ExecutionPolicy Bypass -File .\.agents\skills\kiro-proxy-orchestrator\scripts\invoke-kiro.ps1 -ListModels
powershell -NoProfile -ExecutionPolicy Bypass -File .\.agents\skills\kiro-proxy-orchestrator\scripts\invoke-kiro.ps1 -Tier sonnet -Prompt "Inspect src/scene/gltfLoader.ts" -DryRun
#>
[CmdletBinding()]
param(
  [ValidateSet("opus", "sonnet", "haiku")]
  [string]$Tier = "sonnet",

  [string]$Model = "",

  [string]$Prompt = "",

  [string]$PromptFile = "",

  [string]$RepoPath = "",

  [string]$Agent = "",

  [ValidateSet("", "default", "spec")]
  [string]$Mode = "",

  [ValidateSet("", "low", "medium", "high", "xhigh", "max")]
  [string]$Effort = "",

  [switch]$Resume,

  [switch]$ListModels,

  [switch]$DryRun,

  [bool]$TrustAllTools = $true
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($RepoPath)) {
  $RepoPath = (Resolve-Path (Join-Path $PSScriptRoot "..\..\..\..")).Path
}
if (-not (Test-Path $RepoPath)) {
  Write-Error "RepoPath does not exist: $RepoPath"
  exit 2
}

if ([string]::IsNullOrWhiteSpace($Prompt) -and -not [string]::IsNullOrWhiteSpace($PromptFile)) {
  if (-not (Test-Path $PromptFile)) {
    Write-Error "PromptFile does not exist: $PromptFile"
    exit 2
  }
  $Prompt = Get-Content -Path $PromptFile -Raw
}

function Find-KiroRunner {
  $winCmd = Get-Command "kiro-cli" -ErrorAction SilentlyContinue
  if ($winCmd) {
    return @{ Mode = "windows"; Bin = $winCmd.Source }
  }
  $localWin = Join-Path $env:USERPROFILE ".local\bin\kiro-cli.exe"
  if (Test-Path $localWin) {
    return @{ Mode = "windows"; Bin = $localWin }
  }
  if (Get-Command "wsl" -ErrorAction SilentlyContinue) {
    $wslPathCheck = wsl -d Ubuntu -e bash -c "command -v kiro-cli || ([ -x `$HOME/.local/bin/kiro-cli ] && echo `$HOME/.local/bin/kiro-cli) || true" 2>$null
    if ($wslPathCheck -and $wslPathCheck.Trim() -ne "") {
      return @{ Mode = "wsl"; Bin = $wslPathCheck.Trim() }
    }
  }
  return $null
}

$runner = Find-KiroRunner

if (-not $runner -and -not $DryRun) {
  Write-Host "KIRO_CLI_MISSING: kiro-cli was not found in Windows PATH or Ubuntu WSL." -ForegroundColor Yellow
  Write-Host "Install Kiro CLI first, sign in, and verify models:"
  Write-Host "  1. WSL Ubuntu: curl -fsSL https://cli.kiro.dev/install | bash"
  Write-Host "  2. Authenticate: kiro-cli login --use-device-flow"
  Write-Host "  3. Check models: kiro-cli chat --list-models"
  exit 127
}

function Invoke-KiroRaw {
  param(
    $RunnerInfo,
    [string]$WorkDirWin,
    [string[]]$CmdArgs
  )
  # Native executables (like kiro-cli) emit informational banners on stderr;
  # temporarily set Continue so 2>&1 captures stderr without throwing NativeCommandError.
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    if ($RunnerInfo.Mode -eq "windows") {
      Push-Location $WorkDirWin
      try {
        & $RunnerInfo.Bin @CmdArgs 2>&1 | ForEach-Object { $_.ToString() }
      } finally {
        Pop-Location
      }
    } else {
      $wslDir = (wsl -d Ubuntu -e wslpath -u ($WorkDirWin -replace "\\", "/")).Trim()
      wsl -d Ubuntu --cd $wslDir -e $RunnerInfo.Bin @CmdArgs 2>&1 | ForEach-Object { $_.ToString() }
    }
  } finally {
    $ErrorActionPreference = $prevEap
  }
}

function Resolve-TierModel {
  param(
    [string]$DesiredTier,
    [string]$ExplicitModel,
    $RunnerInfo
  )
  if (-not [string]::IsNullOrWhiteSpace($ExplicitModel)) {
    return $ExplicitModel
  }
  if ($DryRun -or -not $RunnerInfo) {
    return "<auto-resolved-$DesiredTier>"
  }

  $rawModels = (Invoke-KiroRaw -RunnerInfo $RunnerInfo -WorkDirWin $RepoPath -CmdArgs @("chat", "--list-models", "--format", "plain")) -join "`n"
  $lines = $rawModels -split "`r?`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" }
  $match = $lines | Where-Object { $_ -match $DesiredTier } | Select-Object -First 1
  if ($match) {
    return (($match -split "[\s,|]+")[0]).Trim("`"'*")
  }
  throw "Could not match a model for tier '$DesiredTier' from `kiro-cli chat --list-models`. Pass -Model explicitly. Output:`n$rawModels"
}

if ($ListModels) {
  Invoke-KiroRaw -RunnerInfo $runner -WorkDirWin $RepoPath -CmdArgs @("chat", "--list-models")
  exit $LASTEXITCODE
}

if ([string]::IsNullOrWhiteSpace($Prompt)) {
  Write-Error "Either -Prompt or -PromptFile must be provided (unless -ListModels is set)."
  exit 2
}

$resolvedModel = Resolve-TierModel -DesiredTier $Tier -ExplicitModel $Model -RunnerInfo $runner
$effectiveEffort = if (-not [string]::IsNullOrWhiteSpace($Effort)) {
  $Effort
} elseif ($Tier -eq "opus") {
  "high"
} elseif ($Tier -eq "sonnet") {
  "medium"
} else {
  "low"
}

$cliArgs = @("chat", "--no-interactive", "--trust-workspace", "--model", $resolvedModel, "--effort", $effectiveEffort)
if ($TrustAllTools) { $cliArgs += "--trust-all-tools" }
if ($Resume) { $cliArgs += "--resume" }
if (-not [string]::IsNullOrWhiteSpace($Agent)) { $cliArgs += @("--agent", $Agent) }
if (-not [string]::IsNullOrWhiteSpace($Mode)) { $cliArgs += @("--mode", $Mode) }

$logDir = Join-Path $RepoPath ".kiro\logs"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$logFile = Join-Path $logDir "proxy-$Tier-$stamp.log"

if ($DryRun) {
  Write-Host "[DRY-RUN] Repo:  $RepoPath"
  Write-Host "[DRY-RUN] Tier:  $Tier -> Model: $resolvedModel (effort=$effectiveEffort)"
  Write-Host "[DRY-RUN] Mode:  $(if ($runner) { "$($runner.Mode) ($($runner.Bin))" } else { 'not-installed (preview)' })"
  Write-Host "[DRY-RUN] Cmd:   kiro-cli $($cliArgs -join ' ') <prompt ($( $Prompt.Length ) chars)>"
  Write-Host "[DRY-RUN] Log:   $logFile"
  exit 0
}

New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$header = "=== KIRO PROXY DISPATCH [$stamp] tier=$Tier model=$resolvedModel effort=$effectiveEffort repo=$RepoPath ==="
Set-Content -Path $logFile -Value $header -Encoding UTF8

$tmpPrompt = Join-Path $logDir "run-prompt-$stamp.txt"
$tmpRunner = Join-Path $logDir "run-exec-$stamp.sh"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($tmpPrompt, $Prompt, $utf8NoBom)

try {
  $global:LASTEXITCODE = 0
  if ($runner.Mode -eq "windows") {
    $finalArgs = $cliArgs + @($Prompt)
    Invoke-KiroRaw -RunnerInfo $runner -WorkDirWin $RepoPath -CmdArgs $finalArgs | Tee-Object -FilePath $logFile -Append
    $exitCode = $LASTEXITCODE
  } else {
    $wslDir = (wsl -d Ubuntu -e wslpath -u ($RepoPath -replace "\\", "/")).Trim()
    $wslPromptFile = (wsl -d Ubuntu -e wslpath -u ($tmpPrompt -replace "\\", "/")).Trim()
    $wslRunnerFile = (wsl -d Ubuntu -e wslpath -u ($tmpRunner -replace "\\", "/")).Trim()
    $escapedArgs = ($cliArgs | ForEach-Object { "'" + ($_ -replace "'", "'\''") + "'" }) -join " "
    $shBody = "#!/usr/bin/env bash`nexec '$($runner.Bin)' $escapedArgs `"`$(cat '$wslPromptFile')`"`n"
    [System.IO.File]::WriteAllText($tmpRunner, $shBody, $utf8NoBom)
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
      wsl -d Ubuntu --cd $wslDir -e bash $wslRunnerFile 2>&1 |
        ForEach-Object { $_.ToString() } |
        Tee-Object -FilePath $logFile -Append
      $exitCode = $LASTEXITCODE
    } finally {
      $ErrorActionPreference = $prevEap
    }
  }

  Add-Content -Path $logFile -Value "`n=== EXIT_CODE: $exitCode ===" -Encoding UTF8
  exit $exitCode
} finally {
  if (Test-Path $tmpPrompt) {
    Remove-Item $tmpPrompt -Force -ErrorAction SilentlyContinue
  }
  if (Test-Path $tmpRunner) {
    Remove-Item $tmpRunner -Force -ErrorAction SilentlyContinue
  }
}
