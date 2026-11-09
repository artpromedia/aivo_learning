#!/usr/bin/env bash
# =============================================================================
# provision-prod-secrets.sh — make a namespace bootable under NODE_ENV=production
# =============================================================================
# WHY: production turns on fail-fast guards that staging (NODE_ENV=staging) keeps
# dormant. Without these secrets the pods do not misbehave — they refuse to start:
#   identity-svc      assertProductionEnv(): AUTH_SECRET, COOKIE_SECRET,
#                     INTERNAL_SERVICE_TOKEN, INTERNAL_AI_TOKEN, MFA_ENCRYPTION_KEY,
#                     WEBAUTHN_RP_ID/ORIGINS
#   packages/security initKeys(): JWT_PRIVATE_KEY + JWT_PUBLIC_KEY (throws in prod)
#   integration-svc   LTI_SESSION_SECRET (module-level throw at import)
#   comms-svc         INTERNAL_SERVICE_KEY, POSTMARK_API_TOKEN
#   ai-svc            INTERNAL_AI_TOKEN + at least one LLM key
#
# WHAT: idempotently MERGES the self-generatable secrets into the `aivo-common-env`
# Secret (the one object every backend service + web-learner reads via envFrom).
#
# SAFETY — this script is rotation-safe by construction:
#   * It only writes a key that is ABSENT or still set to a known-public dev
#     placeholder. Any existing real value is PRESERVED, never overwritten.
#     (Rotating JWT_PRIVATE_KEY or COOKIE_SECRET would invalidate every live
#     session, so that must never happen by accident.)
#   * It prints secret NAMES and a status token only. No value is ever echoed.
#   * It does NOT restart any workload. Patching a Secret does not reload running
#     pods; roll out only after every external secret below is also in place.
#
# USAGE (from a host with kubectl access, e.g. aivo-app1):
#   bash provision-prod-secrets.sh production            # generate + merge
#   bash provision-prod-secrets.sh production --check    # fail-closed preflight
#   bash provision-prod-secrets.sh production --dry-run  # report, write nothing
set -euo pipefail

MODE="apply"
ENV=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    staging|production)
      [ -z "${ENV}" ] || { echo "ERROR: environment specified more than once" >&2; exit 1; }
      ENV="$1"; shift ;;
    --check)   MODE="check";   shift ;;
    --dry-run) MODE="dry-run"; shift ;;
    *) echo "usage: provision-prod-secrets.sh <staging|production> [--check|--dry-run]" >&2; exit 1 ;;
  esac
done
[ -n "${ENV}" ] || { echo "usage: provision-prod-secrets.sh <staging|production> [--check|--dry-run]" >&2; exit 1; }

case "${ENV}" in
  staging)    NS=aivo-staging ;;
  production) NS=aivo-prod ;;
esac

for bin in kubectl openssl jq; do
  command -v "${bin}" >/dev/null || { echo "ERROR: ${bin} not found" >&2; exit 1; }
done

TMPDIR_="$(mktemp -d)"
cleanup() { rm -rf "${TMPDIR_}"; }
trap cleanup EXIT

# The one Secret every backend service + web-learner reads (envFrom). It is
# operator-managed and must already exist carrying DATABASE_URL — we never create
# it from scratch, to avoid clobbering the operator's provenance.
SECRET=aivo-common-env
if ! kubectl -n "${NS}" get secret "${SECRET}" >/dev/null 2>&1; then
  echo "ERROR: Secret ${SECRET} does not exist in ${NS}." >&2
  echo "       It must be created by the operator first (it carries DATABASE_URL)." >&2
  exit 1
fi
SECRET_JSON="$(kubectl -n "${NS}" get secret "${SECRET}" -o json)"

# Known-public dev placeholders. A key holding one of these is treated as UNSET.
is_placeholder() {
  case "$1" in
    ""|"aivo-dev-cookie-secret-change-me"|"aivo-internal-dev-token" \
      |"aivo-internal-dev-key"|"dev-tutor-svc-internal"|"lti-launch-dev-secret" \
      |"change-me-to-a-random-32-char-secret"|"REDACTED") return 0 ;;
    *) return 1 ;;
  esac
}

