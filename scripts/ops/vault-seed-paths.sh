#!/usr/bin/env bash
# =============================================================================
# vault-seed-paths.sh — scaffold + seed the AIVO Vault KV layout
# -----------------------------------------------------------------------------
# Creates every operator-owned document of the layout in infra/vault/README.md
# (secret/<env-prefix>/<area>, kv-v2) and fills its fields:
#
#   * GENERATABLE fields (the matrix's unsafe_default rows: COOKIE_SECRET,
#     INTERNAL_SERVICE_TOKEN/KEY, INTERNAL_AI_TOKEN, MFA_ENCRYPTION_KEY,
#     SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY, AUDIT_LOG_SIGNING_KEY, …) are minted
#     locally with openssl and written straight to Vault. Existing real values
#     are NEVER overwritten; known dev placeholders are treated as unset.
#   * OPERATOR-SUPPLIED fields (Stripe, Postmark, Twilio, OAuth, APNs, FCM,
#     Sentry, PagerDuty, …) are read from the environment variable
#     AIVO_SECRET_<FIELD> or, when interactive, from a SILENT prompt.
#     Empty input leaves the path scaffolded and the field reported MISSING.
#
# This script NEVER echoes a secret value, never writes one to disk, and
# refuses placeholder values. Values reach vault(1) via stdin (`FIELD=-`),
# not argv. Documents owned by terraform (platform, storage/*) are skipped —
# see infra/terraform/README.md.
#
# Usage:
#   VAULT_ADDR=... VAULT_TOKEN=... vault-seed-paths.sh <staging|production> [--check | --activate-service-keys]
#
#   --check   report FOUND/MISSING per field (names only), write nothing;
#             exit 1 if any REQUIRED field for the environment is missing.
#   --activate-service-keys
#             seed as usual, then move each service's PENDING signing key into
#             SERVICE_SIGNING_KEY (SEC-2 phase 3 — ONLY after every receiver
#             runs with SERVICE_PUBLIC_KEYS_JSON; see the service-keys section
#             and docs/security/secret-rotation-2026-11.md §4).
#
# Exit code: 0 on success (or check-pass), 1 on check-fail/validation error.
# =============================================================================
set -euo pipefail

ENVIRONMENT=""
MODE="seed"
ACTIVATE_SERVICE_KEYS=0
for arg in "$@"; do
  case "${arg}" in
    staging | production) ENVIRONMENT="${arg}" ;;
    --check) MODE="check" ;;
    --activate-service-keys) ACTIVATE_SERVICE_KEYS=1 ;;
    *)
      echo "usage: vault-seed-paths.sh <staging|production> [--check | --activate-service-keys]" >&2
      exit 1
      ;;
  esac
done
[ -n "${ENVIRONMENT}" ] || {
  echo "usage: vault-seed-paths.sh <staging|production> [--check | --activate-service-keys]" >&2
  exit 1
}
if [ "${MODE}" = "check" ] && [ "${ACTIVATE_SERVICE_KEYS}" -eq 1 ]; then
  echo "--check writes nothing; it cannot be combined with --activate-service-keys" >&2
  exit 1
fi

case "${ENVIRONMENT}" in
  staging) PREFIX="aivo-staging" ;;
  production) PREFIX="aivo-prod" ;;
esac

: "${VAULT_ADDR:?VAULT_ADDR is required}"
: "${VAULT_TOKEN:?VAULT_TOKEN is required}"

for bin in vault openssl; do
  command -v "${bin}" >/dev/null || {
    echo "ERROR: ${bin} not found" >&2
    exit 1
  }
done

MOUNT="secret"
FAIL=0

say() { printf '%-10s %-16s %s\n' "$1" "$2" "$3"; }

# Known-public dev placeholders. A field holding one of these is UNSET.
is_placeholder() {
  case "$1" in
    "" | "REPLACE_ME" | "REDACTED" | "changeme" | "change-me"* | "placeholder"* | \
      "aivo-dev-cookie-secret-change-me" | "aivo-internal-dev-token" | \
      "aivo-internal-dev-key" | "dev-tutor-svc-internal" | "lti-launch-dev-secret" | \
      "speech-buddy-dev-master-key-do-not-ship" | dev-* | example* | test-secret*)
      return 0
      ;;
    *) return 1 ;;
  esac
}

# Read a field's current value WITHOUT printing it.
get_field() { # area field
  vault kv get -mount="${MOUNT}" -field="$2" "${PREFIX}/$1" 2>/dev/null || true
}

