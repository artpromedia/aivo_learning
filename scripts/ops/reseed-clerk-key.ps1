<#
.SYNOPSIS
  Reseed ONLY an environment's CLERK_SECRET_KEY - one hidden prompt, verified
  against Clerk BEFORE anything is written. Staging and production.

.DESCRIPTION
  The 2026-08-21 outage class: Vault's CLERK_SECRET_KEY answers 401/403 at
  api.clerk.com (revoked or from another instance) while the PEM and webhook
  secret in the same document are intact - and because session-token
  verification is networkless, sign-in screens keep working while every
  unlinked adult's exchange dies (docs/auth/clerk-exchange-triage.md SS3).
  This script fixes exactly that one field:

    1. Prompts for the secret key (hidden; PS 5.1-safe).
    2. Proves it belongs to a live instance: calls Clerk's Backend API with
       the key and requires 200 - a dead or foreign key never reaches Vault
       (the fault class scripts/ops/clerk_verify_instance.py documents).
    3. Streams it over SSH stdin into vault kv patch inside vault-0
       (never argv, never disk, never echoed).
    4. Force-syncs the identity/aivo-common-env ExternalSecrets, restarts
       identity-svc, and prints value LENGTHS only.

  Environments:
    staging     namespace aivo-staging, Vault path secret/aivo-staging/identity,
                default bastion baked in.
    production  namespace aivo-prod, Vault path secret/aivo-prod/identity,
                -Bastion is REQUIRED (no production infrastructure default is
                guessed here), the key MUST be sk_live_, and you must type the
                environment name to proceed.

  Prefer Actions -> "Seed Clerk secrets to Vault" (mode: seed) when GitHub is
  reachable - it verifies the full key set, not just this field. This script
  is the break-glass path for when Actions is unavailable or only the secret
  key must move.

  Run it directly - no wrapper needed:
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\ops\reseed-clerk-key.ps1
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\ops\reseed-clerk-key.ps1 -Environment production -Bastion root@<prod-bastion>
#>
[CmdletBinding()]
param(
  [ValidateSet('staging', 'production')]
  [string]$Environment = 'staging',
  # Staging keeps its known bastion as a convenience; production has NO
  # default on purpose - passing the wrong cluster's bastion would reseed the
  # wrong Vault, so the operator must name it.
  [string]$Bastion = '',
  # Override only if the cluster's Vault runs outside the `vault` namespace.
  [string]$VaultNamespace = 'vault'
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Fail([string]$m) { Write-Host "ERROR: $m" -ForegroundColor Red; exit 1 }

if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) { Fail 'ssh not found on PATH' }

# --- environment wiring -------------------------------------------------------
$envConfig = @{
  staging    = @{
    Namespace      = 'aivo-staging'
    VaultPath      = 'secret/aivo-staging/identity'
    DefaultBastion = 'root@95.216.245.40'
    # sk_test_ for the shared dev instance; sk_live_ is legal for a dedicated
    # custom-domain staging instance (the LIVE guard is the API check below).
    RequiredPrefix = ''
    ExpectedPrefix = 'sk_test_'
  }
  production = @{
    Namespace      = 'aivo-prod'
    VaultPath      = 'secret/aivo-prod/identity'
    DefaultBastion = ''
    # Production never runs on a test key (identity-svc refuses it at boot).
    RequiredPrefix = 'sk_live_'
    ExpectedPrefix = 'sk_live_'
  }
}[$Environment]

if (-not $Bastion) { $Bastion = $envConfig.DefaultBastion }
if (-not $Bastion) {
  Fail "-Bastion is required for $Environment (no production infrastructure default is baked into this script)."
}

if ($Environment -eq 'production') {
  Write-Host "You are about to reseed CLERK_SECRET_KEY in PRODUCTION Vault ($($envConfig.VaultPath)) via $Bastion." -ForegroundColor Yellow
  $confirm = Read-Host "Type 'production' to continue"
  if ($confirm -ne 'production') { Fail 'confirmation mismatch - nothing was done' }
}

