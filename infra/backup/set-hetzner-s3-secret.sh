#!/usr/bin/env bash
#
# set-hetzner-s3-secret.sh  (idempotent)
#
# Run on a K3s control-plane node (kubectl authed via /etc/rancher/k3s/k3s.yaml).
# Reconciles the Secret `backup-dr-secrets` (namespace aivo-system) to the full
# Hetzner Object Storage backup config for pgBackRest. Safe to run repeatedly.
#
#   * Creates the secret (+ namespace) if missing.
#   * ALWAYS ensures the Hetzner config keys: S3 endpoint (hel1), region,
#     path-style URIs, bucket mirror, and client-side cipher type (aes-256-cbc).
#   * Generates the encryption passphrase ONLY if absent (never overwrites it —
#     changing it would make existing backups unreadable).
#   * Prompts for the S3 credentials ONLY if they aren't already set.
#
# pgBackRest reads PGBACKREST_REPO1_* env vars, which override the image's baked
# pgbackrest.conf at runtime — so this configures Hetzner without an image rebuild.
#
# Security: secrets typed with `read -s` (masked, never argv/echoed); the patch is
# written to a 0600 temp file shred-deleted on exit.
#
# Usage:  bash set-hetzner-s3-secret.sh
#
set -euo pipefail

NS="${NS:-aivo-system}"
SECRET="${SECRET:-backup-dr-secrets}"
REGION="${REGION:-hel1}"
ENDPOINT="${ENDPOINT:-hel1.your-objectstorage.com}"
URI_STYLE="${URI_STYLE:-path}"          # set URI_STYLE=host if Hetzner rejects path-style
CIPHER_TYPE="aes-256-cbc"

export KUBECONFIG="${KUBECONFIG:-/etc/rancher/k3s/k3s.yaml}"
if command -v kubectl >/dev/null 2>&1; then KUBECTL=(kubectl); else KUBECTL=(k3s kubectl); fi
command -v python3 >/dev/null 2>&1 || { echo "ERROR: python3 is required on this node." >&2; exit 1; }

gen()    { python3 -c 'import secrets;print(secrets.token_urlsafe(36))'; }
b64key() { "${KUBECTL[@]}" -n "$NS" get secret "$SECRET" -o "jsonpath={.data.$1}" 2>/dev/null || true; }   # base64 value or empty
decode() { local v; v="$(b64key "$1")"; [ -n "$v" ] && printf '%s' "$v" | base64 -d || true; }

EXISTS=0
"${KUBECTL[@]}" -n "$NS" get secret "$SECRET" >/dev/null 2>&1 && EXISTS=1

echo "Context : $("${KUBECTL[@]}" config current-context 2>/dev/null || echo '(k3s default)')"
echo "Target  : secret/$SECRET  (namespace $NS)   endpoint $ENDPOINT   uri-style $URI_STYLE"
[ "$EXISTS" = 1 ] && echo "Secret exists -> reconciling to full Hetzner config." \
                  || echo "Secret missing -> creating it."

# --- credentials: prompt only if not already stored ---
NEED_CREDS=1
[ "$EXISTS" = 1 ] && [ -n "$(b64key PGBACKREST_REPO1_S3_KEY)" ] && NEED_CREDS=0
ACCESS_KEY=""; SECRET_KEY=""
if [ "$NEED_CREDS" = 1 ]; then
  read -r -p 'Hetzner S3 Access Key ID: ' ACCESS_KEY
  read -r -s -p 'Hetzner S3 Secret Access Key: ' SECRET_KEY; echo
  [ -n "$ACCESS_KEY" ] && [ -n "$SECRET_KEY" ] || { echo 'Empty input - aborting.' >&2; exit 1; }
else
  echo "S3 credentials already set -> preserving them."
fi

# --- bucket: reuse stored value, else default ---
BUCKET="$(decode BACKUP_BUCKET)"; [ -n "$BUCKET" ] || BUCKET="${BACKUP_BUCKET:-aivo-backup-postgres}"

# --- cipher passphrase: generate ONLY if absent ---
NEW_CP=0; CIPHER_PASS=""
[ -z "$(b64key PGBACKREST_REPO1_CIPHER_PASS)" ] && { CIPHER_PASS="$(gen)"; NEW_CP=1; }

# --- ensure the secret object exists, then merge-patch it ---
if [ "$EXISTS" = 0 ]; then
  "${KUBECTL[@]}" get namespace "$NS" >/dev/null 2>&1 || { echo "Creating namespace $NS"; "${KUBECTL[@]}" create namespace "$NS"; }
  "${KUBECTL[@]}" -n "$NS" create secret generic "$SECRET" >/dev/null
fi

TMP="$(mktemp)"; chmod 600 "$TMP"
trap 'shred -u "$TMP" 2>/dev/null || rm -f "$TMP"; unset ACCESS_KEY SECRET_KEY CIPHER_PASS' EXIT

AK="$ACCESS_KEY" SK="$SECRET_KEY" RG="$REGION" BK="$BUCKET" EP="$ENDPOINT" US="$URI_STYLE" \
CT="$CIPHER_TYPE" CP="$CIPHER_PASS" NEED_CREDS="$NEED_CREDS" NEW_CP="$NEW_CP" python3 -c '
import json, os
e = os.environ
sd = {
    "AWS_REGION": e["RG"], "BACKUP_BUCKET": e["BK"],
    "PGBACKREST_REPO1_S3_BUCKET": e["BK"], "PGBACKREST_REPO1_S3_ENDPOINT": e["EP"],
    "PGBACKREST_REPO1_S3_REGION": e["RG"], "PGBACKREST_REPO1_S3_URI_STYLE": e["US"],
    "PGBACKREST_REPO1_CIPHER_TYPE": e["CT"],
}
if e["NEED_CREDS"] == "1":
    sd["AWS_ACCESS_KEY_ID"] = e["AK"]; sd["AWS_SECRET_ACCESS_KEY"] = e["SK"]
    sd["PGBACKREST_REPO1_S3_KEY"] = e["AK"]; sd["PGBACKREST_REPO1_S3_KEY_SECRET"] = e["SK"]
if e["NEW_CP"] == "1":
    sd["PGBACKREST_REPO1_CIPHER_PASS"] = e["CP"]
print(json.dumps({"stringData": sd}))
' > "$TMP"

"${KUBECTL[@]}" -n "$NS" patch secret "$SECRET" --type merge --patch-file "$TMP"

echo
echo "Keys now present in $SECRET:"
"${KUBECTL[@]}" -n "$NS" get secret "$SECRET" -o go-template='{{range $k,$v := .data}}  - {{$k}}{{"\n"}}{{end}}'

echo
if [ "$NEW_CP" = 1 ]; then
  echo ">>> A NEW encryption passphrase was generated. VAULT IT NOW (backups are"
  echo "    unrecoverable without it), then it must never change:"
  echo "    kubectl -n $NS get secret $SECRET -o jsonpath='{.data.PGBACKREST_REPO1_CIPHER_PASS}' | base64 -d; echo"
else
  echo ">>> Existing encryption passphrase preserved."
fi
echo ">>> Still optional for restore-verify: STAGING_DB_USER / STAGING_DB_PASSWORD"
echo "    (only needed once a staging-postgres is deployed)."
