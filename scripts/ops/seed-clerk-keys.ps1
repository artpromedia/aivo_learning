<#
.SYNOPSIS
  Securely seed Clerk credentials into Vault for staging or production.

.DESCRIPTION
  Prompts for the Clerk secret key, webhook signing secret (hidden input) and
  the JWT public key PEM file. Values are streamed over SSH stdin into
  `vault kv patch` (field=-) inside the vault-0 pod, so secrets never appear
  in command lines, shell history, or files on any host.

  After seeding: forces ExternalSecret resync, rolling-restarts identity-svc,
  and verifies presence by printing value LENGTHS only.

  AUTH_PROVIDER is NOT changed by this script - seeding is inert until the
  Helm flip.

.EXAMPLE
  .\seed-clerk-keys.ps1 -Environment staging
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory)]
  [ValidateSet('staging', 'production')]
  [string]$Environment,

  [string]$Bastion = 'root@95.216.245.40'
)

$ErrorActionPreference = 'Stop'

$ns = @{ staging = 'aivo-staging'; production = 'aivo-prod' }[$Environment]
$expectedSkPrefix = @{ staging = 'sk_test_'; production = 'sk_live_' }[$Environment]
$helperPath = '/root/.aivo-clerk-seed.sh'

function ConvertFrom-Secure([securestring]$s) {
  [System.Net.NetworkCredential]::new('', $s).Password
}

function ConvertFrom-Base64Url([string]$s) {
  $s = $s.Replace('-', '+').Replace('_', '/')
  switch ($s.Length % 4) { 2 { $s += '==' } 3 { $s += '=' } }
  [Convert]::FromBase64String($s)
}

# Minimal DER builders - PS 5.1 / .NET Framework has no ExportSubjectPublicKeyInfo.
function New-DerLen([int]$n) {
  if ($n -lt 0x80) { return ,[byte]$n }
  $b = @(); $v = $n
  while ($v -gt 0) { $b = ,[byte]($v -band 0xFF) + $b; $v = $v -shr 8 }
  return ,[byte](0x80 -bor $b.Count) + $b
}
function New-DerNode([byte]$tag, [byte[]]$content) {
  ,$tag + (New-DerLen $content.Length) + $content
}
function New-DerInt([byte[]]$b) {
  $i = 0; while ($i -lt ($b.Length - 1) -and $b[$i] -eq 0) { $i++ }
  $b = $b[$i..($b.Length - 1)]
  if ($b[0] -ge 0x80) { $b = ,[byte]0 + $b }
  New-DerNode 0x02 $b
}

function ConvertTo-PemFromJwk([string]$json) {
  $jwks = $json | ConvertFrom-Json
  $key = if ($jwks.PSObject.Properties['keys']) {
    $jwks.keys | Where-Object { $_.kty -eq 'RSA' -and (-not $_.use -or $_.use -eq 'sig') } | Select-Object -First 1
  } else { $jwks }
  if (-not $key -or $key.kty -ne 'RSA') { throw 'No RSA signing key found in JWKS.' }
  $rsaSeq = New-DerNode 0x30 ((New-DerInt (ConvertFrom-Base64Url $key.n)) + (New-DerInt (ConvertFrom-Base64Url $key.e)))
  $algId = [byte[]](0x30, 0x0D, 0x06, 0x09, 0x2A, 0x86, 0x48, 0x86, 0xF7, 0x0D, 0x01, 0x01, 0x01, 0x05, 0x00)
  $spki = New-DerNode 0x30 ($algId + (New-DerNode 0x03 (,[byte]0 + $rsaSeq)))
  $b64 = [Convert]::ToBase64String($spki)
  $lines = for ($i = 0; $i -lt $b64.Length; $i += 64) { $b64.Substring($i, [Math]::Min(64, $b64.Length - $i)) }
  "-----BEGIN PUBLIC KEY-----`n" + ($lines -join "`n") + "`n-----END PUBLIC KEY-----`n"
}

function Get-JwtPublicKeyPem([string]$source) {
  $raw = if ($source -match '^https://') {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    (Invoke-WebRequest -Uri $source -UseBasicParsing).Content
  } else {
    if (-not (Test-Path $source)) { throw "File not found: $source" }
    Get-Content -Raw $source
  }
  if ($raw -match '-----BEGIN (RSA )?PUBLIC KEY-----') { return $raw }
  if ($raw.TrimStart().StartsWith('{')) { return ConvertTo-PemFromJwk $raw }
  throw 'Source is neither a public-key PEM nor a JWKS JSON document.'
}

function Invoke-SshStdin([string]$remoteCmd, [string]$stdin) {
  $psi = [System.Diagnostics.ProcessStartInfo]::new()
  $psi.FileName = 'ssh'
  $psi.Arguments = "$Bastion $remoteCmd"
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.UseShellExecute = $false
  $p = [System.Diagnostics.Process]::Start($psi)
  $p.StandardInput.Write($stdin)   # no trailing newline added
  $p.StandardInput.Close()
  $out = $p.StandardOutput.ReadToEnd()
  $err = $p.StandardError.ReadToEnd()
  $p.WaitForExit()
  if ($out) { Write-Host $out.TrimEnd() }
  if ($p.ExitCode -ne 0) { throw "remote command failed (exit $($p.ExitCode)): $err" }
}

