#!/usr/bin/env bash
# =============================================================================
# vault-model-plane-keys.sh — manage the model-plane signing/store keys in Vault
# -----------------------------------------------------------------------------
# Runs ON the aivo host (needs kubectl access to the vault namespace and
# /root/vault-init.json). Talks to the vault-0 pod; KV path
# secret/aivo-prod/model-plane. NEVER prints a secret value — output is field
# names and presence only. Values reach Vault on STDIN (`FIELD=-`), never in a
# process argument list. Refuses under shell tracing.
#
# Training-receipt keys follow the versioned signing policy
# (ml/approvals/signing-policy.json, keyring "training-receipt"): the POLICY
# names the active signing version; verify-only and retired versions are
# historical verification material and are NEVER minted. A version the
# policy already made active was minted by its custodian outside this script
# (e.g. V4 on 2026-09-20: operator env + RunPod secret store), so a missing
# active key is IMPORTED, never re-minted — a second value under the same
# version would fork every signature made under it.
#
# Usage:
#   bash vault-model-plane-keys.sh status
#       List which AIVO_* fields exist (names only) and where the receipt
#       keyring stands against the signing policy.
#   bash vault-model-plane-keys.sh ensure
#       Mint any MISSING evaluation keys (never overwrites a field):
#         AIVO_EVALUATION_SUITE_KEY_V1
#         AIVO_EVALUATION_FINGERPRINT_KEY_V1
#       and CHECK the policy-active AIVO_TRAINING_RECEIPT_KEY_V<active>:
#       present -> exit 0; absent -> exit 2 (import it; nothing is minted).
#   bash vault-model-plane-keys.sh import-receipt
#       Prompt (hidden input) for the policy-active receipt key the custodian
#       already holds and store it under AIVO_TRAINING_RECEIPT_KEY_V<active>.
#       Refuses an existing field, a value shorter than the policy minimum and
#       a test-pattern value (policy testKeyPatterns).
#   bash vault-model-plane-keys.sh rotate-receipt
#       POLICY-FIRST rotation: bump activeVersion in signing-policy.json in a
#       reviewed change (old version -> verifyOnlyVersions), then run this to
#       mint exactly AIVO_TRAINING_RECEIPT_KEY_V<new active>. Refuses when
#       the policy was not bumped (active <= latest stored), skips a version,
#       or names a verify-only/retired version as active.
#   bash vault-model-plane-keys.sh set-store
#       Prompt (hidden input) for the RunPod S3 object-store key pair and store
#       them as AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY / _SECRET_KEY.
#   bash vault-model-plane-keys.sh get <FIELD>
#       Print ONE field's value to stdout (for piping into a local shell or
#       the RunPod secret console). The only subcommand that emits a value.
#
# Environment: AIVO_VAULT_NS, AIVO_VAULT_POD, AIVO_VAULT_KV_PATH,
# AIVO_VAULT_INIT_FILE, AIVO_VAULT_ADDR, AIVO_SIGNING_POLICY (default: the
# policy committed next to this script, ../../ml/approvals/signing-policy.json).
# Exit: 0 ok · 1 refused · 2 BLOCKED (a required key is absent) · 4 tracing.
# =============================================================================
set -euo pipefail
case "$-" in *x*) echo "refused: shell tracing (set -x) would echo secrets" >&2; exit 4;; esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NS="${AIVO_VAULT_NS:-vault}"
POD="${AIVO_VAULT_POD:-vault-0}"
KV_PATH="${AIVO_VAULT_KV_PATH:-secret/aivo-prod/model-plane}"
INIT_FILE="${AIVO_VAULT_INIT_FILE:-/root/vault-init.json}"
POLICY_FILE="${AIVO_SIGNING_POLICY:-${SCRIPT_DIR}/../../ml/approvals/signing-policy.json}"
RECEIPT_PREFIX="AIVO_TRAINING_RECEIPT_KEY_V"
# vault listens on TLS inside the pod; localhost-in-pod, so skip-verify is acceptable
VADDR="${AIVO_VAULT_ADDR:-https://127.0.0.1:8200}"

die() { echo "refused: $*" >&2; exit 1; }
command -v kubectl >/dev/null || die "kubectl not found"
command -v jq >/dev/null || die "jq not found"
[ -r "${INIT_FILE}" ] || die "${INIT_FILE} not readable (root token source)"
VAULT_TOKEN="$(jq -r .root_token "${INIT_FILE}")"
if [ -z "${VAULT_TOKEN}" ] || [ "${VAULT_TOKEN}" = "null" ]; then die "no root_token in ${INIT_FILE}"; fi