doc_exists() { # area
  vault kv get -mount="${MOUNT}" "${PREFIX}/$1" >/dev/null 2>&1
}

# Ensure the document exists (scaffold marker only — no secret material).
ensure_doc() { # area
  if ! doc_exists "$1"; then
    vault kv put -mount="${MOUNT}" "${PREFIX}/$1" \
      scaffolded_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)" >/dev/null
  fi
}

put_doc_metadata() { # area owner rows
  vault kv metadata put -mount="${MOUNT}" \
    -custom-metadata=owner="$2" \
    -custom-metadata=matrix_rows="$3" \
    -custom-metadata=layout="infra/vault/README.md" \
    -custom-metadata=environment="${ENVIRONMENT}" \
    "${PREFIX}/$1" >/dev/null
}

# Write one field, value via stdin (never argv, never echoed).
write_field() { # area field value
  ensure_doc "$1"
  printf '%s' "$3" | vault kv patch -mount="${MOUNT}" "${PREFIX}/$1" "$2=-" >/dev/null
}

# Per-env shape guards for a handful of high-blast-radius fields.
shape_ok() { # field value  -> 0 ok / 1 reject (reason printed, value not)
  local field="$1" value="$2"
  case "${field}" in
    STRIPE_SECRET_KEY)
      if [ "${ENVIRONMENT}" = "production" ]; then
        case "${value}" in sk_live_*) ;; *)
          say "REJECT" "${field}" "(production requires sk_live_… — refusing)"
          return 1
          ;;
        esac
      else
        case "${value}" in sk_test_*) ;; *)
          say "REJECT" "${field}" "(staging requires sk_test_… — live key refused)"
          return 1
          ;;
        esac
      fi
      ;;
    STRIPE_PUBLISHABLE_KEY)
      if [ "${ENVIRONMENT}" = "production" ]; then
        case "${value}" in pk_live_*) ;; *)
          say "REJECT" "${field}" "(production requires pk_live_…)"
          return 1
          ;;
        esac
      else
        case "${value}" in pk_test_*) ;; *)
          say "REJECT" "${field}" "(staging requires pk_test_…)"
          return 1
          ;;
        esac
      fi
      ;;
    STRIPE_WEBHOOK_SECRET)
      case "${value}" in whsec_*) ;; *)
        say "REJECT" "${field}" "(expected whsec_…)"
        return 1
        ;;
      esac
      ;;
    ANTHROPIC_API_KEY)
      case "${value}" in sk-ant-*) ;; *)
        say "REJECT" "${field}" "(expected sk-ant-…)"
        return 1
        ;;
      esac
      ;;
    CLERK_SECRET_KEY)
      # Clerk key TYPE no longer identifies the environment: the dedicated
      # staging instance is a Clerk "production"-type instance on
      # clerk.staging.<domain> (custom domains are impossible on dev
      # instances), so its keys are sk_live_/pk_live_ — same PREFIX as the
      # real production instance. Staging therefore accepts either type, and
      # the guard that actually protects against cross-environment
      # contamination is the ISSUER-HOST check on the publishable key below:
      # the production instance's keys are refused in staging BY HOST, which
      # is the property that distinguishes the instances now that the prefix
      # cannot. Production remains strictly sk_live_.
      if [ "${ENVIRONMENT}" = "production" ]; then
        case "${value}" in sk_live_*) ;; *)
          say "REJECT" "${field}" "(production requires sk_live_… — per-environment Clerk instances)"
          return 1
          ;;
        esac
      else
        case "${value}" in sk_test_*|sk_live_*) ;; *)
          say "REJECT" "${field}" "(expected a Clerk secret key: sk_test_… or sk_live_…)"
          return 1
          ;;
        esac
      fi
      ;;
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)
      if [ "${ENVIRONMENT}" = "production" ]; then
        case "${value}" in pk_live_*) ;; *)
          say "REJECT" "${field}" "(production requires pk_live_…)"
          return 1
          ;;
        esac
      else
        case "${value}" in pk_test_*|pk_live_*) ;; *)
          say "REJECT" "${field}" "(expected a Clerk publishable key: pk_test_… or pk_live_…)"
          return 1
          ;;
        esac
        # The real cross-environment guard: decode the Frontend API host baked
        # into the key. The PRODUCTION instance's key in staging is the
        # contamination this function exists to stop, and the host is the only
        # thing that still distinguishes the instances (see CLERK_SECRET_KEY).
        # Clerk strips base64 padding from the key; base64 -d refuses
        # unpadded input, so restore it before decoding.
        local payload host
        payload=$(printf '%s' "${value}" | sed -E 's/^pk_(test|live)_//')
        case $(( ${#payload} % 4 )) in 2) payload="${payload}==" ;; 3) payload="${payload}=" ;; esac
        host=$(printf '%s' "${payload}" | base64 -d 2>/dev/null | tr -d '$') || host=""
        case "${host}" in
          "")
            say "REJECT" "${field}" "(publishable key does not decode to a Frontend API host)"
            return 1
            ;;
          clerk.aivolearning.com)
            say "REJECT" "${field}" "(this is the PRODUCTION instance's key — staging must use the staging instance)"
            return 1
            ;;
        esac
      fi
      ;;
    CLERK_WEBHOOK_SIGNING_SECRET)
      case "${value}" in whsec_*) ;; *)
        say "REJECT" "${field}" "(expected whsec_…)"
        return 1
        ;;
      esac
      ;;
    CLERK_JWT_KEY)
      case "${value}" in *"BEGIN PUBLIC KEY"*) ;; *)
        say "REJECT" "${field}" "(expected a PEM public key — Clerk Dashboard → API keys → JWT public key)"
        return 1
        ;;
      esac
      ;;
    CLERK_ISSUER)
      case "${value}" in https://*) ;; *)
        say "REJECT" "${field}" "(expected an https:// issuer URL)"
        return 1
        ;;
      esac
      ;;
    CLERK_METHOD_CAPABILITIES)
      printf '%s' "${value}" | python3 -c 'import json,sys; d=json.load(sys.stdin); assert d.get("schema")==1 and isinstance(d.get("methods"),dict) and d.get("generatedAt")' 2>/dev/null || {
        say "REJECT" "${field}" "(expected the verifier manifest JSON: {schema:1, generatedAt, methods})"
        return 1
      }
      ;;
    SENDGRID_API_KEY)
      case "${value}" in SG.*) ;; *)
        say "REJECT" "${field}" "(expected SG.…)"
        return 1
        ;;
      esac
      ;;
    FCM_SERVICE_ACCOUNT_JSON)
      printf '%s' "${value}" | python3 -c 'import json,sys; json.load(sys.stdin)' 2>/dev/null || {
        say "REJECT" "${field}" "(not valid JSON)"
        return 1
      }
      ;;
  esac
  return 0
}

