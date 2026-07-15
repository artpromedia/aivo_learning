#!/usr/bin/env bash
# =============================================================================
# secret-preflight.sh
# -----------------------------------------------------------------------------
# Fail-closed preflight that verifies the GitHub secrets/variables required for a
# deploy/migrate target are PRESENT and well-SHAPED before any cluster or DB
# mutation runs. It checks existence + format ONLY — it never prints, logs, or
# transmits a secret value. Output tokens per check:
#
#   FOUND          present and shape looks valid
#   MISSING        required but empty/unset
#   INVALID FORMAT present but fails a basic shape check (e.g. kubeconfig not base64)
#   UNAUTHORIZED   (reserved) connectivity/permission probe failed
#
# The workflow is responsible for mapping GitHub secrets -> env vars (so this
# script sees only opaque strings). See .github/workflows/secret-preflight.yml.
#
# Checks come from two sources:
#   1. The credential matrix (docs/devops/environment-credential-matrix.json):
#      every GitHub-provisioned credential marked required for the target
#      environment is checked for existence against the key inventories the
#      workflow passes in (GITHUB_SECRETS_JSON / GITHUB_VARS_JSON — only key
#      NAMES are inspected, values are never read beyond emptiness).
#   2. The semantic shape rules below (kubeconfig base64, Stripe key mode
#      prefix, …), which need the mapped values themselves.
#
# Usage:
#   ENVIRONMENT=staging|production scripts/ci/secret-preflight.sh
#
# Exit code: 0 only if every REQUIRED check is FOUND. Non-zero otherwise.
# =============================================================================
set -uo pipefail

ENVIRONMENT="${ENVIRONMENT:-staging}"
MATRIX_PATH="${MATRIX_PATH:-docs/devops/environment-credential-matrix.json}"
FAIL=0

# What THIS pipeline (deploy-staging.yml / deploy-production.yml + reusable-*)
# actually consumes from GitHub. Everything else in the credential matrix is
# owned elsewhere and must not fail a cluster deploy:
#   - CLOUDFLARE_* / TF_API_TOKEN  -> infra-plan.yml / infra-deploy.yml (own preflight)
#   - *_DATABASE_URL               -> migrations.yml (CI migrate only; cluster
#                                     deploys never touch the DB directly)
#   - STRIPE/ANTHROPIC/POSTMARK    -> runtime keys in the cluster's aivo-common-env,
#                                     validated fail-closed by the in-cluster
#                                     preflight (provision-prod-secrets.sh --check)
#   - EXPO_TOKEN                   -> mobile-* workflows
# Reporting below stays exhaustive; only these fail the deploy:
DEPLOY_PREREQS=" STAGING_KUBE_CONFIG PRODUCTION_KUBE_CONFIG GHCR_PAT "

say() { printf '%-15s %s\n' "$1" "$2"; }

is_deploy_prereq() { case " ${DEPLOY_PREREQS} " in *" $1 "*) return 0;; *) return 1;; esac; }

# present_nonempty NAME REQUIRED
# Reads the value from the environment by NAME without ever echoing it.
check_present() {
  local name="$1" required="$2"
  local value="${!name-}"
  if [ -z "${value}" ]; then
    if [ "${required}" = "required" ]; then
      say "MISSING" "${name}"; FAIL=1
    else
      say "opt-absent" "${name}"
    fi
    return
  fi
  say "FOUND" "${name}"
}

# check_base64 NAME — kubeconfigs are provided base64-encoded.
check_base64() {
  local name="$1"
  local value="${!name-}"
  if [ -z "${value}" ]; then say "MISSING" "${name}"; FAIL=1; return; fi
  if printf '%s' "${value}" | base64 -d >/dev/null 2>&1; then
    say "FOUND" "${name} (base64 ok)"
  else
    say "INVALID FORMAT" "${name} (not base64)"; FAIL=1
  fi
}

# check_prefix NAME EXPECTED_PREFIX — e.g. Stripe key matches the env's mode.
check_prefix() {
  local name="$1" prefix="$2"
  local value="${!name-}"
  if [ -z "${value}" ]; then say "MISSING" "${name}"; FAIL=1; return; fi
  case "${value}" in
    ${prefix}*) say "FOUND" "${name} (${prefix}…)";;
    *) say "INVALID FORMAT" "${name} (expected ${prefix}… for ${ENVIRONMENT})"; FAIL=1;;
  esac
}

# is_provisioned NAME — true when a non-empty same-named env var is set. The
# workflow maps every matrix-declared credential BY NAME (explicit secrets
# contract — no toJSON(secrets) blob), so an unprovisioned secret arrives as
# an empty string. Never prints a value.
is_provisioned() {
  local name="$1"
  [ -n "${!name-}" ]
}

# is_wired NAME — the env KEY exists at all (even empty). A matrix credential
# whose key is entirely UNSET was never mapped in secret-preflight.yml's env
# block — that is a wiring bug in this gate, and it must fail loudly instead
# of reading as a mere MISSING secret.
is_wired() {
  local name="$1"
  [ "${!name+x}" = "x" ]
}