vlt() { kubectl exec -i -n "${NS}" "${POD}" -- env "VAULT_TOKEN=${VAULT_TOKEN}" "VAULT_ADDR=${VADDR}" VAULT_SKIP_VERIFY=true vault "$@"; }

sealed="$(vlt status -format=json 2>/dev/null | jq -r .sealed || echo unknown)"
[ "${sealed}" = "false" ] || die "vault ${POD} is sealed or unreachable (sealed=${sealed}); unseal with 3 shares from ${INIT_FILE} first"

fields() { vlt kv get -format=json "${KV_PATH}" 2>/dev/null | jq -r '.data.data | keys[]' || true; }

genkey() { head -c32 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

# kv patch preserves the other fields on KV v2; refuse rather than clobber on v1.
# The VALUE travels on stdin (`FIELD=-`): never in kubectl's or vault's argv.
kv_add() { # kv_add FIELD VALUE
  printf '%s' "$2" | vlt kv patch "${KV_PATH}" "$1=-" >/dev/null \
    || die "kv patch failed — if this mount is KV v1 there is no non-clobbering write; migrate to v2 first"
  echo "wrote: $1"
}

stored_receipt_versions() {
  fields | sed -n "s/^${RECEIPT_PREFIX}\([0-9][0-9]*\)$/\1/p" | sort -n
}

# ── The versioned signing policy (names/versions only; never key material) ──
POLICY_ACTIVE=""
POLICY_VERIFY_ONLY=""
POLICY_RETIRED=""
POLICY_MIN_LENGTH=""
POLICY_TEST_PATTERNS=""
load_policy() {
  [ -r "${POLICY_FILE}" ] || die "signing policy not readable: ${POLICY_FILE} (set AIVO_SIGNING_POLICY)"
  local ring
  ring="$(jq -c '.keyrings["training-receipt"] // empty' "${POLICY_FILE}" 2>/dev/null)" \
    || die "signing policy is not valid JSON: ${POLICY_FILE}"
  [ -n "${ring}" ] || die "signing policy has no training-receipt keyring: ${POLICY_FILE}"
  [ "$(jq -r '.envPrefix' <<<"${ring}")" = "${RECEIPT_PREFIX}" ] \
    || die "signing policy training-receipt envPrefix is not ${RECEIPT_PREFIX}"
  POLICY_ACTIVE="$(jq -r '.activeVersion' <<<"${ring}")"
  [[ "${POLICY_ACTIVE}" =~ ^[1-9][0-9]*$ ]] || die "signing policy activeVersion is not a positive integer"
  POLICY_VERIFY_ONLY="$(jq -r '(.verifyOnlyVersions // []) | map(tostring) | join(" ")' <<<"${ring}")"
  POLICY_RETIRED="$(jq -r '(.retiredVersions // []) | map(tostring) | join(" ")' <<<"${ring}")"
  POLICY_MIN_LENGTH="$(jq -r '.minimumKeyLength // 32' "${POLICY_FILE}")"
  POLICY_TEST_PATTERNS="$(jq -r '(.testKeyPatterns // [])[]' "${POLICY_FILE}")"
  local v
  for v in ${POLICY_VERIFY_ONLY} ${POLICY_RETIRED}; do
    [ "${v}" != "${POLICY_ACTIVE}" ] \
      || die "signing policy is inconsistent: active V${POLICY_ACTIVE} is also verify-only/retired"
  done
}

policy_role() { # policy_role N -> active | verify-only | retired | unknown
  local v
  [ "$1" = "${POLICY_ACTIVE}" ] && { echo active; return; }
  for v in ${POLICY_VERIFY_ONLY}; do [ "$1" = "${v}" ] && { echo verify-only; return; }; done
  for v in ${POLICY_RETIRED}; do [ "$1" = "${v}" ] && { echo retired; return; }; done
  echo unknown
}

cmd="${1:-status}"
case "${cmd}" in
  status)
    echo "fields at ${KV_PATH}:"
    fields | sort | sed 's/^/  /'
    load_policy
    echo "training-receipt keyring vs ${POLICY_FILE##*/}: active V${POLICY_ACTIVE}"
    have="$(fields)"
    if grep -qx "${RECEIPT_PREFIX}${POLICY_ACTIVE}" <<<"${have}"; then
      echo "  ${RECEIPT_PREFIX}${POLICY_ACTIVE}: present (active)"
    else
      echo "  ${RECEIPT_PREFIX}${POLICY_ACTIVE}: ABSENT (active) — import-receipt; never mint an existing version"
    fi
    for v in $(stored_receipt_versions); do
      [ "${v}" = "${POLICY_ACTIVE}" ] && continue
      echo "  ${RECEIPT_PREFIX}${v}: present ($(policy_role "${v}"); historical verification only, never signs)"
    done
    ;;
  ensure)
    load_policy
    have="$(fields)"
    for f in AIVO_EVALUATION_SUITE_KEY_V1 AIVO_EVALUATION_FINGERPRINT_KEY_V1; do
      if ! grep -qx "${f}" <<<"${have}"; then kv_add "${f}" "$(genkey)"; else echo "exists: ${f}"; fi
    done
    active="${RECEIPT_PREFIX}${POLICY_ACTIVE}"
    if grep -qx "${active}" <<<"${have}"; then
      echo "exists: ${active} (policy-active)"
    else
      {
        echo "BLOCKED: ${active} (the signing policy's ACTIVE training-receipt version) is not in ${KV_PATH}."
        echo "  It was minted by its custodian outside Vault; import it (hidden prompt):"
        echo "    bash ${0##*/} import-receipt"
        echo "  Nothing was minted for it: a new value under an existing version would fork its signatures,"
        echo "  and verify-only/retired versions (${POLICY_VERIFY_ONLY:-none} / ${POLICY_RETIRED:-none}) are never minted."
      } >&2
      exit 2
    fi
    ;;
  import-receipt)
    load_policy
    active="${RECEIPT_PREFIX}${POLICY_ACTIVE}"
    if grep -qx "${active}" <<<"$(fields)"; then
      die "${active} already exists — never overwritten (rotate with a policy bump instead)"
    fi
    read -rsp "${active} (policy-active; hidden): " key; echo >&2
    [ -n "${key}" ] || die "empty key"
    [ "${#key}" -ge "${POLICY_MIN_LENGTH}" ] || die "key shorter than the policy minimum (${POLICY_MIN_LENGTH})"
    while IFS= read -r pattern; do
      [ -n "${pattern}" ] || continue
      if [[ "${key}" =~ ${pattern} ]]; then
        die "value matches a policy test-key pattern — a test key never enters the production keyring"
      fi
    done <<<"${POLICY_TEST_PATTERNS}"
    kv_add "${active}" "${key}"
    ;;
  rotate-receipt)
    load_policy
    latest="$(stored_receipt_versions | tail -1)"
    [ -n "${latest}" ] || die "no receipt key stored — import the policy-active ${RECEIPT_PREFIX}${POLICY_ACTIVE} first (import-receipt)"
    if [ "${POLICY_ACTIVE}" -le "${latest}" ]; then
      die "policy-first rotation: the signing policy's active version is V${POLICY_ACTIVE} and V${latest} is already stored. Bump activeVersion in ml/approvals/signing-policy.json (moving V${latest} to verifyOnlyVersions) in a reviewed change, then re-run"
    fi
    [ "${POLICY_ACTIVE}" -eq "$((latest + 1))" ] \
      || die "the signing policy's active V${POLICY_ACTIVE} skips versions after the stored V${latest}; reconcile the policy first"
    kv_add "${RECEIPT_PREFIX}${POLICY_ACTIVE}" "$(genkey)"
    echo "note: V${latest} stays for verifying historical signatures (policy: $(policy_role "${latest}")); new signing uses V${POLICY_ACTIVE}"
    ;;
  set-store)
    read -rsp "RunPod S3 access key: " ak; echo >&2
    read -rsp "RunPod S3 secret key: " sk; echo >&2
    if [ -z "${ak}" ] || [ -z "${sk}" ]; then die "empty key"; fi
    kv_add "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY" "${ak}"
    kv_add "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY" "${sk}"
    ;;
  get)
    field="${2:?usage: get <FIELD>}"
    vlt kv get -field="${field}" "${KV_PATH}"
    ;;
  *)
    die "unknown subcommand '${cmd}' (status | ensure | import-receipt | rotate-receipt | set-store | get <FIELD>)"
    ;;
esac