gen_hex32() { openssl rand -hex 32; }
gen_b64_32() { openssl rand -base64 32 | tr -d '\n'; }

# Resolve an operator-supplied value: env var AIVO_SECRET_<FIELD>, else silent
# prompt when interactive, else empty.
operator_value() { # field
  local envname="AIVO_SECRET_$1" value=""
  value="${!envname-}"
  if [ -z "${value}" ] && [ -t 0 ] && [ "${MODE}" = "seed" ]; then
    read -rs -p "Enter ${1} for ${ENVIRONMENT} (empty to skip): " value </dev/tty || value=""
    echo >&2
  fi
  printf '%s' "${value}"
}

# seed_field AREA FIELD SOURCE REQUIRED
#   SOURCE: hex32 | b64 | operator | operator-or-empty
#     operator-or-empty: like operator, but when no value is supplied the field
#     is still written as an EMPTY string. Use for fields referenced by a chart
#     externalSecrets remoteRef where the app treats empty as "not configured":
#     a remoteRef to a MISSING field stalls the whole ExternalSecret sync,
#     while an empty field keeps the sync healthy until the real value lands.
#   REQUIRED: required | optional | prod-only | refresh-optional
#     refresh-optional: like optional, but an operator-supplied value
#     OVERWRITES an existing one. Credentials must never be silently
#     clobbered (the present-early-return below protects them); a
#     re-derivable artifact like the method-capability manifest goes STALE
#     unless every verifier run can replace it — stale means the start
#     screens withdraw every optional method (capabilities.ts), so a
#     never-refreshable manifest would dark the methods it exists to certify.
seed_field() {
  local area="$1" field="$2" source="$3" required="$4"
  local req="${required}"
  if [ "${req}" = "prod-only" ]; then
    if [ "${ENVIRONMENT}" = "production" ]; then req="required"; else req="optional"; fi
  fi

  local current
  current="$(get_field "${area}" "${field}")"
  if ! is_placeholder "${current}"; then
    if [ "${req}" = "refresh-optional" ] && [ "${MODE}" = "seed" ]       && [ -n "$(operator_value "${field}")" ]; then
      : # fall through — a freshly supplied value replaces the stored one
    else
      say "present" "${field}" "(${PREFIX}/${area})"
      return 0
    fi
  fi

  if [ "${MODE}" = "check" ]; then
    if [ "${req}" = "required" ]; then
      say "MISSING" "${field}" "(${PREFIX}/${area}) — required for ${ENVIRONMENT}"
      FAIL=1
    else
      say "absent" "${field}" "(${PREFIX}/${area}) — optional"
    fi
    return 0
  fi

  local value=""
  case "${source}" in
    hex32) value="$(gen_hex32)" ;;
    b64) value="$(gen_b64_32)" ;;
    operator | operator-or-empty) value="$(operator_value "${field}")" ;;
  esac

  if [ -z "${value}" ]; then
    if [ "${req}" = "required" ]; then
      say "MISSING" "${field}" "(${PREFIX}/${area}) — supply via AIVO_SECRET_${field}"
      FAIL=1
    elif [ "${source}" = "operator-or-empty" ]; then
      write_field "${area}" "${field}" ""
      say "seeded-empty" "${field}" "(${PREFIX}/${area}) — field created so the ESO remoteRef resolves; app treats empty as not-configured"
    else
      say "skipped" "${field}" "(${PREFIX}/${area}) — optional, no value supplied"
    fi
    return 0
  fi

  if is_placeholder "${value}"; then
    say "REJECT" "${field}" "(placeholder value refused; nothing written)"
    FAIL=1
    return 0
  fi
  if ! shape_ok "${field}" "${value}"; then
    FAIL=1
    return 0
  fi

  write_field "${area}" "${field}" "${value}"
  if [ "${source}" = "operator" ]; then
    say "seeded" "${field}" "(${PREFIX}/${area}) — operator-supplied"
  else
    say "generated" "${field}" "(${PREFIX}/${area}) — openssl ${source}"
  fi
}