# --- 1. one hidden prompt -----------------------------------------------------
$secure = Read-Host "Clerk secret key for $($Environment.ToUpper()) (input hidden)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $sk = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr).Trim()

  if (-not $sk) { Fail 'empty key' }
  if (-not ($sk.StartsWith('sk_test_') -or $sk.StartsWith('sk_live_'))) {
    Fail 'not a Clerk secret key (must start sk_test_ / sk_live_)'
  }
  if ($envConfig.RequiredPrefix -and -not $sk.StartsWith($envConfig.RequiredPrefix)) {
    Fail "$Environment requires a $($envConfig.RequiredPrefix) key. NOTHING was written."
  }
  if (-not $sk.StartsWith($envConfig.ExpectedPrefix)) {
    Write-Host "WARNING: expected $($envConfig.ExpectedPrefix) for $Environment - continuing; the live check below is the real guard." -ForegroundColor Yellow
  }

  # --- 2. prove the key works BEFORE writing ----------------------------------
  Write-Host 'Verifying the key against api.clerk.com (nothing written yet)...'
  try {
    $resp = Invoke-RestMethod -Method Get -Uri 'https://api.clerk.com/v1/jwks' `
      -Headers @{ Authorization = "Bearer $sk" } -TimeoutSec 30
  }
  catch {
    $code = ''
    if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    Fail ("Clerk rejected the key{0} - it is revoked, mistyped, or from another instance. NOTHING was written." -f $(if ($code) { " (HTTP $code)" } else { '' }))
  }
  $kidCount = @($resp.keys).Count
  if ($kidCount -lt 1) { Fail 'Clerk answered but returned no JWKS keys - wrong key type. NOTHING was written.' }
  Write-Host "Key verified: Backend API answered with $kidCount JWKS key(s)." -ForegroundColor Green

  # --- 3. seed via SSH stdin ----------------------------------------------------
  # Remote reads line 1 = value from stdin; vault token comes from the
  # bastion-local init file inside the remote script, never from here.
  $remote = @"
set -euo pipefail
NS="$($envConfig.Namespace)"
VAULT_NS="$VaultNamespace"
VAULT_PATH="$($envConfig.VaultPath)"
"@ + @'

T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
VAL="$(cat | tr -d '\r\n')"
[ -n "$VAL" ] || { echo "empty value - aborted" >&2; exit 1; }
{ printf '%s\n' "$T"; printf '%s' "$VAL"; } | kubectl -n "$VAULT_NS" exec -i vault-0 -- sh -c "read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv patch $VAULT_PATH CLERK_SECRET_KEY=-" >/dev/null
RB="$( { printf '%s\n' "$T"; } | kubectl -n "$VAULT_NS" exec -i vault-0 -- sh -c "read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv get -field=CLERK_SECRET_KEY $VAULT_PATH" | tr -d '\r\n' | wc -c)"
echo "vault: CLERK_SECRET_KEY len=$RB"
for es in $(kubectl -n "$NS" get externalsecret -o name | grep -E 'identity|aivo-common-env'); do
  kubectl -n "$NS" annotate "$es" force-sync="$(date +%s)" --overwrite >/dev/null && echo "resynced $es"
done
kubectl -n "$NS" rollout restart deploy/identity-svc
kubectl -n "$NS" rollout status deploy/identity-svc --timeout=240s
echo "identity-svc restarted"
'@ -replace "`r`n", "`n"

  Write-Host "Seeding $Environment Vault via the bastion..."
  # Two hops, no secrets in either's argv: (1) upload the helper (no secrets in
  # it), (2) run it with the key as its ENTIRE stdin. Never `bash -s` with the
  # value first - bash would execute the key as a command line.
  function Invoke-Ssh([string]$remoteCmd, [string]$stdin) {
    $psi = [Diagnostics.ProcessStartInfo]::new()
    $psi.FileName = 'ssh'
    $psi.Arguments = "$Bastion $remoteCmd"
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.UseShellExecute = $false
    $p = [Diagnostics.Process]::Start($psi)
    $p.StandardInput.Write($stdin)
    $p.StandardInput.Close()
    $script:sshOut = $p.StandardOutput.ReadToEnd()
    $script:sshErr = $p.StandardError.ReadToEnd()
    $p.WaitForExit()
    if ($script:sshOut) { Write-Host $script:sshOut.TrimEnd() }
    if ($p.ExitCode -ne 0) { Fail "remote step failed (exit $($p.ExitCode)): $($script:sshErr.Trim())" }
  }

  try {
    Invoke-Ssh 'cat > /root/.aivo-reseed.sh && chmod 700 /root/.aivo-reseed.sh && echo helper-uploaded' $remote
    Invoke-Ssh 'bash /root/.aivo-reseed.sh' $sk
  }
  finally {
    try { Invoke-Ssh 'rm -f /root/.aivo-reseed.sh && echo helper-removed' '' } catch { }
  }

  Write-Host "`nDone. CLERK_SECRET_KEY reseeded and identity-svc restarted in $Environment." -ForegroundColor Green
  Write-Host 'Verify: a fresh sign-in completes, and clerk_exchange_failure_total{reason="clerk_api_error"} stops increasing.'
}
finally {
  if ($bstr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
  $sk = $null
  [GC]::Collect()
}
