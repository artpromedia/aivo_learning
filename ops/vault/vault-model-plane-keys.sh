#!/usr/bin/env bash
# =============================================================================
# vault-model-plane-keys.sh — manage the model-plane signing/store keys in Vault
# -----------------------------------------------------------------------------
# Runs ON the aivo host (needs kubectl access to the vault namespace and
# /root/vault-init.json). Talks to the vault-0 pod; KV path
# secret/aivo-prod/model-plane. NEVER prints a secret value — output is field
# names and presence only. Refuses under shell tracing.
#
# Usage:
#   bash vault-model-plane-keys.sh status
#       List which AIVO_* fields exist (names only).
#   bash vault-model-plane-keys.sh ensure
#       Mint any MISSING managed keys (never overwrites an existing field):
#         AIVO_TRAINING_RECEIPT_KEY_V<latest>   (only if none exists at all)
#         AIVO_EVALUATION_SUITE_KEY_V1
#         AIVO_EVALUATION_FINGERPRINT_KEY_V1
#   bash vault-model-plane-keys.sh rotate-receipt
#       Mint AIVO_TRAINING_RECEIPT_KEY_V<N+1> (old versions stay for
#       verification of historical signatures; new signing picks the highest).
#   bash vault-model-plane-keys.sh set-store
#       Prompt (hidden input) for the RunPod S3 object-store key pair and store
#       them as AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY / _SECRET_KEY.
#   bash vault-model-plane-keys.sh get <FIELD>
#       Print ONE field's value to stdout (for piping into a local shell or
#       the RunPod secret console). The only subcommand that emits a value.
# =============================================================================
set -euo pipefail
case "$-" in *x*) echo "refused: shell tracing (set -x) would echo secrets" >&2; exit 4;; esac

NS="${AIVO_VAULT_NS:-vault}"
POD="${AIVO_VAULT_POD:-vault-0}"
KV_PATH="${AIVO_VAULT_KV_PATH:-secret/aivo-prod/model-plane}"
INIT_FILE="${AIVO_VAULT_INIT_FILE:-/root/vault-init.json}"
# vault listens on TLS inside the pod; localhost-in-pod, so skip-verify is acceptable
VADDR="${AIVO_VAULT_ADDR:-https://127.0.0.1:8200}"

die() { echo "refused: $*" >&2; exit 1; }
command -v kubectl >/dev/null || die "kubectl not found"
command -v jq >/dev/null || die "jq not found"
[ -r "${INIT_FILE}" ] || die "${INIT_FILE} not readable (root token source)"
VAULT_TOKEN="$(jq -r .root_token "${INIT_FILE}")"
[ -n "${VAULT_TOKEN}" ] && [ "${VAULT_TOKEN}" != "null" ] || die "no root_token in ${INIT_FILE}"

vlt() { kubectl exec -i -n "${NS}" "${POD}" -- env "VAULT_TOKEN=${VAULT_TOKEN}" "VAULT_ADDR=${VADDR}" VAULT_SKIP_VERIFY=true vault "$@"; }

sealed="$(vlt status -format=json 2>/dev/null | jq -r .sealed || echo unknown)"
[ "${sealed}" = "false" ] || die "vault ${POD} is sealed or unreachable (sealed=${sealed}); unseal with 3 shares from ${INIT_FILE} first"

fields() { vlt kv get -format=json "${KV_PATH}" 2>/dev/null | jq -r '.data.data | keys[]' || true; }

genkey() { head -c32 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

# kv patch preserves the other fields on KV v2; refuse rather than clobber on v1
kv_add() { # kv_add FIELD VALUE
  vlt kv patch "${KV_PATH}" "$1=$2" >/dev/null \
    || die "kv patch failed — if this mount is KV v1 there is no non-clobbering write; migrate to v2 first"
  echo "wrote: $1"
}

latest_receipt_version() {
  fields | sed -n 's/^AIVO_TRAINING_RECEIPT_KEY_V\([0-9][0-9]*\)$/\1/p' | sort -n | tail -1
}

cmd="${1:-status}"
case "${cmd}" in
  status)
    echo "fields at ${KV_PATH}:"
    fields | sort | sed 's/^/  /'
    ;;
  ensure)
    have="$(fields)"
    if ! grep -q '^AIVO_TRAINING_RECEIPT_KEY_V' <<<"${have}"; then
      kv_add "AIVO_TRAINING_RECEIPT_KEY_V1" "$(genkey)"
    fi
    for f in AIVO_EVALUATION_SUITE_KEY_V1 AIVO_EVALUATION_FINGERPRINT_KEY_V1; do
      if ! grep -qx "${f}" <<<"${have}"; then kv_add "${f}" "$(genkey)"; else echo "exists: ${f}"; fi
    done
    ;;
  rotate-receipt)
    v="$(latest_receipt_version)"
    [ -n "${v}" ] || die "no existing receipt key — use 'ensure' first"
    next=$((v + 1))
    kv_add "AIVO_TRAINING_RECEIPT_KEY_V${next}" "$(genkey)"
    echo "note: V${v} stays for verifying old signatures; new signing uses V${next} automatically"
    ;;
  set-store)
    read -rsp "RunPod S3 access key: " ak; echo
    read -rsp "RunPod S3 secret key: " sk; echo
    [ -n "${ak}" ] && [ -n "${sk}" ] || die "empty key"
    kv_add "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY" "${ak}"
    kv_add "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY" "${sk}"
    ;;
  get)
    field="${2:?usage: get <FIELD>}"
    vlt kv get -field="${field}" "${KV_PATH}"
    ;;
  *)
    die "unknown subcommand '${cmd}' (status | ensure | rotate-receipt | set-store | get <FIELD>)"
    ;;
esac