echo "== AIVO Vault seeding :: ${VAULT_ADDR} :: ${PREFIX}/* (mode: ${MODE}) =="
echo "(field names only are printed — never values)"
echo

# --- internal-auth (ID-004..007; unsafe_default rows -> generated) -------------
# INTERNAL_SERVICE_KEY must EQUAL INTERNAL_SERVICE_TOKEN (two names, one
# secret — see matrix ID-005), so resolve the token first.
ensure_doc internal-auth
put_doc_metadata internal-auth "Identity" "ID-004,ID-005,ID-006,ID-007"
if [ "${MODE}" = "seed" ]; then
  IST="$(get_field internal-auth INTERNAL_SERVICE_TOKEN)"
  if is_placeholder "${IST}"; then
    IST="$(gen_hex32)"
    write_field internal-auth INTERNAL_SERVICE_TOKEN "${IST}"
    say "generated" "INTERNAL_SERVICE_TOKEN" "(${PREFIX}/internal-auth)"
  else
    say "present" "INTERNAL_SERVICE_TOKEN" "(${PREFIX}/internal-auth)"
  fi
  ISK="$(get_field internal-auth INTERNAL_SERVICE_KEY)"
  if is_placeholder "${ISK}"; then
    write_field internal-auth INTERNAL_SERVICE_KEY "${IST}"
    say "generated" "INTERNAL_SERVICE_KEY" "(== INTERNAL_SERVICE_TOKEN)"
  else
    say "present" "INTERNAL_SERVICE_KEY" "(${PREFIX}/internal-auth)"
  fi
else
  seed_field internal-auth INTERNAL_SERVICE_TOKEN hex32 required
  seed_field internal-auth INTERNAL_SERVICE_KEY hex32 required
fi
seed_field internal-auth INTERNAL_AI_TOKEN hex32 required
seed_field internal-auth AIVO_INTERNAL_SECRET hex32 required
# Shared secret for the staging /api/__test__ fixture-control routes
# (docs/ops/staging-fixture-routes.md). STAGING-ONLY by construction:
# values-production.yaml neither sets the *_TEST_MODE flags nor references
# this field, so it is not seeded (and never check-required) for production.
if [ "${ENVIRONMENT}" = "staging" ]; then
  seed_field internal-auth FIXTURE_AUTH_TOKEN hex32 required
fi

