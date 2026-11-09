<#
.SYNOPSIS
  Securely install a new Cloudflare origin TLS certificate into the cluster.

.DESCRIPTION
  Prompts for local paths to the origin certificate PEM and its private key
  PEM. Both are streamed over SSH stdin into a bash helper that:
    1. verifies the key matches the certificate (pubkey comparison),
    2. shows expiry + SAN coverage vs the platform host inventory,
    3. updates the cloudflare-origin-tls secret in every namespace that has
       one (kubectl apply via stdin - no temp files, nothing in argv),
    4. verifies the live ingress now serves the new certificate.

  The private key never appears in a command line, shell history, or any log
  on either machine. Output is limited to SANs, dates and fingerprints.

.EXAMPLE
  .\install-origin-tls.ps1 -CertPath C:\certs\origin.pem -KeyPath C:\certs\origin-key.pem
#>
[CmdletBinding()]
param(
  [string]$CertPath,
  [string]$KeyPath,
  [string]$Bastion = 'root@95.216.245.40',
  # Override auto-discovery, e.g. -Namespaces aivo-prod,aivo
  [string[]]$Namespaces = @()
)

$ErrorActionPreference = 'Stop'
$helperPath = '/root/.aivo-tls-install.sh'

function Invoke-SshStdin([string]$remoteCmd, [string]$stdin) {
  $psi = [System.Diagnostics.ProcessStartInfo]::new()
  $psi.FileName = 'ssh'
  $psi.Arguments = "$Bastion $remoteCmd"
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.UseShellExecute = $false
  $p = [System.Diagnostics.Process]::Start($psi)
  $p.StandardInput.Write($stdin)
  $p.StandardInput.Close()
  $out = $p.StandardOutput.ReadToEnd()
  $err = $p.StandardError.ReadToEnd()
  $p.WaitForExit()
  if ($out) { Write-Host $out.TrimEnd() }
  if ($p.ExitCode -ne 0) { throw "remote step failed (exit $($p.ExitCode)): $err" }
}

# ---------------------------------------------------------------- helper ----
# No secrets inside. Reads cert+key from stdin, split by a marker line.
$helper = @'
#!/usr/bin/env bash
set -euo pipefail
cmd="${1:?install|verify|cleanup}"; shift || true
case "$cmd" in
  install)
    # stdin: cert PEM, marker line, key PEM
    payload=$(cat | tr -d '\r')
    cert="${payload%%__AIVO_TLS_SPLIT__*}"
    key="${payload#*__AIVO_TLS_SPLIT__}"
    [ -n "$cert" ] && [ -n "$key" ] || { echo "ERROR: empty cert or key" >&2; exit 1; }

    certpub=$(printf '%s' "$cert" | openssl x509 -noout -pubkey 2>/dev/null | openssl sha256)
    keypub=$(printf '%s' "$key" | openssl pkey -pubout 2>/dev/null | openssl sha256)
    [ -n "$certpub" ] && [ "$certpub" = "$keypub" ] \
      || { echo "ERROR: private key does NOT match certificate - aborted" >&2; exit 1; }
    echo "  key/cert pubkey match: OK"

    end=$(printf '%s' "$cert" | openssl x509 -noout -enddate | cut -d= -f2)
    end_epoch=$(date -d "$end" +%s); now=$(date +%s)
    days=$(( (end_epoch - now) / 86400 ))
    [ "$days" -gt 0 ] || { echo "ERROR: certificate already expired ($end)" >&2; exit 1; }
    echo "  expires: $end ($days days)"
    echo "  fingerprint: $(printf '%s' "$cert" | openssl x509 -noout -fingerprint -sha256 | cut -d= -f2)"

    sans=$(printf '%s' "$cert" | openssl x509 -noout -ext subjectAltName 2>/dev/null | tr ',' '\n' | grep -o 'DNS:[^ ]*' | sed 's/DNS://' | sort)
    echo "  SANs:"; echo "$sans" | sed 's/^/    /'
    echo "  coverage vs host inventory:"
    for h in aivolearning.com www.aivolearning.com app.aivolearning.com api.aivolearning.com \
             help.aivolearning.com status.aivolearning.com admin.aivolearning.com \
             teacher.aivolearning.com parent.aivolearning.com district.aivolearning.com \
             author.aivolearning.com creator.aivolearning.com docs.aivolearning.com ws.aivolearning.com; do
      base="${h#*.}"
      if echo "$sans" | grep -qx "$h" || echo "$sans" | grep -qx "\*.$base" || { [ "$h" = "$base" ] && echo "$sans" | grep -qx "$base"; }; then
        echo "    OK      $h"
      else
        echo "    MISSING $h"
      fi
    done

    shift_ns="$*"
    if [ -z "$shift_ns" ]; then
      shift_ns=$(kubectl get secret -A --field-selector metadata.name=cloudflare-origin-tls \
        -o jsonpath='{range .items[*]}{.metadata.namespace}{" "}{end}')
    fi
    [ -n "$shift_ns" ] || { echo "ERROR: no cloudflare-origin-tls secret found anywhere" >&2; exit 1; }
    echo "  target namespaces: $shift_ns"

    for ns in $shift_ns; do
      printf '%s' "$payload" | AIVO_TLS_NS="$ns" python3 -c "