echo "== AIVO secret preflight :: environment=${ENVIRONMENT} =="
echo "(existence + format only — no secret values are printed)"
echo

echo "-- Matrix-declared GitHub credentials (${MATRIX_PATH}) --"
# Enumerate every credential the matrix marks as provisioned via GitHub
# (githubSecretName set), required for this environment, and not optional.
# Bundled names ("A / B (note)") expand the same way check-env.mjs expands
# them. Mobile-release credentials (EXPO_TOKEN et al) bind their own mobile-*
# Environments and are not deploy prerequisites, so they are skipped here (the
# hardcoded section below still reports them as optional).
if [ -f "${MATRIX_PATH}" ] && command -v jq >/dev/null 2>&1; then
  matrix_names="$(jq -r --arg env "${ENVIRONMENT}" '
    .credentials[]
    | select(.githubSecretName != null)
    | select(.status != "optional")
    | select((.requiredEnvironments // []) | index($env))
    | select(((.githubEnvironment // "") | test("mobile")) | not)
    | .githubSecretName
  ' "${MATRIX_PATH}" |
    sed 's/([^)]*)/ /g' | tr '/,' '\n' | tr -d ' \t' |
    grep -E '^[A-Z][A-Z0-9_]*$' | sort -u)"
  while IFS= read -r name; do
    [ -n "${name}" ] || continue
    case "${name}" in
      GITHUB_TOKEN) continue ;; # provided automatically by Actions
      STAGING_*) [ "${ENVIRONMENT}" = "staging" ] || continue ;;
      PRODUCTION_*) [ "${ENVIRONMENT}" = "production" ] || continue ;;
    esac
    if is_provisioned "${name}"; then
      say "FOUND" "${name}"
    elif ! is_wired "${name}" && is_deploy_prereq "${name}"; then
      say "MISSING" "${name} (matrix credential not wired into secret-preflight.yml — add it to the workflow_call secrets + env blocks)"
      FAIL=1
    elif is_deploy_prereq "${name}"; then
      say "MISSING" "${name} (deploy prerequisite for ${ENVIRONMENT})"
      FAIL=1
    else
      # Real credential, wrong gate: its consuming workflow (infra/migrations/
      # mobile) or the in-cluster preflight owns the fail-closed check.
      say "absent" "${name} (owned by its consuming workflow / cluster secret — not a deploy prerequisite)"
    fi
  done <<<"${matrix_names}"
else
  # Fail closed: without the matrix (or jq) we cannot enumerate what is
  # required, and "couldn't check" must never read as "checked and passed".
  say "MISSING" "credential matrix (${MATRIX_PATH}) or jq unavailable"
  FAIL=1
fi

echo
echo "-- Cluster & registry --"
if [ "${ENVIRONMENT}" = "production" ]; then
  check_base64 PRODUCTION_KUBE_CONFIG
  # CI migrations are a separate, consciously-unwired path (migrations.yml);
  # the cluster deploy itself never dials the DB. Report, don't fail.
  check_present PRODUCTION_DATABASE_URL optional
else
  check_base64 STAGING_KUBE_CONFIG
  check_present STAGING_DATABASE_URL optional
fi
check_present GHCR_PULL_TOKEN optional   # only if rotating ghcr-pull-secret via CI

echo
echo "-- Cloudflare / Terraform (owned by infra-plan/infra-deploy, which preflight themselves) --"
check_present CLOUDFLARE_API_TOKEN optional
check_present CLOUDFLARE_ACCOUNT_ID optional
check_present TF_API_TOKEN optional

echo
echo "-- Provider keys (runtime copies live in the cluster's aivo-common-env; --"
echo "--  the in-cluster preflight owns their fail-closed check. Shape-checked --"
echo "--  here ONLY when a GitHub copy is provisioned: staging must be TEST mode) --"
if [ -n "${STRIPE_SECRET_KEY-}" ]; then
  if [ "${ENVIRONMENT}" = "production" ]; then
    check_prefix STRIPE_SECRET_KEY "sk_live_"
  else
    check_prefix STRIPE_SECRET_KEY "sk_test_"
  fi
else
  say "opt-absent" "STRIPE_SECRET_KEY (cluster-side runtime secret)"
fi
check_present ANTHROPIC_API_KEY optional
check_present POSTMARK_API_TOKEN optional

echo
echo "-- Mobile (only when releasing) --"
check_present EXPO_TOKEN optional

echo
if [ "${FAIL}" -ne 0 ]; then
  echo "RESULT: FAIL — one or more required secrets are MISSING or INVALID for ${ENVIRONMENT}."
  echo "Provision them in the matching GitHub Environment (${ENVIRONMENT}) before deploying."
  exit 1
fi
echo "RESULT: PASS — required secrets present and well-formed for ${ENVIRONMENT}."
