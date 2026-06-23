#!/usr/bin/env bash
#
# set-hetzner-s3-secret.sh
#
# Run on a K3s control-plane node (kubectl authed via /etc/rancher/k3s/k3s.yaml).
# Configures the Secret `backup-dr-secrets` (namespace aivo-system) that the
# pgBackRest backup + restore-verify jobs consume, for Hetzner Object Storage.
#
#   * Secret missing -> CREATES it with the full Hetzner backup config:
#       - S3 credentials + bucket + endpoint (hel1) + path-style URIs
#       - pgBackRest client-side encryption (aes-256-cbc + a generated passphrase)
#         — provider-agnostic, replaces AWS SSE-KMS which Hetzner does not have
#       - optional staging DB user/password for restore-verify
#   * Secret exists  -> merge-patches ONLY the S3 credentials + region (AWS_* and
#       PGBACKREST_REPO1_S3_KEY*), preserving every other key (incl. the cipher
#       passphrase — which must NEVER change or existing backups become unreadable).
#
# pgBackRest reads PGBACKREST_REPO1_* env vars, which OVERRIDE the image's baked
# pgbackrest.conf at runtime — so this configures Hetzner without rebuilding the image.
#
# Security: secrets typed with `read -s` (masked, never an argument/echoed); the
# manifest is written to a 0600 temp file shred-deleted on exit.
#
# Usage:  bash set-hetzner-s3-secret.sh
#
set -euo pipefail

NS="${NS:-aivo-system}"
SECRET="${SECRET:-backup-dr-secrets}"
REGION="${REGION:-hel1}"
ENDPOINT="${ENDPOINT:-hel1.your-objectstorage.com}"
URI_STYLE="${URI_STYLE:-path}"           # switch to 'host' if Hetzner rejects path-style
CIPHER_TYPE="aes-256-cbc"

export KUBECONFIG="${KUBECONFIG:-/etc/rancher/k3s/k3s.yaml}"
if command -v kubectl >/dev/null 2>&1; then KUBECTL=(kubectl); else KUBECTL=(k3s kubectl); fi
command -v python3 >/dev/null 2>&1 || { echo "ERROR: python3 is required on this node." >&2; exit 1; }

gen() { python3 -c 'import secrets;print(secrets.token_urlsafe(36))'; }

# build_json <create|patch>  ->  JSON on stdout (values safely escaped, read from env)
build_json() {
  MODE="$1" AK="$ACCESS_KEY" SK="$SECRET_KEY" RG="$REGION" BK="${BUCKET:-}" \
  EP="$ENDPOINT" US="$URI_STYLE" CT="$CIPHER_TYPE" CP="${CIPHER_PASS:-}" \
  SU="${STAGING_USER:-}" SP="${STAGING_PASS:-}" SEC="$SECRET" NSX="$NS" python3 - <<'PY'
import json, os
e = os.environ
mode = e["MODE"]
if mode == "create":
    sd = {
        "AWS_ACCESS_KEY_ID": e["AK"], "AWS_SECRET_ACCESS_KEY": e["SK"], "AWS_REGION": e["RG"],
        "BACKUP_BUCKET": e["BK"],
        "PGBACKREST_REPO1_S3_KEY": e["AK"], "PGBACKREST_REPO1_S3_KEY_SECRET": e["SK"],
        "PGBACKREST_REPO1_S3_BUCKET": e["BK"], "PGBACKREST_REPO1_S3_ENDPOINT": e["EP"],
        "PGBACKREST_REPO1_S3_REGION": e["RG"], "PGBACKREST_REPO1_S3_URI_STYLE": e["US"],
        "PGBACKREST_REPO1_CIPHER_TYPE": e["CT"], "PGBACKREST_REPO1_CIPHER_PASS": e["CP"],
    }
    if e["SU"]:
        sd["STAGING_DB_USER"] = e["SU"]
        sd["STAGING_DB_PASSWORD"] = e["SP"]
    obj = {"apiVersion": "v1", "kind": "Secret", "type": "Opaque",
           "metadata": {"name": e["SEC"], "namespace": e["NSX"]}, "stringData": sd}
else:
    obj = {"stringData": {
        "AWS_ACCESS_KEY_ID": e["AK"], "AWS_SECRET_ACCESS_KEY": e["SK"], "AWS_REGION": e["RG"],
        "PGBACKREST_REPO1_S3_KEY": e["AK"], "PGBACKREST_REPO1_S3_KEY_SECRET": e["SK"],
    }}
print(json.dumps(obj))
PY
}

