#!/usr/bin/env bash
# =============================================================================
# restore-vault-doc-from-secret.sh — rebuild a Vault doc from a k8s secret
# -----------------------------------------------------------------------------
# The aivo-staging Vault tree is missing, but the values it used to hold are
# still materialized in the cluster secret aivo-staging/comms-svc-external
# (created by ESO before the docs disappeared). This script copies those
# key/values back into Vault so the ESO sync can go green again.
#
# Values flow kubectl -> python -> vault via pipes; nothing is echoed or
# written to disk. Only field NAMES are printed. Refuses to overwrite an
# existing Vault doc. Run on the bastion (needs kubectl + vault + python3).
#
# Usage:
#   VAULT_ADDR=... bash restore-vault-doc-from-secret.sh
# =============================================================================
set -euo pipefail

DOC="secret/${3:?usage: restore-vault-doc-from-secret.sh <ns> <k8s-secret> <vault-doc-rel>}"
K8S_NS="${1}"
K8S_SECRET="${2}"

: "${VAULT_ADDR:?VAULT_ADDR is required}"
if [ -z "${VAULT_TOKEN:-}" ]; then
  [ -t 0 ] || {
    echo "ERROR: VAULT_TOKEN not set and no TTY" >&2
    exit 1
  }
  printf 'Vault token (input hidden): '
  IFS= read -rs VAULT_TOKEN
  printf '\n'
  [ -n "${VAULT_TOKEN}" ] || {
    echo "ERROR: empty token" >&2
    exit 1
  }
  export VAULT_TOKEN
fi
for bin in vault kubectl python3; do
  command -v "${bin}" >/dev/null || {
    echo "ERROR: ${bin} not found" >&2
    exit 1
  }
done

if ! vault token lookup >/dev/null 2>&1; then
  echo "ERROR: Vault rejected this token (invalid/expired on ${VAULT_ADDR})." >&2
  echo "Note: Vault appears re-initialized ~2026-07-18; pre-reset tokens are void." >&2
  exit 1
fi

if vault kv get "${DOC}" >/dev/null 2>&1; then
  echo "ABORT: ${DOC} already exists in Vault; refusing to overwrite." >&2
  echo "Use vault-seed-paths.sh or set-sendgrid-key.sh to modify fields." >&2
  exit 1
fi

echo "Restoring ${DOC} from k8s secret ${K8S_NS}/${K8S_SECRET}..."
FIELDS="$(kubectl -n "${K8S_NS}" get secret "${K8S_SECRET}" -o json |
  python3 -c "
import base64, json, sys
data = json.load(sys.stdin)['data']
print('\n'.join(sorted(data.keys())))
")"
COUNT="$(printf '%s\n' "${FIELDS}" | wc -l | tr -d ' ')"
echo "Fields to restore (${COUNT}):"
printf '%s\n' "${FIELDS}" | sed 's/^/  - /'
printf 'Write these to %s? [y/N] ' "${DOC}"
IFS= read -r REPLY
[ "${REPLY}" = "y" ] || {
  echo "Cancelled."
  exit 1
}

kubectl -n "${K8S_NS}" get secret "${K8S_SECRET}" -o json |
  python3 -c "
import base64, json, sys
data = json.load(sys.stdin)['data']
print(json.dumps({k: base64.b64decode(v).decode() for k, v in data.items()}))
" | vault kv put "${DOC}" - >/dev/null

WROTE="$(vault kv get -format=json "${DOC}" |
  python3 -c "import json,sys; print(len(json.load(sys.stdin)['data']['data']))")"
echo "OK: ${DOC} written with ${WROTE} fields."

echo
echo "Fields the ESO expects but the restored doc lacks:"
ES_NAME="${K8S_SECRET%-external}"
MISSING="$(kubectl -n "${K8S_NS}" get externalsecret "${ES_NAME}" \
  -o jsonpath='{range .spec.data[*]}{.remoteRef.property}{"\n"}{end}' | sort -u |
  grep -vxF -f <(printf '%s\n' "${FIELDS}") || true)"
if [ -n "${MISSING}" ]; then
  printf '%s\n' "${MISSING}" | sed 's/^/  - /'
  echo "Add them with vault kv patch or vault-seed-paths.sh."
else
  echo "  (none — sync should go green on next refresh)"
fi
