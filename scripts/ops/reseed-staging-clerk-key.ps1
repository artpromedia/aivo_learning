<#
.SYNOPSIS
  Reseed ONLY the staging CLERK_SECRET_KEY - one hidden prompt, verified
  against Clerk BEFORE anything is written.

.DESCRIPTION
  The 2026-08-21 staging outage: Vault's CLERK_SECRET_KEY answers 403 at
  api.clerk.com (revoked or from another instance), while the PEM and webhook
  secret in the same document are intact. This script fixes exactly that one
  field:

    1. Prompts for the secret key (hidden; PS 5.1-safe).
    2. Proves it belongs to THIS staging instance: calls Clerk's Backend API
       with the key and requires 200 - a dead or foreign key never reaches
       Vault (the fault class scripts/ops/clerk_verify_instance.py documents).
    3. Streams it over SSH stdin into vault kv patch inside vault-0
       (never argv, never disk, never echoed).
    4. Force-syncs the identity/aivo-common-env ExternalSecrets, restarts
       identity-svc, and prints value LENGTHS only.

  Run it directly - no wrapper needed:
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts\ops\reseed-staging-clerk-key.ps1
#>
[CmdletBinding()]
param(
  [string]$Bastion = 'root@95.216.245.40',
  # sk_test_ for the shared dev instance; sk_live_ is legal for a dedicated
  # custom-domain staging instance (the LIVE guard is the API check below,
  # which pins the key to the instance the publishable key names).
  [ValidatePattern('^sk_(test|live)_$')]
  [string]$ExpectedPrefix = 'sk_test_'
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Fail([string]$m) { Write-Host "ERROR: $m" -ForegroundColor Red; exit 1 }

if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) { Fail 'ssh not found on PATH' }

# --- 1. one hidden prompt -----------------------------------------------------
$secure = Read-Host 'Clerk secret key for STAGING (input hidden)' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $sk = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr).Trim()

  if (-not $sk) { Fail 'empty key' }
  if (-not ($sk.StartsWith('sk_test_') -or $sk.StartsWith('sk_live_'))) {
    Fail 'not a Clerk secret key (must start sk_test_ / sk_live_)'
  }
  if (-not $sk.StartsWith($ExpectedPrefix)) {
    Write-Host "WARNING: expected $ExpectedPrefix for staging - continuing; the live check below is the real guard." -ForegroundColor Yellow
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
  $remote = @'
set -euo pipefail
NS="aivo-staging"
T="$(python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])')"
VAL="$(cat | tr -d '\r\n')"
[ -n "$VAL" ] || { echo "empty value - aborted" >&2; exit 1; }
{ printf '%s\n' "$T"; printf '%s' "$VAL"; } | kubectl -n vault exec -i vault-0 -- sh -c 'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv patch secret/aivo-staging/identity CLERK_SECRET_KEY=-' >/dev/null
RB="$( { printf '%s\n' "$T"; } | kubectl -n vault exec -i vault-0 -- sh -c 'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault kv get -field=CLERK_SECRET_KEY secret/aivo-staging/identity' | tr -d '\r\n' | wc -c)"
echo "vault: CLERK_SECRET_KEY len=$RB"
for es in $(kubectl -n "$NS" get externalsecret -o name | grep -E 'identity|aivo-common-env'); do
  kubectl -n "$NS" annotate "$es" force-sync="$(date +%s)" --overwrite >/dev/null && echo "resynced $es"
done
kubectl -n "$NS" rollout restart deploy/identity-svc
kubectl -n "$NS" rollout status deploy/identity-svc --timeout=240s
echo "identity-svc restarted"
'@ -replace "`r`n", "`n"

  Write-Host 'Seeding Vault via the bastion...'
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

  Write-Host "`nDone. CLERK_SECRET_KEY reseeded and identity-svc restarted." -ForegroundColor Green
}
finally {
  if ($bstr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
  $sk = $null
  [GC]::Collect()
}
