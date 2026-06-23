#requires -Version 5.1
<#
  set-hetzner-s3-secret.ps1

  Securely sets the Hetzner S3 credentials on the existing Kubernetes Secret
  `backup-dr-secrets` (namespace `aivo-system`) used by the pgBackRest backup +
  restore-verify jobs. It PATCHES ONLY the AWS_* keys via a JSON merge patch, so
  the other keys in that secret (BACKUP_BUCKET, KMS_KEY_ID, STAGING_DB_*) are
  left untouched.

  Security properties:
    * You type the secret key directly into this terminal, masked. It is never
      passed as a command-line argument, never echoed, and never sent anywhere
      but the Kubernetes API server over your existing kubectl connection.
    * No secret is written to the repo, to shell history, or to a log.
    * The patch is handed to kubectl via a file in your per-user temp dir
      (private to your Windows account); that file is overwritten and deleted in
      a finally block even if the patch fails.

  Run:  pwsh -File infra/backup/set-hetzner-s3-secret.ps1
        (or right-click > Run with PowerShell, or paste into a PS terminal)
#>
[CmdletBinding()]
param(
  [string] $Namespace = 'aivo-system',
  [string] $Secret    = 'backup-dr-secrets',
  [string] $Region    = 'hel1',
  [string] $Endpoint  = 'hel1.your-objectstorage.com'
)

$ErrorActionPreference = 'Stop'

# --- preflight -------------------------------------------------------------
if (-not (Get-Command kubectl -ErrorAction SilentlyContinue)) {
  throw 'kubectl was not found on PATH. Install it / point it at the Hetzner cluster, then re-run.'
}

$ctx = (kubectl config current-context 2>$null)
if (-not $ctx) { throw 'No active kubectl context. Run `kubectl config use-context <hetzner>` first.' }
Write-Host ''
Write-Host "  kubectl context : $($ctx.Trim())" -ForegroundColor Cyan
Write-Host "  target secret   : $Secret  (namespace: $Namespace)" -ForegroundColor Cyan
Write-Host "  region/endpoint : $Region / $Endpoint" -ForegroundColor Cyan
Write-Host ''
$confirm = Read-Host 'Is this the correct cluster? Type "yes" to continue'
if ($confirm -ne 'yes') { Write-Host 'Aborted — nothing changed.' -ForegroundColor Yellow; return }

# The secret must already exist (it also holds keys we must not wipe).
kubectl --namespace $Namespace get secret $Secret *> $null
if ($LASTEXITCODE -ne 0) {
  throw "Secret '$Secret' not found in namespace '$Namespace'. This script only updates the AWS_* credentials on an existing secret; create the secret (with all its keys) first."
}

# --- collect credentials (typed here, never echoed) ------------------------
$accessKey = (Read-Host 'Hetzner S3 Access Key ID').Trim()
if ([string]::IsNullOrWhiteSpace($accessKey)) { throw 'Access Key ID was empty.' }

$secure = Read-Host 'Hetzner S3 Secret Access Key' -AsSecureString
$bstr   = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try   { $secretKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
if ([string]::IsNullOrWhiteSpace($secretKey)) { throw 'Secret Access Key was empty.' }

# --- build + apply a non-destructive merge patch ---------------------------
# `stringData` lets the API server base64-encode for us; a merge patch updates
# only these keys and preserves every other key already in the secret.
$patch = @{
  stringData = [ordered]@{
    AWS_ACCESS_KEY_ID     = $accessKey
    AWS_SECRET_ACCESS_KEY = $secretKey
    AWS_REGION            = $Region
  }
} | ConvertTo-Json -Compress

$tmp = Join-Path $env:TEMP ('hzs3_{0}.json' -f [guid]::NewGuid())
try {
  [IO.File]::WriteAllText($tmp, $patch, [Text.UTF8Encoding]::new($false))
  kubectl --namespace $Namespace patch secret $Secret --type merge --patch-file $tmp
  if ($LASTEXITCODE -ne 0) { throw 'kubectl patch failed (see message above).' }
}
finally {
  if (Test-Path $tmp) {
    try { [IO.File]::WriteAllText($tmp, ('0' * 8192)) } catch { }
    Remove-Item $tmp -Force -ErrorAction SilentlyContinue
  }
  # Drop plaintext from memory.
  $patch = $null; $secretKey = $null; $accessKey = $null; $secure = $null
  [GC]::Collect()
}

# --- verify (key NAMES only — values are never printed) --------------------
Write-Host ''
Write-Host "Keys now present in $Secret :" -ForegroundColor Green
(kubectl --namespace $Namespace get secret $Secret -o json | ConvertFrom-Json).data.PSObject.Properties.Name | Sort-Object | ForEach-Object { "  - $_" }

Write-Host ''
Write-Host "Credentials updated." -ForegroundColor Green
Write-Host "Reminder: Hetzner is not AWS, so pgBackRest also needs repo1-s3-endpoint=$Endpoint" -ForegroundColor Yellow
Write-Host "(region $Region, uri-style=path). If that isn't already in the pgbackrest config, ask and I'll wire it in." -ForegroundColor Yellow
