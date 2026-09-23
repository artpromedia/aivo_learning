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
# Keys are governed by the versioned signing policy
# (ml/approvals/signing-policy.json). This helper holds TWO policy keyrings in
# Vault — "training-receipt" (AIVO_TRAINING_RECEIPT_KEY_V<N>) and
# "evaluation-suite" (AIVO_EVALUATION_SUITE_KEY_V<N>) — and the POLICY names
# each ring's active version. Verify-only and retired versions are historical
# verification material and are NEVER minted. A policy version is minted in
# Vault ONLY when its history entry records `"mintedIn": "vault"` (a reviewed
# policy bump that designates Vault as the origin); any other or unrecorded
# origin means the custodian minted it elsewhere (e.g. training-receipt V4 on
# 2026-09-20: operator env + RunPod secret store; evaluation-suite V1 signs the
# registered edu-eval suite records since 2026-08-29), so a missing value is
# IMPORTED, never re-minted — a second value under one version would fork
# every signature made under it. Only AIVO_EVALUATION_FINGERPRINT_KEY_V1, which
# the policy lists as notCovered and which no record has used yet, is minted
# by `ensure`.
#
# Usage:
#   bash vault-model-plane-keys.sh status
#       List which AIVO_* fields exist (names only) and where each policy
#       keyring stands against the signing policy.
#   bash vault-model-plane-keys.sh ensure
#       Mint AIVO_EVALUATION_FINGERPRINT_KEY_V1 if MISSING (never overwrites;
#       refused once the policy covers that key) and CHECK the policy-active
#       version of each keyring: present -> exit 0; absent -> exit 2
#       (import it; nothing is minted for a policy keyring).
#   bash vault-model-plane-keys.sh import-key <training-receipt|evaluation-suite>
#   bash vault-model-plane-keys.sh import-receipt      (= import-key training-receipt)
#       Prompt (hidden input) for the policy-active key the custodian already
#       holds and store it under <envPrefix><active>. Refuses an existing
#       field, a value shorter than the policy minimum and a test-pattern
#       value (policy testKeyPatterns).
#   bash vault-model-plane-keys.sh rotate-key <training-receipt|evaluation-suite>
#   bash vault-model-plane-keys.sh rotate-receipt      (= rotate-key training-receipt)
#       POLICY-FIRST rotation: bump activeVersion in signing-policy.json in a
#       reviewed change (old version -> verifyOnlyVersions) whose new history
#       entry records "mintedIn": "vault", then run this to mint exactly
#       <envPrefix><new active>. Refuses when the policy was not bumped
#       (active <= latest stored), skips a version, names a verify-only/
#       retired version as active, or does not designate Vault as the origin
#       of the active version (import it instead).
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


# The policy keyrings this helper holds in Vault, and their env prefixes.
declare -A RING_PREFIXES=(
  [training-receipt]="AIVO_TRAINING_RECEIPT_KEY_V"
  [evaluation-suite]="AIVO_EVALUATION_SUITE_KEY_V"
)
RINGS=(training-receipt evaluation-suite)
# The one non-policy key `ensure` may mint: the policy lists it notCovered and
# EVALUATION_REGISTRY.md records it as never provisioned (no fingerprint was
# ever made under it, so a first mint forks nothing).
FINGERPRINT_KEY="AIVO_EVALUATION_FINGERPRINT_KEY_V1"
FINGERPRINT_NOT_COVERED="AIVO_EVALUATION_FINGERPRINT_KEY_V*"

HAVE=""   # the field-name list of KV_PATH (names only)
stored_versions() { # stored_versions PREFIX -> the stored version numbers, ascending
  sed -n "s/^$1\([0-9][0-9]*\)$/\1/p" <<<"${HAVE}" | sort -n
}

# ── The versioned signing policy (names/versions only; never key material) ──
POLICY_MIN_LENGTH=""
POLICY_TEST_PATTERNS=""
RING=""
RING_PREFIX=""
RING_ACTIVE=""
RING_VERIFY_ONLY=""
RING_RETIRED=""
RING_ACTIVE_ORIGIN=""
load_policy() {
  [ -r "${POLICY_FILE}" ] || die "signing policy not readable: ${POLICY_FILE} (set AIVO_SIGNING_POLICY)"
  jq -e 'type == "object"' "${POLICY_FILE}" >/dev/null 2>&1 \
    || die "signing policy is not valid JSON: ${POLICY_FILE}"
  POLICY_MIN_LENGTH="$(jq -r '.minimumKeyLength // 32' "${POLICY_FILE}")"
  [[ "${POLICY_MIN_LENGTH}" =~ ^[1-9][0-9]*$ ]] || die "signing policy minimumKeyLength is not a positive integer"
  POLICY_TEST_PATTERNS="$(jq -r '(.testKeyPatterns // [])[]' "${POLICY_FILE}")"
}