# --- identity (ID-001/002/003/009/012/013/016) ----------------------------------
ensure_doc identity
put_doc_metadata identity "Identity" "ID-001,ID-002,ID-003,ID-009,ID-012,ID-013,ID-016,ID-018,ID-019,ID-022"
seed_field identity AUTH_SECRET hex32 required
seed_field identity COOKIE_SECRET hex32 required
# ID-026 — signs the post-login surface-routing cookie; identity-svc skips
# the cookie (logged) when absent, but provision it so routing works.
seed_field identity SURFACE_COOKIE_SECRET hex32 required
# 64 hex characters (32 bytes): packages/security/src/mfa-crypto.ts refuses any
# other shape at boot, so a base64 value would crash-loop every MFA reader.
seed_field identity MFA_ENCRYPTION_KEY hex32 required

# JWT RS256 keypair — both-or-neither; a half-pair breaks every verifier.
JWT_PRIV="$(get_field identity JWT_PRIVATE_KEY)"
JWT_PUB="$(get_field identity JWT_PUBLIC_KEY)"
if is_placeholder "${JWT_PRIV}" && is_placeholder "${JWT_PUB}"; then
  if [ "${MODE}" = "check" ]; then
    say "MISSING" "JWT_PRIVATE_KEY" "(${PREFIX}/identity) — required"
    say "MISSING" "JWT_PUBLIC_KEY" "(${PREFIX}/identity) — required"
    FAIL=1
  else
    TMPD="$(mktemp -d)"
    trap 'rm -rf "${TMPD}"' EXIT
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "${TMPD}/jwt.pem" 2>/dev/null
    openssl pkey -in "${TMPD}/jwt.pem" -pubout -out "${TMPD}/jwt.pub" 2>/dev/null
    write_field identity JWT_PRIVATE_KEY "$(cat "${TMPD}/jwt.pem")"
    write_field identity JWT_PUBLIC_KEY "$(cat "${TMPD}/jwt.pub")"
    rm -rf "${TMPD}"
    trap - EXIT
    say "generated" "JWT_PRIVATE_KEY" "(${PREFIX}/identity) — RS256 2048"
    say "generated" "JWT_PUBLIC_KEY" "(${PREFIX}/identity)"
  fi
elif is_placeholder "${JWT_PRIV}" || is_placeholder "${JWT_PUB}"; then
  say "ERROR" "JWT_PRIVATE_KEY/JWT_PUBLIC_KEY" "(half-pair present — refusing to generate; fix or clear both)"
  FAIL=1
else
  say "present" "JWT_PRIVATE_KEY" "(${PREFIX}/identity)"
  say "present" "JWT_PUBLIC_KEY" "(${PREFIX}/identity)"
fi

seed_field identity GOOGLE_CLIENT_ID operator required
seed_field identity GOOGLE_CLIENT_SECRET operator required
seed_field identity SCIM_TOKEN operator prod-only
# SEC-2: identity-svc's own ExternalSecret names this field (it no longer
# rides the fleet-wide aivo-common-env extract), so it must EXIST — empty means
# "zip fallback disabled" (services/identity-svc zip-lookup-fallback.ts).
seed_field identity GEOCODIO_API_KEY operator-or-empty optional
# Clerk adult auth (ADR 0022, ID-017/018/019/021/022). Optional while the
# rollout is dark (AUTH_PROVIDER=legacy); identity-svc refuses to boot in
# Clerk mode without them, so flipping the mode is what makes them
# load-bearing. One Clerk instance PER environment — never share sk_ keys
# across envs (docs/auth/clerk-dashboard-configuration.md). CLERK_ISSUER and
# the publishable key ride the same identity document so aivo-common-env
# delivers them to identity-svc AND web pods; the one-click seeding workflow
# (.github/workflows/seed-clerk-vault.yml) derives the issuer from the
# publishable key so it can never disagree with the real instance.
seed_field identity CLERK_SECRET_KEY operator optional
seed_field identity CLERK_JWT_KEY operator optional
seed_field identity CLERK_WEBHOOK_SIGNING_SECRET operator optional
seed_field identity CLERK_ISSUER operator optional
seed_field identity NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY operator optional
# Method-capability manifest (spec/03) — produced by clerk_verify_instance.py
# --capabilities-out in the seeding workflow. Not a secret (names/status only)
# but it rides the same identity document so aivo-common-env delivers it to
# the web pods as CLERK_METHOD_CAPABILITIES: the start screens' capability
# contract withdraws any method the manifest does not certify ("uncertified
# means absent"). A stale manifest (>7 days) is treated as uncertified.
seed_field identity CLERK_METHOD_CAPABILITIES operator refresh-optional

