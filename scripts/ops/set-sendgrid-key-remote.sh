#!/usr/bin/env bash
# =============================================================================
# set-sendgrid-key-remote.sh — run set-sendgrid-key.sh on the bastion from here
# -----------------------------------------------------------------------------
# One-shot from a workstation: copies the worker script to the bastion,
# discovers the active Vault pod, then execs it over `ssh -t` so the silent
# prompts (Vault token, SendGrid key) appear directly in YOUR terminal.
# Nothing sensitive is passed on any command line or stored on either machine.
#
# Usage:
#   bash scripts/ops/set-sendgrid-key-remote.sh [staging|production|both] [--defer]
#
#   BASTION=user@host overrides the default bastion.
# =============================================================================
set -euo pipefail

BASTION="${BASTION:-root@95.216.245.40}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORKER="${SCRIPT_DIR}/set-sendgrid-key.sh"
REMOTE_PATH="/root/set-sendgrid-key.sh"

[ -f "${WORKER}" ] || {
  echo "ERROR: ${WORKER} not found" >&2
  exit 1
}

echo "Staging worker script on ${BASTION}..."
scp -q "${WORKER}" "${BASTION}:${REMOTE_PATH}"

echo "Discovering active Vault pod..."
ACTIVE_IP="$(ssh "${BASTION}" '
  for IP in $(kubectl -n vault get pods -l app.kubernetes.io/name=vault -o jsonpath="{.items[*].status.podIP}"); do
    STANDBY=$(curl -ksS --max-time 5 "https://${IP}:8200/v1/sys/health" 2>/dev/null |
      python3 -c "import json,sys; print(json.load(sys.stdin)[\"standby\"])" 2>/dev/null || echo err)
    if [ "${STANDBY}" = "False" ]; then echo "${IP}"; break; fi
  done
')"
[ -n "${ACTIVE_IP}" ] || {
  echo "ERROR: no active (unsealed) Vault pod found — is Vault sealed?" >&2
  exit 1
}
echo "Active Vault: https://${ACTIVE_IP}:8200"
echo

# -t gives the remote script a TTY: token+key prompts render locally, hidden.
exec ssh -t "${BASTION}" \
  "VAULT_ADDR=https://${ACTIVE_IP}:8200 VAULT_SKIP_VERIFY=1 bash ${REMOTE_PATH} $*"