load_ring() { # load_ring NAME — one policy keyring this helper holds
  local name="$1" spec v
  [ -n "${name}" ] || die "name a keyring (${RINGS[*]})"
  [ -n "${RING_PREFIXES[${name}]+x}" ] \
    || die "keyring '${name}' is not held in ${KV_PATH} by this helper (${RINGS[*]})"
  spec="$(jq -c --arg r "${name}" '.keyrings[$r] // empty' "${POLICY_FILE}")"
  [ -n "${spec}" ] || die "signing policy has no ${name} keyring: ${POLICY_FILE}"
  RING="${name}"
  RING_PREFIX="${RING_PREFIXES[${name}]}"
  [ "$(jq -r '.envPrefix' <<<"${spec}")" = "${RING_PREFIX}" ] \
    || die "signing policy ${name} envPrefix is not ${RING_PREFIX}"
  RING_ACTIVE="$(jq -r '.activeVersion' <<<"${spec}")"
  [[ "${RING_ACTIVE}" =~ ^[1-9][0-9]*$ ]] || die "signing policy ${name} activeVersion is not a positive integer"
  RING_VERIFY_ONLY="$(jq -r '(.verifyOnlyVersions // []) | map(tostring) | join(" ")' <<<"${spec}")"
  RING_RETIRED="$(jq -r '(.retiredVersions // []) | map(tostring) | join(" ")' <<<"${spec}")"
  # Where the ACTIVE version's value was minted, per its history entry. Only
  # the literal "vault" lets this helper mint it; absent = minted elsewhere.
  RING_ACTIVE_ORIGIN="$(jq -r --argjson v "${RING_ACTIVE}" \
    '[(.history // [])[] | select(.version == $v) | (.mintedIn // "")] | first // ""' <<<"${spec}")"
  for v in ${RING_VERIFY_ONLY} ${RING_RETIRED}; do
    [ "${v}" != "${RING_ACTIVE}" ] \
      || die "signing policy is inconsistent: ${name} active V${RING_ACTIVE} is also verify-only/retired"
  done
}

ring_role() { # ring_role N -> active | verify-only | retired | unknown (of the loaded ring)
  local v
  [ "$1" = "${RING_ACTIVE}" ] && { echo active; return; }
  for v in ${RING_VERIFY_ONLY}; do [ "$1" = "${v}" ] && { echo verify-only; return; }; done
  for v in ${RING_RETIRED}; do [ "$1" = "${v}" ] && { echo retired; return; }; done
  echo unknown
}

import_key() { # import_key RING — the custodian's value for the ACTIVE version, hidden prompt
  load_policy
  load_ring "$1"
  HAVE="$(fields)"
  local active="${RING_PREFIX}${RING_ACTIVE}" key pattern
  if grep -qx "${active}" <<<"${HAVE}"; then
    die "${active} already exists — never overwritten (rotate with a policy bump instead)"
  fi
  read -rsp "${active} (policy-active ${RING}; hidden): " key; echo >&2
  [ -n "${key}" ] || die "empty key"
  [ "${#key}" -ge "${POLICY_MIN_LENGTH}" ] || die "key shorter than the policy minimum (${POLICY_MIN_LENGTH})"
  while IFS= read -r pattern; do
    [ -n "${pattern}" ] || continue
    if [[ "${key}" =~ ${pattern} ]]; then
      die "value matches a policy test-key pattern — a test key never enters the production keyring"
    fi
  done <<<"${POLICY_TEST_PATTERNS}"
  kv_add "${active}" "${key}"
}