echo "Context : $("${KUBECTL[@]}" config current-context 2>/dev/null || echo '(k3s default)')"
echo "Target  : secret/$SECRET  (namespace $NS)   region $REGION   endpoint $ENDPOINT"

if "${KUBECTL[@]}" -n "$NS" get secret "$SECRET" >/dev/null 2>&1; then
  MODE=patch
  echo "Secret exists -> updating S3 credentials only (cipher passphrase + other keys preserved)."
else
  MODE=create
  echo "Secret not found -> CREATING it with the full Hetzner backup config."
fi

read -r -p 'Hetzner S3 Access Key ID: ' ACCESS_KEY
read -r -s -p 'Hetzner S3 Secret Access Key: ' SECRET_KEY; echo
[ -n "${ACCESS_KEY:-}" ] && [ -n "${SECRET_KEY:-}" ] || { echo 'Empty input - aborting.' >&2; exit 1; }

BUCKET=""; CIPHER_PASS=""; STAGING_USER=""; STAGING_PASS=""; STAGING_GEN=0
if [ "$MODE" = create ]; then
  read -r -p 'Backup bucket name [aivo-backup-postgres]: ' BUCKET
  BUCKET="${BUCKET:-aivo-backup-postgres}"

  read -r -p 'Restore-verify staging DB user (blank to skip restore-verify) [verify]: ' STAGING_USER
  if [ -z "${STAGING_USER:-}" ]; then
    read -r -p '  -> skip staging DB creds? [Y/n]: ' SKIP
    if [ "${SKIP:-Y}" = n ] || [ "${SKIP:-Y}" = N ]; then STAGING_USER=verify; fi
  fi
  if [ -n "${STAGING_USER:-}" ]; then
    read -r -s -p "Staging DB password for '$STAGING_USER' (blank to generate): " STAGING_PASS; echo
    if [ -z "${STAGING_PASS:-}" ]; then STAGING_PASS="$(gen)"; STAGING_GEN=1; fi
  fi

  CIPHER_PASS="$(gen)"     # backup encryption key — generated fresh, never regenerated on re-run
  "${KUBECTL[@]}" get namespace "$NS" >/dev/null 2>&1 || { echo "Creating namespace $NS"; "${KUBECTL[@]}" create namespace "$NS"; }
fi

TMP="$(mktemp)"; chmod 600 "$TMP"
trap 'shred -u "$TMP" 2>/dev/null || rm -f "$TMP"; unset ACCESS_KEY SECRET_KEY CIPHER_PASS STAGING_PASS' EXIT
build_json "$MODE" > "$TMP"

if [ "$MODE" = create ]; then
  "${KUBECTL[@]}" apply -f "$TMP"
else
  "${KUBECTL[@]}" -n "$NS" patch secret "$SECRET" --type merge --patch-file "$TMP"
fi

echo
echo "Keys now present in $SECRET:"
"${KUBECTL[@]}" -n "$NS" get secret "$SECRET" -o go-template='{{range $k,$v := .data}}  - {{$k}}{{"\n"}}{{end}}'

if [ "$MODE" = create ]; then
  echo
  echo "================================  IMPORTANT  ================================"
  echo "* Backups are encrypted with a pgBackRest passphrase that was JUST GENERATED."
  echo "  STORE IT OFFLINE (password manager / Vault) — without it, backups are"
  echo "  unrecoverable even with the S3 keys. Retrieve it to copy into your vault:"
  echo "    kubectl -n $NS get secret $SECRET -o jsonpath='{.data.PGBACKREST_REPO1_CIPHER_PASS}' | base64 -d; echo"
  if [ "${STAGING_GEN:-0}" = 1 ]; then
    echo "* A staging DB password was generated for user '$STAGING_USER' — set your"
    echo "  staging-postgres to use it (retrieve the same way via .data.STAGING_DB_PASSWORD)."
  fi
  echo "* repo1-s3-uri-style is '$URI_STYLE'. If pgBackRest can't reach the bucket,"
  echo "  re-run with URI_STYLE=host (env) to use virtual-hosted style."
  echo "* Next: run 'pgbackrest ... stanza-create' once, then a 'full' backup, to init the repo."
  echo "  (restore-verify also needs a staging-postgres deployed in the cluster.)"
  echo "==========================================================================="
fi