# --- ai (AI-001/002/004, AISEC-001, STORE-010) ----------------------------------
ensure_doc ai
put_doc_metadata ai "AI Platform,Security" "AI-001,AI-002,AI-004,AISEC-001,STORE-010"
seed_field ai ANTHROPIC_API_KEY operator required
seed_field ai OPENAI_API_KEY operator required
# SEC-2: ai-svc's own ExternalSecret names this field (ai-common-secrets and
# aivo-common-env are no longer mounted), so it must EXIST — empty means "no
# Gemini fallback" (ai_svc routes/health.py reports it unconfigured).
seed_field ai GEMINI_API_KEY operator-or-empty optional
seed_field ai AZURE_SPEECH_KEY operator optional
seed_field ai AZURE_OPENAI_API_KEY operator optional
seed_field ai SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY b64 required
# KES key name from terraform (infra/terraform/envs/<env> output kms_key_names)
seed_field ai SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID operator required

# --- billing (BILL-001/002/003/006) ----------------------------------------------
ensure_doc billing
put_doc_metadata billing "Billing" "BILL-001,BILL-002,BILL-003,BILL-006"
seed_field billing STRIPE_SECRET_KEY operator required
seed_field billing STRIPE_WEBHOOK_SECRET operator required
seed_field billing STRIPE_PUBLISHABLE_KEY operator required
# BILL-006: reachable in production through the web checkout country selector
# (apps/web gateways.ts — in->razorpay, ke->mpesa, no feature flag), so
# production requires them; staging uses sandbox creds or skips.
seed_field billing RAZORPAY_KEY_ID operator prod-only
seed_field billing RAZORPAY_KEY_SECRET operator prod-only
seed_field billing RAZORPAY_WEBHOOK_SECRET operator prod-only
seed_field billing MPESA_CONSUMER_KEY operator prod-only
seed_field billing MPESA_CONSUMER_SECRET operator prod-only
seed_field billing MPESA_WEBHOOK_SECRET operator prod-only

# --- comms (COMM-001..006, COMM-008) ----------------------------------------------
ensure_doc comms
put_doc_metadata comms "Comms/Lifecycle" "COMM-001,COMM-002,COMM-003,COMM-004,COMM-005,COMM-006,COMM-008,COMM-009,COMM-010"
seed_field comms POSTMARK_API_TOKEN operator required
seed_field comms POSTMARK_WEBHOOK_SECRET hex32 required
# COMM-009 — SendGrid (second transactional-email provider; failover partner
# to Postmark). The chart's externalSecrets block references this field, so it
# must exist even before an operator supplies the real SG. key.
seed_field comms SENDGRID_API_KEY operator-or-empty optional
# COMM-010 — SendGrid Signed Event Webhook verification key (base64 DER from
# the SendGrid console). Seeded empty for the same externalSecrets reason;
# empty means comms-svc rejects every sendgrid event post with 401.
seed_field comms SENDGRID_WEBHOOK_PUBLIC_KEY operator-or-empty optional
seed_field comms MAILGUN_WEBHOOK_SIGNING_KEY operator optional
seed_field comms TWILIO_ACCOUNT_SID operator prod-only
seed_field comms TWILIO_AUTH_TOKEN operator prod-only
seed_field comms TWILIO_FROM_NUMBER operator prod-only
seed_field comms APNS_PRIVATE_KEY operator prod-only
seed_field comms APNS_KEY_ID operator prod-only
seed_field comms APNS_TEAM_ID operator prod-only
# APNS_BUNDLE_ID value MUST be the iOS bundle id "com.aivolearning.aivo"
# (packages/mobile-store-contract APNS_TOPIC) — NOT the Android package
# com.aivo.mobile; APNs rejects a non-iOS topic.
seed_field comms APNS_BUNDLE_ID operator prod-only
seed_field comms FCM_SERVICE_ACCOUNT_JSON operator prod-only
seed_field comms AIVO_SNS_WEBHOOK_SECRET hex32 optional