rotate_key() { # rotate_key RING — mint the NEW active version, only where the policy says Vault mints it
  load_policy
  load_ring "$1"
  HAVE="$(fields)"
  local latest active="${RING_PREFIX}${RING_ACTIVE}"
  if [ "${RING_ACTIVE_ORIGIN}" != "vault" ]; then
    die "the signing policy does not designate Vault as the origin of ${active} (history mintedIn: ${RING_ACTIVE_ORIGIN:-unrecorded}): that ${RING} version was minted by its custodian, so a Vault mint would be a SECOND value under V${RING_ACTIVE} and fork every signature made under it. Import the custodian's value instead: bash ${0##*/} import-key ${RING}. A rotation Vault mints needs a reviewed policy bump whose new history entry records \"mintedIn\": \"vault\""
  fi
  latest="$(stored_versions "${RING_PREFIX}" | tail -1)"
  [ -n "${latest}" ] || die "no ${RING} key stored — import the policy's previous version first (import-key ${RING} before the bump)"
  if [ "${RING_ACTIVE}" -le "${latest}" ]; then
    die "policy-first rotation: the signing policy's active ${RING} version is V${RING_ACTIVE} and V${latest} is already stored. Bump activeVersion in ml/approvals/signing-policy.json (moving V${latest} to verifyOnlyVersions) in a reviewed change, then re-run"
  fi
  [ "${RING_ACTIVE}" -eq "$((latest + 1))" ] \
    || die "the signing policy's active ${RING} V${RING_ACTIVE} skips versions after the stored V${latest}; reconcile the policy first"
  kv_add "${active}" "$(genkey)"
  echo "note: V${latest} stays for verifying historical signatures (policy: $(ring_role "${latest}")); new signing uses V${RING_ACTIVE}"
}

cmd="${1:-status}"
case "${cmd}" in
  status)
    HAVE="$(fields)"
    echo "fields at ${KV_PATH}:"
    sort <<<"${HAVE}" | sed '/^$/d; s/^/  /'
    load_policy
    for r in "${RINGS[@]}"; do
      load_ring "${r}"
      echo "${r} keyring vs ${POLICY_FILE##*/}: active V${RING_ACTIVE} (origin: ${RING_ACTIVE_ORIGIN:-custodian, outside Vault})"
      if grep -qx "${RING_PREFIX}${RING_ACTIVE}" <<<"${HAVE}"; then
        echo "  ${RING_PREFIX}${RING_ACTIVE}: present (active)"
      else
        echo "  ${RING_PREFIX}${RING_ACTIVE}: ABSENT (active) — import-key ${r}; never mint an existing version"
      fi
      for v in $(stored_versions "${RING_PREFIX}"); do
        [ "${v}" = "${RING_ACTIVE}" ] && continue
        echo "  ${RING_PREFIX}${v}: present ($(ring_role "${v}"); historical verification only, never signs)"
      done
    done
    ;;
  ensure)
    load_policy
    for r in "${RINGS[@]}"; do load_ring "${r}"; done   # validate every ring before any write
    jq -e --arg n "${FINGERPRINT_NOT_COVERED}" '(.notCovered // []) | index($n) != null' "${POLICY_FILE}" >/dev/null \
      || die "${FINGERPRINT_KEY} is no longer notCovered by the signing policy — it is governed policy-first now (import it once its keyring is held here); nothing was minted"
    HAVE="$(fields)"
    if grep -qx "${FINGERPRINT_KEY}" <<<"${HAVE}"; then
      echo "exists: ${FINGERPRINT_KEY}"
    else
      kv_add "${FINGERPRINT_KEY}" "$(genkey)"
    fi
    blocked=0
    for r in "${RINGS[@]}"; do
      load_ring "${r}"
      active="${RING_PREFIX}${RING_ACTIVE}"
      if grep -qx "${active}" <<<"${HAVE}"; then
        echo "exists: ${active} (policy-active ${r})"
        continue
      fi
      blocked=1
      {
        echo "BLOCKED: ${active} (the signing policy's ACTIVE ${r} version) is not in ${KV_PATH}."
        echo "  It was minted by its custodian outside Vault; import it (hidden prompt):"
        echo "    bash ${0##*/} import-key ${r}"
        echo "  Nothing was minted for it: a new value under an existing version would fork its signatures,"
        echo "  and verify-only/retired versions (${RING_VERIFY_ONLY:-none} / ${RING_RETIRED:-none}) are never minted."
      } >&2
    done
    [ "${blocked}" -eq 0 ] || exit 2
    ;;
  import-key)
    import_key "${2:-}"
    ;;
  import-receipt)
    import_key training-receipt
    ;;
  rotate-key)
    rotate_key "${2:-}"
    ;;
  rotate-receipt)
    rotate_key training-receipt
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
    die "unknown subcommand '${cmd}' (status | ensure | import-key <ring> | import-receipt | rotate-key <ring> | rotate-receipt | set-store | get <FIELD>)"
    ;;
esac