# Decode a key's current value WITHOUT ever printing it.
get_key() {
  jq -r --arg k "$1" '.data[$k] // empty' <<<"${SECRET_JSON}" | base64 -d 2>/dev/null || true
}
key_needs_provision() {
  local cur; cur="$(get_key "$1")"
  is_placeholder "${cur}"
}

b64() { printf '%s' "$1" | base64 | tr -d '\n'; }

gen_hex32()  { openssl rand -hex 32; }
gen_b64_32() { openssl rand -base64 32 | tr -d '\n'; }

PATCH="{}"
GENERATED=()
PRESERVED=()

stage_key() { # name value
  PATCH="$(jq -n --argjson p "${PATCH}" --arg k "$1" --arg v "$(b64 "$2")" '$p + {($k): $v}')"
  GENERATED+=("$1")
}
# Base64 a FILE's exact bytes (keeps the PEM's trailing newline — some parsers care).
stage_key_file() { # name path
  PATCH="$(jq -n --argjson p "${PATCH}" --arg k "$1" --arg v "$(base64 < "$2" | tr -d '\n')" '$p + {($k): $v}')"
  GENERATED+=("$1")
}

# --- GROUP A: self-generatable, boot-blocking ---------------------------------
# INTERNAL_SERVICE_KEY must EQUAL INTERNAL_SERVICE_TOKEN (packages/security treats
# them as one shared secret under two names), so resolve the token first.
if key_needs_provision INTERNAL_SERVICE_TOKEN; then
  IST="$(gen_hex32)"
  stage_key INTERNAL_SERVICE_TOKEN "${IST}"
else
  IST="$(get_key INTERNAL_SERVICE_TOKEN)"
  PRESERVED+=("INTERNAL_SERVICE_TOKEN")
fi
if key_needs_provision INTERNAL_SERVICE_KEY; then
  stage_key INTERNAL_SERVICE_KEY "${IST}"
else
  PRESERVED+=("INTERNAL_SERVICE_KEY")
fi

for k in AUTH_SECRET COOKIE_SECRET INTERNAL_AI_TOKEN LTI_SESSION_SECRET SURFACE_COOKIE_SECRET; do
  if key_needs_provision "${k}"; then stage_key "${k}" "$(gen_hex32)"; else PRESERVED+=("${k}"); fi
done
for k in MFA_ENCRYPTION_KEY SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY; do
  if key_needs_provision "${k}"; then stage_key "${k}" "$(gen_b64_32)"; else PRESERVED+=("${k}"); fi
done

# JWT RS256 keypair — both-or-neither. Never regenerate one half: a mismatched
# pair silently breaks every token verifier in the fleet.
if key_needs_provision JWT_PRIVATE_KEY && key_needs_provision JWT_PUBLIC_KEY; then
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "${TMPDIR_}/private.pem" 2>/dev/null
  openssl pkey -in "${TMPDIR_}/private.pem" -pubout -out "${TMPDIR_}/public.pem" 2>/dev/null
  stage_key_file JWT_PRIVATE_KEY "${TMPDIR_}/private.pem"
  stage_key_file JWT_PUBLIC_KEY  "${TMPDIR_}/public.pem"
elif key_needs_provision JWT_PRIVATE_KEY || key_needs_provision JWT_PUBLIC_KEY; then
  echo "ERROR: exactly one of JWT_PRIVATE_KEY / JWT_PUBLIC_KEY is set in ${SECRET}." >&2
  echo "       Refusing to generate a half-pair. Fix or clear both, then re-run." >&2
  exit 1
else
  PRESERVED+=("JWT_PRIVATE_KEY" "JWT_PUBLIC_KEY")
fi

# --- Apply --------------------------------------------------------------------
STAGED_COUNT="$(jq -r 'length' <<<"${PATCH}")"
if [ "${MODE}" = "apply" ] && [ "${STAGED_COUNT}" -gt 0 ]; then
  # merge patch on .data: adds/updates ONLY the staged keys, leaves DATABASE_URL
  # and every other existing key untouched.
  kubectl -n "${NS}" patch secret "${SECRET}" --type merge \
    -p "$(jq -n --argjson d "${PATCH}" '{data:$d}')" >/dev/null
fi