# ---------------------------------------------------------------- helper ----
# Uploaded once per run; contains NO secrets. Token + value travel via stdin:
# line 1 = vault token, remainder = value, so neither reaches any argv.
$helper = @'
#!/usr/bin/env bash
set -euo pipefail
cmd="${1:?seed|finalize|cleanup}"; shift
tok() { python3 -c 'import json;print(json.load(open("/root/vault-init.json"))["root_token"])'; }
vexec() {
  kubectl -n vault exec -i vault-0 -- sh -c 'read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; exec vault "$@"' sh "$@"
}
case "$cmd" in
  seed)
    ns="${1:?ns}"; key="${2:?key}"
    val=$(cat | tr -d '\r')
    [ -n "$val" ] || { echo "ERROR: empty value for $key - aborted" >&2; exit 1; }
    { printf '%s\n' "$(tok)"; printf '%s' "$val"; } \
      | vexec kv patch "secret/$ns/identity" "$key=-" >/dev/null
    echo "  seeded $key (len ${#val})"
    ;;
  finalize)
    ns="${1:?ns}"
    echo "--- vault (lengths) ---"
    printf '%s\n' "$(tok)" | vexec kv get -format=json "secret/$ns/identity" | python3 -c '
import json,sys
d=json.load(sys.stdin)["data"]["data"]
for k in sorted(d):
    if "CLERK" in k: print(f"  {k}: len={len(str(d[k]))}")'
    echo "--- forcing ExternalSecret resync ---"
    # aivo-common-env also extracts the identity vault path and wins envFrom
    # precedence, so it MUST resync before the rollout or pods keep stale values.
    for es in $(kubectl -n "$ns" get externalsecret -o name | grep -E 'identity|aivo-common-env'); do
      kubectl -n "$ns" annotate "$es" force-sync="$(date +%s)" --overwrite >/dev/null
      echo "  resynced $es"
    done
    sleep 10
    echo "--- k8s secrets (lengths) ---"
    for s in identity-svc-secrets identity-svc-external aivo-common-env; do
      kubectl -n "$ns" get secret "$s" -o json 2>/dev/null | python3 -c '
import json,sys,base64
d=json.load(sys.stdin)
print(" ", d["metadata"]["name"])
for k,v in sorted(d.get("data",{}).items()):
    if "CLERK" in k: print(f"    {k}: len={len(base64.b64decode(v))}")'
    done
    echo "--- rolling restart identity-svc ---"
    kubectl -n "$ns" rollout restart deploy/identity-svc
    kubectl -n "$ns" rollout status deploy/identity-svc --timeout=240s
    echo "--- pod env (lengths) ---"
    kubectl -n "$ns" exec deploy/identity-svc -- sh -c 'env | grep "^CLERK\|^AUTH_PROVIDER"' \
      | awk -F= '{ if ($1 ~ /KEY|SECRET/) print "  "$1": len="length($2); else print "  "$0 }'
    ;;
  cleanup)
    rm -f /root/.aivo-clerk-seed.sh
    echo "helper removed"
    ;;
esac
'@ -replace "`r", ""

# ---------------------------------------------------------------- prompts ---
Write-Host "Seeding Clerk credentials for '$Environment' (vault: secret/$ns/identity)" -ForegroundColor Cyan
Write-Host "Input is hidden and is sent only over SSH stdin -> Vault stdin.`n"

$skPlain = ConvertFrom-Secure (Read-Host "Clerk secret key ($expectedSkPrefix...)" -AsSecureString)
if (-not $skPlain.StartsWith($expectedSkPrefix)) {
  throw "Secret key does not start with '$expectedSkPrefix' - wrong key for $Environment. Aborted."
}

$whPlain = ConvertFrom-Secure (Read-Host 'Clerk webhook signing secret (whsec_...)' -AsSecureString)
if (-not $whPlain.StartsWith('whsec_')) {
  throw "Webhook secret does not start with 'whsec_'. Aborted."
}

$pemSource = Read-Host 'Clerk JWT public key: PEM file path OR https JWKS/PEM URL'
$pem = Get-JwtPublicKeyPem $pemSource.Trim()
if ($pem -notmatch '-----BEGIN (RSA )?PUBLIC KEY-----') {
  throw 'Resolved key is not a public-key PEM. Aborted.'
}

# ----------------------------------------------------------------- run ------
try {
  Write-Host "`nUploading helper (contains no secrets)..."
  Invoke-SshStdin "cat > $helperPath && chmod 700 $helperPath" $helper

  Write-Host 'Seeding Vault:'
  Invoke-SshStdin "bash $helperPath seed $ns CLERK_SECRET_KEY" $skPlain
  Invoke-SshStdin "bash $helperPath seed $ns CLERK_WEBHOOK_SIGNING_SECRET" $whPlain
  Invoke-SshStdin "bash $helperPath seed $ns CLERK_JWT_KEY" $pem

  Write-Host "`nFinalizing (resync + restart + verify):"
  Invoke-SshStdin "bash $helperPath finalize $ns" ''
}
finally {
  try { Invoke-SshStdin "bash $helperPath cleanup" '' } catch { }
  $skPlain = $null; $whPlain = $null; $pem = $null
  [GC]::Collect()
}

Write-Host "`nDone. AUTH_PROVIDER is still 'legacy' - credentials are seeded but inert until the flip." -ForegroundColor Green
