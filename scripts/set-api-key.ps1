param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("exa", "exa-service", "keenable")]
  [string]$Channel
)

$envName = switch ($Channel) {
  "exa" { "EXA_API_KEY" }
  "exa-service" { "EXA_SERVICE_KEY" }
  "keenable" { "KEENABLE_API_KEY" }
}

$secureValue = Read-Host "Enter $envName (input is hidden)" -AsSecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureValue)
try {
  $plainValue = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  [Environment]::SetEnvironmentVariable($envName, $plainValue, "User")
  Write-Host "Configured $envName for the current Windows user."
  Write-Host "Restart Codex completely so the plugin MCP process receives the new environment."
} finally {
  [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  $plainValue = $null
}