# --- integration (ID-014/015, INT-021) ---------------------------------------------
ensure_doc integration
put_doc_metadata integration "Identity" "ID-014,ID-015,INT-021,INT-022"
seed_field integration LTI_SESSION_SECRET hex32 required
seed_field integration CLEVER_CLIENT_ID operator prod-only
seed_field integration CLEVER_CLIENT_SECRET operator prod-only
seed_field integration CLASSLINK_CLIENT_ID operator prod-only
seed_field integration CLASSLINK_CLIENT_SECRET operator prod-only
# IX04 (ID-014) — LTI tool signing key: RS256 PKCS8 PEM that signs deep-link
# responses and AGS client assertions (integration-svc boot-env.ts requires it
# in production). Generated once and never regenerated while present; rotate
# through LTI_PRIVATE_KEY_PREVIOUS (services/integration-svc/src/lti/keys.ts).
# Reaches integration-svc via the dataFrom-extract Secrets (aivo-common-env,
# integration-svc-secrets), not the chart's fleet-wide remoteRef list.
LTI_PEM="$(get_field integration LTI_PRIVATE_KEY)"
if is_placeholder "${LTI_PEM}"; then
  if [ "${MODE}" = "check" ]; then
    say "MISSING" "LTI_PRIVATE_KEY" "(${PREFIX}/integration) — required"
    FAIL=1
  else
    TMPD="$(mktemp -d)"
    trap 'rm -rf "${TMPD}"' EXIT
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "${TMPD}/lti.pem" 2>/dev/null
    write_field integration LTI_PRIVATE_KEY "$(cat "${TMPD}/lti.pem")"
    rm -rf "${TMPD}"
    trap - EXIT
    say "generated" "LTI_PRIVATE_KEY" "(${PREFIX}/integration) — RS256 2048 PKCS8"
  fi
else
  say "present" "LTI_PRIVATE_KEY" "(${PREFIX}/integration)"
fi
# Origins a validated LTI launch's target_link_uri may point at (comma list,
# e.g. https://app.aivolearning.com); boot-env.ts requires it in production.
seed_field integration LTI_TARGET_ORIGIN_ALLOWLIST operator required
# INT-022 — Schoology OAuth app (assignment creation + grade passback on
# Schoology connections). Empty = Schoology not configured.
seed_field integration SCHOOLOGY_CLIENT_ID operator-or-empty optional
seed_field integration SCHOOLOGY_CLIENT_SECRET operator-or-empty optional

# --- security (SEC-001) -------------------------------------------------------------
# Required by the matrix in production only, but generation is free — seed it
# in both envs so the chart's ExternalSecret data block stays uniform.
ensure_doc security
put_doc_metadata security "Security" "SEC-001"
seed_field security AUDIT_LOG_SIGNING_KEY hex32 required

# --- observability (OBS-001/002/003) --------------------------------------------------
ensure_doc observability
put_doc_metadata observability "Platform/DevOps" "OBS-001,OBS-002,OBS-003"
seed_field observability SENTRY_DSN operator required
seed_field observability PAGERDUTY_DIRECT_ROUTING_KEY operator prod-only
seed_field observability OPSGENIE_DIRECT_API_KEY operator prod-only

# --- platform-admin (CF-004) ------------------------------------------------------------
ensure_doc platform-admin
put_doc_metadata platform-admin "Platform/DevOps" "CF-004"
# CF_ACCESS_AUD: terraform -chdir=infra/cloudflare output platform_admin_access_aud
seed_field platform-admin CF_ACCESS_AUD operator prod-only
seed_field platform-admin PLATFORM_SESSION_KEY hex32 required

