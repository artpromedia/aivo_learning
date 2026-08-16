#!/usr/bin/env bash
# =============================================================================
# set-sendgrid-key.sh — write SENDGRID_API_KEY into the Vault comms documents
# -----------------------------------------------------------------------------
# COMM-009: the aivo-service helm chart references SENDGRID_API_KEY for
# comms-svc; the field must EXIST in Vault (empty string = "not configured")
# or the whole comms ESO secret sync stalls once the new chart is applied.
#
# The key is read from a SILENT prompt (or AIVO_SECRET_SENDGRID_API_KEY when
# set, for non-interactive use). It is never echoed, never written to disk,
# and reaches vault(1) via stdin (`FIELD=-`), not argv. Only a sha256
# fingerprint is printed for verification.
#
# Usage:
#   VAULT_ADDR=... VAULT_TOKEN=... bash scripts/ops/set-sendgrid-key.sh [env...]
#
#     env: staging | production | both   (default: both)
#     --defer   write an empty string instead of prompting (unblocks the ESO
#               sync without configuring SendGrid for the given env(s))
# =============================================================================
set -euo pipefail

ENVS=()
DEFER=0
for arg in "$@"; do
  case "${arg}" in
    staging) ENVS+=("aivo-staging") ;;
    production) ENVS+=("aivo-prod") ;;
    both) ENVS+=("aivo-staging" "aivo-prod") ;;
    --defer) DEFER=1 ;;
    *)
      echo "usage: set-sendgrid-key.sh [staging|production|both] [--defer]" >&2
      exit 1
      ;;
  esac
done
[ "${#ENVS[@]}" -gt 0 ] || ENVS=("aivo-staging" "aivo-prod")

: "${VAULT_ADDR:?VAULT_ADDR is required}"
if [ -z "${VAULT_TOKEN:-}" ] && [ -r /root/vault-init.json ]; then
  # Bastion-local operator token from the post-Jul-18 re-init; never printed.
  VAULT_TOKEN="$(python3 -c 'import json; print(json.load(open("/root/vault-init.json"))["root_token"])' 2>/dev/null || true)"
  [ -n "${VAULT_TOKEN}" ] && export VAULT_TOKEN && echo "Using bastion-local Vault token."
fi
if [ -z "${VAULT_TOKEN:-}" ]; then
  if [ ! -t 0 ]; then
    echo "ERROR: VAULT_TOKEN not set and no TTY to prompt for it" >&2
    exit 1
  fi
  printf 'Vault token (input hidden): '
  IFS= read -rs VAULT_TOKEN
  printf '\n'
  [ -n "${VAULT_TOKEN}" ] || {
    echo "ERROR: empty token" >&2
    exit 1
  }
  export VAULT_TOKEN
fi
command -v vault >/dev/null || {
  echo "ERROR: vault CLI not found" >&2
  exit 1
}

if ! vault token lookup >/dev/null 2>&1; then
  echo "ERROR: Vault rejected this token (invalid/expired on ${VAULT_ADDR})." >&2
  echo "Note: Vault appears re-initialized ~2026-07-18; pre-reset tokens are void." >&2
  exit 1
fi

fingerprint() {
  printf %s "$1" | openssl dgst -sha256 -r | cut -c1-12
}

KEY=""
if [ "${DEFER}" -eq 1 ]; then
  echo "Deferring: writing empty SENDGRID_API_KEY (field exists, provider off)."
elif [ -n "${AIVO_SECRET_SENDGRID_API_KEY:-}" ]; then
  KEY="${AIVO_SECRET_SENDGRID_API_KEY}"
else
  if [ ! -t 0 ]; then
    echo "ERROR: no TTY for silent prompt; set AIVO_SECRET_SENDGRID_API_KEY or use --defer" >&2
    exit 1
  fi
  printf 'Paste SendGrid API key (input hidden, "SG." prefix expected): '
  IFS= read -rs KEY
  printf '\n'
fi

if [ "${DEFER}" -eq 0 ]; then
  case "${KEY}" in
    SG.??*.??*) : ;; # SG.<id>.<secret>
    "")
      echo "ERROR: empty input. Use --defer to intentionally write an empty field." >&2
      exit 1
      ;;
    *)
      echo "ERROR: value does not look like a SendGrid key (SG.<id>.<secret>)." >&2
      exit 1
      ;;
  esac
  case "${KEY}" in
    *your-key-here* | *changeme* | *placeholder* | *xxxx*)
      echo "ERROR: refusing placeholder value." >&2
      exit 1
      ;;
  esac
  echo "Key accepted (sha256 ${KEY:+$(fingerprint "${KEY}")}, length ${#KEY})."
fi

for PREFIX in "${ENVS[@]}"; do
  DOC="secret/${PREFIX}/comms"

  if ! vault kv get -field=POSTMARK_API_TOKEN "${DOC}" >/dev/null 2>&1 &&
    ! vault kv get "${DOC}" >/dev/null 2>&1; then
    echo "ERROR: ${DOC} does not exist. Seed it first: scripts/ops/vault-seed-paths.sh" >&2
    exit 1
  fi

  EXISTING="$(vault kv get -field=SENDGRID_API_KEY "${DOC}" 2>/dev/null || true)"
  if [ -n "${EXISTING}" ] && [ "${DEFER}" -eq 1 ]; then
    echo "SKIP ${DOC}: field already set (sha256 $(fingerprint "${EXISTING}")); --defer will not blank a real value."
    continue
  fi
  if [ -n "${EXISTING}" ] && [ "${EXISTING}" = "${KEY}" ]; then
    echo "OK   ${DOC}: already holds this key."
    continue
  fi
  if [ -n "${EXISTING}" ]; then
    printf 'WARN %s: field already set (sha256 %s). Overwrite? [y/N] ' "${DOC}" "$(fingerprint "${EXISTING}")"
    IFS= read -r REPLY
    [ "${REPLY}" = "y" ] || {
      echo "SKIP ${DOC}."
      continue
    }
  fi

  printf %s "${KEY}" | vault kv patch "${DOC}" SENDGRID_API_KEY=- >/dev/null

  BACK="$(vault kv get -field=SENDGRID_API_KEY "${DOC}")"
  if [ "${BACK}" = "${KEY}" ]; then
    if [ "${DEFER}" -eq 1 ]; then
      echo "OK   ${DOC}: SENDGRID_API_KEY set to empty (deferred)."
    else
      echo "OK   ${DOC}: SENDGRID_API_KEY written (sha256 $(fingerprint "${BACK}"))."
    fi
  else
    echo "ERROR: ${DOC} read-back mismatch" >&2
    exit 1
  fi
done

cat <<'EOF'

Next steps:
  1. ESO refreshes within ~5 minutes. Force it sooner (per env):
       kubectl -n aivo-prod annotate externalsecret comms-svc force-sync="$(date +%s)" --overwrite
  2. Restart comms-svc so pods pick up the key:
       kubectl -n aivo-prod rollout restart deploy/comms-svc
  3. Verify: Actions -> "Diagnose - Email Rail" -> production + your test address.
EOF