import base64, json, os, sys
payload = sys.stdin.read()
cert, key = payload.split(\"__AIVO_TLS_SPLIT__\")
print(json.dumps({
    \"apiVersion\": \"v1\", \"kind\": \"Secret\", \"type\": \"kubernetes.io/tls\",
    \"metadata\": {\"name\": \"cloudflare-origin-tls\", \"namespace\": os.environ[\"AIVO_TLS_NS\"]},
    \"data\": {
        \"tls.crt\": base64.b64encode(cert.strip().encode() + b\"\n\").decode(),
        \"tls.key\": base64.b64encode(key.strip().encode() + b\"\n\").decode(),
    },
}))" | kubectl apply -f - >/dev/null
      echo "  applied: $ns/cloudflare-origin-tls"
    done
    ;;
  verify)
    sleep 8  # ingress-nginx watches secrets; give it a beat
    for h in app.aivolearning.com aivolearning.com help.aivolearning.com; do
      got=$(echo | timeout 10 openssl s_client -connect 10.0.0.2:443 -servername "$h" 2>/dev/null \
        | openssl x509 -noout -enddate -subject 2>/dev/null | tr '\n' ' ')
      echo "  $h -> ${got:-no cert served}"
    done
    echo "  controller warnings (fresh):"
    # grep -c exits 1 on zero matches - zero is the success case here.
    kubectl -n ingress-nginx logs deploy/ingress-nginx-controller --since=30s 2>/dev/null \
      | { grep -c "expired" || true; } | sed 's/^/    expired-cert warnings in last 30s: /'
    ;;
  cleanup)
    rm -f /root/.aivo-tls-install.sh; echo "helper removed"
    ;;
esac
'@ -replace "`r", ""

# ---------------------------------------------------------------- input -----
if (-not $CertPath) { $CertPath = Read-Host 'Path to origin certificate PEM (or combined cert+key file)' }
if (-not (Test-Path $CertPath)) { throw "not found: $CertPath" }
$certRaw = (Get-Content -Raw $CertPath) -replace "`r", ""

$keyRegex = '-----BEGIN (RSA |EC |ENCRYPTED )?PRIVATE KEY-----[\s\S]*?-----END (RSA |EC |ENCRYPTED )?PRIVATE KEY-----'
$certRegex = '-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----'

if ($certRaw -match $keyRegex -and $certRaw -match $certRegex) {
  # Combined file: split it - no second file needed.
  Write-Host 'Combined PEM detected: extracting certificate and key from the same file.'
  $key = [regex]::Match($certRaw, $keyRegex).Value
  $cert = ([regex]::Matches($certRaw, $certRegex) | ForEach-Object { $_.Value }) -join "`n"
} else {
  if (-not $KeyPath) { $KeyPath = Read-Host 'Path to origin private key PEM' }
  if (-not (Test-Path $KeyPath)) { throw "not found: $KeyPath" }
  $cert = $certRaw
  $key = (Get-Content -Raw $KeyPath) -replace "`r", ""
}

if ($cert -notmatch '-----BEGIN CERTIFICATE-----') { throw 'no CERTIFICATE block found' }
if ($key -notmatch '-----BEGIN (RSA |EC |ENCRYPTED )?PRIVATE KEY-----') { throw 'no PRIVATE KEY block found' }
if ($key -match 'ENCRYPTED') { throw 'key is passphrase-protected - decrypt it first (openssl pkey -in key.pem -out plain.pem)' }

Write-Host "`nInstalling origin certificate (key travels via SSH stdin only)" -ForegroundColor Cyan

# ----------------------------------------------------------------- run ------
try {
  Invoke-SshStdin "cat > $helperPath && chmod 700 $helperPath" $helper
  $payload = $cert.TrimEnd() + "`n__AIVO_TLS_SPLIT__" + $key.TrimEnd() + "`n"
  Invoke-SshStdin "bash $helperPath install $($Namespaces -join ' ')" $payload
  Write-Host "`nVerifying what the ingress now serves:"
  Invoke-SshStdin "bash $helperPath verify" ''
}
finally {
  try { Invoke-SshStdin "bash $helperPath cleanup" '' } catch { }
  $key = $null; $payload = $null
  [GC]::Collect()
}

Write-Host "`nDone. Cloudflare zone must remain on Full (strict) only if this cert chain is the Cloudflare Origin CA." -ForegroundColor Green
