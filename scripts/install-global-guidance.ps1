param(
  [string]$CodexHome = (Join-Path $HOME ".codex")
)

$ErrorActionPreference = "Stop"
$repositoryRoot = Split-Path -Parent $PSScriptRoot
$source = Join-Path $repositoryRoot "docs\AGENTS.web-search.md"
$targetDirectory = $CodexHome
$target = Join-Path $targetDirectory "AGENTS.md"

if (-not (Test-Path -LiteralPath $source)) {
  throw "Guidance template not found: $source"
}

$beginMarker = "<!-- search-channels:begin -->"
$endMarker = "<!-- search-channels:end -->"
$snippet = (Get-Content -Raw -LiteralPath $source).TrimEnd()
$existing = if (Test-Path -LiteralPath $target) {
  [string](Get-Content -Raw -LiteralPath $target)
} else {
  ""
}

if (-not (Test-Path -LiteralPath $targetDirectory)) {
  New-Item -ItemType Directory -Path $targetDirectory | Out-Null
}

if ($existing.Contains($beginMarker) -and $existing.Contains($endMarker)) {
  $pattern = [regex]::Escape($beginMarker) + "[\s\S]*?" + [regex]::Escape($endMarker)
  $updated = [regex]::Replace($existing, $pattern, $snippet)
} elseif ($existing.Trim().Length -eq 0) {
  $updated = "$snippet`r`n"
} else {
  $updated = "$($existing.TrimEnd())`r`n`r`n$snippet`r`n"
}

if ($updated -eq $existing) {
  Write-Host "Search Channels guidance is already current in $target"
  exit 0
}

if (Test-Path -LiteralPath $target) {
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $backup = "$target.backup-$stamp"
  Copy-Item -LiteralPath $target -Destination $backup
  Write-Host "Backup created: $backup"
}

Set-Content -LiteralPath $target -Value $updated -Encoding utf8NoBOM
Write-Host "Installed Search Channels guidance in $target"
Write-Host "Start a new Codex session for the global guidance to take effect."