# --- service-keys/<service> (SEC-2 signed service tokens) ---------------------------
# One Ed25519 key pair per calling service, in its OWN document so a service's
# ExternalSecret can read its private key and nothing else:
#   SERVICE_SIGNING_KEY          PKCS8 PEM — secret; delivered ONLY to that
#                                service (values-<env>-<service>.yaml
#                                externalSecrets.data). EMPTY until activated.
#   SERVICE_SIGNING_KEY_PENDING  the same private key, parked until activation;
#                                no ExternalSecret reads it.
#   SERVICE_PUBLIC_KEY           SPKI PEM — public; the operator assembles every
#                                service's into SERVICE_PUBLIC_KEYS_JSON
#                                (docs/security/secret-rotation-2026-11.md §4).
#
# TWO PHASES, because a receiver REFUSES a signed token it cannot verify
# (packages/security resolveServiceIdentity never falls back to the static
# secret): no caller may hold a usable signing key before every receiver
# runs with the published public keys.
#   seed (default)            generate the pair; write the public half and the
#                             PENDING private half; write SERVICE_SIGNING_KEY
#                             EMPTY, so each service's ExternalSecret resolves
#                             (a missing field would stall its whole sync) while
#                             callers keep sending only the static token.
#   --activate-service-keys   after SERVICE_PUBLIC_KEYS_JSON is deployed: move
#                             PENDING into SERVICE_SIGNING_KEY (stdin to stdin,
#                             never printed) and clear PENDING; ESO + the
#                             reloader then roll the callers onto signed tokens.
# Never regenerated while a key exists: rotating a service key is the runbook's
# publish-next-then-switch order, not a re-run of this script.
# Keep this list equal to the services whose values files reference
# service-keys/<service> (scripts/ci/check-secret-scoping.mjs fails on a
# reference this list does not cover — SCOPE-UNSEEDED-FIELD).
SERVICE_KEY_SERVICES=(admin-svc alerts-proxy-svc assessment-svc audit-svc billing-svc comms-svc data-governance-svc engagement-svc family-svc homework-svc i18n-svc identity-svc iep-svc integration-svc learning-svc math-recognizer-svc problem-session-svc recommendation-svc reports-svc research-svc responsible-ai-svc science-solver-svc speech-eval-svc status-page-svc subject-brain-svc tenant-svc tutor-svc)
for svc in "${SERVICE_KEY_SERVICES[@]}"; do
  area="service-keys/${svc}"
  ensure_doc "${area}"
  put_doc_metadata "${area}" "Platform/Security" "SEC-2"
  SK_ACTIVE="$(get_field "${area}" SERVICE_SIGNING_KEY)"
  SK_PENDING="$(get_field "${area}" SERVICE_SIGNING_KEY_PENDING)"
  SK_PUB="$(get_field "${area}" SERVICE_PUBLIC_KEY)"
  if ! is_placeholder "${SK_ACTIVE}" && ! is_placeholder "${SK_PUB}"; then
    say "present" "SERVICE_SIGNING_KEY" "(${PREFIX}/${area}) — active"
  elif ! is_placeholder "${SK_PENDING}" && ! is_placeholder "${SK_PUB}"; then
    if [ "${ACTIVATE_SERVICE_KEYS}" -eq 1 ]; then
      write_field "${area}" SERVICE_SIGNING_KEY "${SK_PENDING}"
      write_field "${area}" SERVICE_SIGNING_KEY_PENDING ""
      say "activated" "SERVICE_SIGNING_KEY" "(${PREFIX}/${area}) — pending key moved into place"
    else
      say "pending" "SERVICE_SIGNING_KEY" "(${PREFIX}/${area}) — generated, not active (run --activate-service-keys after SERVICE_PUBLIC_KEYS_JSON is deployed)"
    fi
  elif is_placeholder "${SK_ACTIVE}" && is_placeholder "${SK_PENDING}" && is_placeholder "${SK_PUB}"; then
    if [ "${MODE}" = "check" ]; then
      say "MISSING" "SERVICE_SIGNING_KEY" "(${PREFIX}/${area}) — required (the service's ExternalSecret names it)"
      FAIL=1
    else
      TMPD="$(mktemp -d)"
      trap 'rm -rf "${TMPD}"' EXIT
      openssl genpkey -algorithm ed25519 -out "${TMPD}/svc.pem" 2>/dev/null
      openssl pkey -in "${TMPD}/svc.pem" -pubout -out "${TMPD}/svc.pub" 2>/dev/null
      write_field "${area}" SERVICE_PUBLIC_KEY "$(cat "${TMPD}/svc.pub")"
      write_field "${area}" SERVICE_SIGNING_KEY_PENDING "$(cat "${TMPD}/svc.pem")"
      write_field "${area}" SERVICE_SIGNING_KEY ""
      rm -rf "${TMPD}"
      trap - EXIT
      say "generated" "SERVICE_SIGNING_KEY" "(${PREFIX}/${area}) — Ed25519, PENDING (inactive until --activate-service-keys)"
    fi
  else
    say "ERROR" "SERVICE_SIGNING_KEY" "(${PREFIX}/${area}) inconsistent key fields — refusing to touch them; fix or clear all three"
    FAIL=1
  fi
done

echo
echo "NOTE: secret/${PREFIX}/platform and secret/${PREFIX}/storage/* are"
echo "      terraform-owned (infra/terraform/envs/${ENVIRONMENT}) and are not"
echo "      touched by this script."
echo
if [ "${FAIL}" -ne 0 ]; then
  echo "RESULT: INCOMPLETE — fields listed MISSING/REJECT above still need real values."
  echo "        Re-run with AIVO_SECRET_<FIELD> set (values are read, never printed)."
  exit 1
fi
echo "RESULT: OK — every field for ${ENVIRONMENT} is present (or scaffolded per policy)."
