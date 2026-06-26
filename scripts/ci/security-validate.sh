#!/usr/bin/env bash
# =============================================================================
# security-validate.sh
# -----------------------------------------------------------------------------
# Local/CI security + anti-pattern gate. Two layers:
#
#   1. Anti-pattern guard (ALWAYS runs, no external tools): fails closed if the
#      CI/CD surface reintroduces an unsafe legacy pattern that this pipeline
#      explicitly rejects (see docs/devops/source-pipeline-comparison.md):
#        - `db:push --force` anywhere in workflows/scripts (forceful schema sync)
#        - a mutable image tag (:latest/:main/:stable/:rolling) used in a deploy
#          (kubectl/kustomize/helm) context
#        - `--insecure` / `--disable-tls` style flags
#      Comments are ignored so documentation of the anti-patterns is allowed.
#
#   2. Scanner layer (skip-if-missing, block-if-present): gitleaks (secrets) and
#      trivy fs (HIGH+CRITICAL deps/vulns). Missing scanners are reported, not
#      failed — the GitHub `security.yml` workflow runs the authoritative,
#      blocking versions of these in CI.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
cd "${REPO_ROOT}"

FAILURES=()
have() { command -v "$1" >/dev/null 2>&1; }

# --- 1. anti-pattern guard ---------------------------------------------------
# Strip comments (# ...) before matching so we don't flag intentional docs.
scan() { # description  regex  [paths...]
  local desc="$1" rx="$2"; shift 2
  local hits
  # --exclude this guard itself (it contains the patterns as regex literals) and
  # strip commented lines so documenting an anti-pattern is allowed.
  hits="$(grep -RInE --exclude='security-validate.sh' "${rx}" "$@" 2>/dev/null \
    | grep -vE '^[^:]+:[0-9]+:\s*#' || true)"
  if [ -n "${hits}" ]; then
    echo "ANTI-PATTERN: ${desc}" >&2
    echo "${hits}" | sed 's/^/    /' >&2
    FAILURES+=("${desc}")
  fi
}

echo "### anti-pattern guard"
scan "forceful schema push (db:push --force)" 'db:push[^#]*--force' .github/workflows scripts
scan "mutable image tag in a deploy context" \
  '(kubectl|kustomize|helm)[^#]*:(latest|main|stable|rolling)\b' .github/workflows scripts
scan "TLS verification disabled" '(--insecure(-skip-tls-verify)?|--disable-tls|NODE_TLS_REJECT_UNAUTHORIZED=0)' \
  .github/workflows scripts
[ "${#FAILURES[@]}" -eq 0 ] && echo "  OK no rejected patterns found"

# --- 2. scanner layer --------------------------------------------------------
echo "### secret scan (gitleaks)"
if have gitleaks; then
  if ! gitleaks detect --no-banner --redact -c .gitleaks.toml; then FAILURES+=("gitleaks: findings"); fi
else
  echo "  SKIP gitleaks (not installed — security.yml runs the blocking scan in CI)"
fi

echo "### dependency/vuln scan (trivy fs)"
if have trivy; then
  if ! trivy fs --quiet --severity HIGH,CRITICAL --exit-code 1 --ignore-unfixed .; then
    FAILURES+=("trivy fs: HIGH/CRITICAL findings")
  fi
else
  echo "  SKIP trivy (not installed — security.yml runs the blocking scan in CI)"
fi

echo
if [ "${#FAILURES[@]}" -gt 0 ]; then
  echo "SECURITY VALIDATION FAILED:" >&2
  for f in "${FAILURES[@]}"; do echo "  - ${f}" >&2; done
  exit 1
fi
echo "security-validate: no rejected patterns; available scanners clean."