echo "==> ${SECRET} in ${NS} (mode: ${MODE})"
for k in "${GENERATED[@]:-}"; do if [ -n "${k}" ]; then echo "    GENERATED  ${k}"; fi; done
for k in "${PRESERVED[@]:-}"; do if [ -n "${k}" ]; then echo "    PRESERVED  ${k}"; fi; done
if [ "${STAGED_COUNT}" -eq 0 ]; then
  echo "    (nothing to generate — all self-generatable secrets already set)"
fi
echo "    No secret values were printed."
echo

# --- GROUP B/C: cannot be generated — report presence, names only -------------
# Boot-blocking in production. The preflight (--check) fails on any of these.
BOOT_REQUIRED=(WEBAUTHN_RP_ID WEBAUTHN_ORIGINS POSTMARK_API_TOKEN)
# ai-svc needs at least ONE of these.
LLM_KEYS=(ANTHROPIC_API_KEY GEMINI_API_KEY OPENAI_API_KEY)
# Not boot-blocking, but features silently degrade or fail at first use.
FEATURE_KEYS=(STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET REDIS_URL EVIDENCE_S3_BUCKET \
              TWILIO_ACCOUNT_SID TWILIO_AUTH_TOKEN TWILIO_FROM_NUMBER)

MISSING_BOOT=()
echo "==> Externally-supplied secrets (this script cannot mint these)"
for k in "${BOOT_REQUIRED[@]}"; do
  if key_needs_provision "${k}"; then echo "    MISSING    ${k}  (BLOCKS BOOT)"; MISSING_BOOT+=("${k}")
  else echo "    present    ${k}"; fi
done
llm_ok=0
for k in "${LLM_KEYS[@]}"; do
  if ! key_needs_provision "${k}"; then llm_ok=1; echo "    present    ${k}"; fi
done
if [ "${llm_ok}" -eq 0 ]; then
  echo "    MISSING    one of ${LLM_KEYS[*]}  (BLOCKS ai-svc BOOT)"
  MISSING_BOOT+=("ANTHROPIC_API_KEY|GEMINI_API_KEY|OPENAI_API_KEY")
fi
for k in "${FEATURE_KEYS[@]}"; do
  if key_needs_provision "${k}"; then echo "    absent     ${k}  (feature degrades / fails at first use)"
  else echo "    present    ${k}"; fi
done
echo
echo "==> NATS_URL is injected by the chart (infra/helm/aivo-service/values-${ENV}.yaml),"
echo "    not this Secret. The broker must exist:  kubectl -n ${NS} rollout status deploy/nats"
echo "==> platform-admin reads a SEPARATE secret 'web-platform-admin-secrets'"
echo "    (CF_ACCESS_AUD, PLATFORM_SESSION_KEY, JWT_PUBLIC_KEY) — provision it separately."

# --- Preflight verdict --------------------------------------------------------
if [ "${MODE}" = "check" ]; then
  FAIL=0
  for k in AUTH_SECRET COOKIE_SECRET INTERNAL_SERVICE_TOKEN INTERNAL_SERVICE_KEY \
           INTERNAL_AI_TOKEN LTI_SESSION_SECRET MFA_ENCRYPTION_KEY \
           JWT_PRIVATE_KEY JWT_PUBLIC_KEY; do
    if key_needs_provision "${k}"; then echo "PREFLIGHT MISSING/PLACEHOLDER: ${k}" >&2; FAIL=1; fi
  done
  for k in "${MISSING_BOOT[@]:-}"; do if [ -n "${k}" ]; then FAIL=1; fi; done
  if ! kubectl -n "${NS}" get deploy nats >/dev/null 2>&1; then
    echo "PREFLIGHT MISSING: NATS broker (deploy/nats) in ${NS} — 5 services refuse to boot" >&2
    FAIL=1
  fi
  echo
  if [ "${FAIL}" -ne 0 ]; then
    echo "PREFLIGHT: FAIL — ${NS} is NOT safe to run with NODE_ENV=production." >&2
    exit 1
  fi
  echo "PREFLIGHT: PASS — every boot-blocking secret is set and the NATS broker exists."
  exit 0
fi

if [ "${MODE}" = "apply" ]; then
  echo
  echo "Next: supply the MISSING keys above, then roll out:"
  echo "  bash $(basename "$0") ${ENV} --check     # must PASS first"
  echo "  kubectl -n ${NS} rollout restart deploy"
fi
