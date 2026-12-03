#!/usr/bin/env bash
# =============================================================================
# set-clerk-keys.sh — write the Clerk instance credentials into Vault
# -----------------------------------------------------------------------------
# Runbook: docs/auth/clerk-cutover-runbook.md (step 1/3). Writes the three
# mode-dependent fields identity-svc requires before AUTH_PROVIDER can leave
# "legacy" (services/identity-svc/src/lib/clerk/config.ts):
#   CLERK_SECRET_KEY            (sk_test_ staging / sk_live_ production)
#   CLERK_WEBHOOK_SIGNING_SECRET
#   CLERK_JWT_KEY               (instance PUBLIC key PEM — not a secret;
#                                supplied as a file path)
#
# Secrets come from SILENT prompts and reach vault(1) via stdin/@file — never
# echoed, never in argv, never on disk (the PEM is public material).
#
# Usage (on the bastion):
#   VAULT_ADDR=... bash set-clerk-keys.sh <staging|production> [--jwt-key-file <pem>]  (omit to paste the PEM interactively)
# =============================================================================
set -euo pipefail

ENVIRONMENT=""
JWT_FILE=""
while [ $# -gt 0 ]; do
  case "$1" in
    staging | production) ENVIRONMENT="$1" ;;
    --jwt-key-file)
      shift
      JWT_FILE="${1:-}"
      ;;
    *)
      echo "usage: set-clerk-keys.sh <staging|production> --jwt-key-file <pem>" >&2
      exit 1
      ;;
  esac
  shift
done
[ -n "${ENVIRONMENT}" ] || {
  echo "usage: set-clerk-keys.sh <staging|production> --jwt-key-file <pem>" >&2
  exit 1
}
case "${ENVIRONMENT}" in
  staging)
    PREFIX="aivo-staging"
    SK_PREFIX="sk_test_"
    ;;
  production)
    PREFIX="aivo-prod"
    SK_PREFIX="sk_live_"
    ;;
esac
DOC="secret/${PREFIX}/identity"

: "${VAULT_ADDR:?VAULT_ADDR is required}"
if [ -z "${VAULT_TOKEN:-}" ] && [ -r /root/vault-init.json ]; then
  VAULT_TOKEN="$(python3 -c 'import json; print(json.load(open("/root/vault-init.json"))["root_token"])' 2>/dev/null || true)"
  [ -n "${VAULT_TOKEN}" ] && export VAULT_TOKEN && echo "Using bastion-local Vault token."
fi
: "${VAULT_TOKEN:?VAULT_TOKEN is required (no bastion token file found)}"
command -v vault >/dev/null || {
  echo "ERROR: vault CLI not found" >&2
  exit 1
}
vault token lookup >/dev/null 2>&1 || {
  echo "ERROR: Vault rejected this token." >&2
  exit 1
}

JWT_PEM=""
if [ -n "${JWT_FILE}" ]; then
  [ -r "${JWT_FILE}" ] || {
    echo "ERROR: --jwt-key-file '${JWT_FILE}' is not readable" >&2
    exit 1
  }
  JWT_PEM="$(cat "${JWT_FILE}")"
else
  # Public material — visible paste is fine. Clerk Dashboard → API keys →
  # Show JWT public key → PEM.
  echo "Paste the Clerk JWT PUBLIC key PEM (visible), ending with the END PUBLIC KEY line:"
  JWT_PEM=""
  while IFS= read -r LINE; do
    JWT_PEM="${JWT_PEM}${LINE}"$'\n'
    case "${LINE}" in *"END PUBLIC KEY"*) break ;; esac
  done
fi
# A here-string, not `printf | grep -q`: the PEM has several lines, printf
# writes them in more than one write, and grep exits at the first line, so
# under pipefail a valid key could be refused.
grep -q "BEGIN PUBLIC KEY" <<< "${JWT_PEM}" || {
  echo "ERROR: input does not look like a PEM public key (BEGIN PUBLIC KEY)" >&2
  exit 1
}
printf %s "${JWT_PEM}" | openssl pkey -pubin -noout 2>/dev/null || {
  echo "ERROR: PEM failed openssl public-key parse" >&2
  exit 1
}

fingerprint() { printf %s "$1" | openssl dgst -sha256 -r | cut -c1-12; }

printf 'Paste Clerk SECRET key (%s…, input hidden): ' "${SK_PREFIX}"
IFS= read -rs SECRET_KEY
printf '\n'
case "${SECRET_KEY}" in
  ${SK_PREFIX}??*) : ;;
  *)
    echo "ERROR: ${ENVIRONMENT} requires a ${SK_PREFIX} key." >&2
    exit 1
    ;;
esac

printf 'Paste Clerk WEBHOOK signing secret (whsec_…, input hidden): '
IFS= read -rs WEBHOOK_SECRET
printf '\n'
[ -n "${WEBHOOK_SECRET}" ] || {
  echo "ERROR: empty webhook secret" >&2
  exit 1
}

echo "secret key  sha256 $(fingerprint "${SECRET_KEY}") length ${#SECRET_KEY}"
echo "webhook     sha256 $(fingerprint "${WEBHOOK_SECRET}") length ${#WEBHOOK_SECRET}"
echo "jwt pem     sha256 $(fingerprint "${JWT_PEM}") ($(printf %s "${JWT_PEM}" | wc -l | tr -d ' ') lines)"

printf %s "${SECRET_KEY}" | vault kv patch "${DOC}" CLERK_SECRET_KEY=- >/dev/null
printf %s "${WEBHOOK_SECRET}" | vault kv patch "${DOC}" CLERK_WEBHOOK_SIGNING_SECRET=- >/dev/null
printf %s "${JWT_PEM}" | vault kv patch "${DOC}" CLERK_JWT_KEY=- >/dev/null

BACK="$(vault kv get -field=CLERK_SECRET_KEY "${DOC}")"
[ "${BACK}" = "${SECRET_KEY}" ] || {
  echo "ERROR: read-back mismatch" >&2
  exit 1
}
echo "OK ${DOC}: CLERK_SECRET_KEY, CLERK_WEBHOOK_SIGNING_SECRET, CLERK_JWT_KEY written."
echo "Next: force the identity ESO sync, then flip AUTH_PROVIDER per the runbook."
