#!/usr/bin/env bash
# =============================================================================
# validate-workflows.sh
# -----------------------------------------------------------------------------
# Static-validation suite for the CI/CD surface. Each tool runs only if it is
# installed (command -v). A missing tool is reported as SKIP and does NOT fail
# the run. A tool that runs and reports errors DOES fail the run (fail-closed).
#
# Tools:
#   actionlint  on .github/workflows/*.yml
#   sh-lint     (shellcheck) on scripts/ shell files
#   yamllint    (only if a yamllint config is present)
#   hadolint     docker/Dockerfile.*  +  apps/*/Dockerfile
#   helm lint + helm template   infra/helm/aivo-service
#   kubeconform  on the helm-rendered manifests
#   node --check on every *.mjs under scripts/
#
# Exit non-zero if any tool ran and failed.
# =============================================================================
set -euo pipefail

# Resolve repo root from this script's location (scripts/ci/validate-workflows.sh).
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
cd "${REPO_ROOT}"

PASS=()
SKIP=()
FAIL=()

note_pass() { PASS+=("$1"); printf 'PASS %s\n' "$1"; }
note_skip() { SKIP+=("$1"); printf 'SKIP %s (not installed)\n' "$1"; }
note_fail() { FAIL+=("$1"); printf 'FAIL %s\n' "$1" >&2; }

have() { command -v "$1" >/dev/null 2>&1; }

# --- actionlint --------------------------------------------------------------
if have actionlint; then
  if [ -d ".github/workflows" ]; then
    if actionlint; then note_pass "actionlint"; else note_fail "actionlint"; fi
  else
    note_skip "actionlint (no .github/workflows)"
  fi
else
  note_skip "actionlint"
fi

# --- reusable-workflow permission containment ----------------------------------
# GitHub rejects a caller workflow outright when a called reusable workflow's
# job requests more token scope than the caller grants; actionlint does not
# model it. Needs node + python3 (PyYAML), like the workflow graph tests.
if have node && have python3; then
  if node scripts/ci/check-reusable-workflow-permissions.mjs; then
    note_pass "reusable-workflow-permissions"
  else
    note_fail "reusable-workflow-permissions"
  fi
else
  note_skip "reusable-workflow-permissions (node/python3)"
fi

# --- shellcheck --------------------------------------------------------------
if have shellcheck; then
  # Lint the CI/CD script surface authored here (NUL-safe). Legacy top-level
  # scripts/*.sh predate this pipeline and are out of scope for this gate.
  sh_files=()
  for d in scripts/ci scripts/deploy scripts/smoke scripts/rollback scripts/migrations; do
    [ -d "${d}" ] || continue
    while IFS= read -r -d '' f; do sh_files+=("$f"); done \
      < <(find "${d}" -type f -name '*.sh' -print0)
  done
  if [ "${#sh_files[@]}" -eq 0 ]; then
    note_skip "shellcheck (no scripts/**/*.sh)"
  elif shellcheck --severity=warning "${sh_files[@]}"; then
    note_pass "shellcheck"
  else
    note_fail "shellcheck"
  fi
else
  note_skip "shellcheck"
fi

# --- yamllint (config-gated) -------------------------------------------------
if have yamllint; then
  yaml_cfg=""
  for cand in .yamllint .yamllint.yml .yamllint.yaml; do
    if [ -f "${cand}" ]; then yaml_cfg="${cand}"; break; fi
  done
  if [ -n "${yaml_cfg}" ]; then
    # Scope to the CI/CD YAML surface authored here (workflows, actions, the
    # service registry, and the helm/k8s deploy targets). The broader monorepo
    # YAML predates this pipeline and is out of scope for this gate.
    yaml_targets=()
    for t in .github/workflows .github/actions ci infra/helm/aivo-service infra/k8s/web; do
      [ -e "${t}" ] && yaml_targets+=("${t}")
    done
    if [ "${#yaml_targets[@]}" -eq 0 ]; then
      note_skip "yamllint (no targets)"
    elif yamllint -c "${yaml_cfg}" "${yaml_targets[@]}"; then
      note_pass "yamllint"
    else
      note_fail "yamllint"
    fi
  else
    note_skip "yamllint (no config)"
  fi
else
  note_skip "yamllint"
fi

# --- hadolint ----------------------------------------------------------------
if have hadolint; then
  docker_files=()
  while IFS= read -r -d '' f; do docker_files+=("$f"); done \
    < <(find docker -maxdepth 1 -type f -name 'Dockerfile.*' -print0 2>/dev/null)
  while IFS= read -r -d '' f; do docker_files+=("$f"); done \
    < <(find apps -maxdepth 2 -type f -name 'Dockerfile' -print0 2>/dev/null)
  if [ "${#docker_files[@]}" -eq 0 ]; then
    note_skip "hadolint (no Dockerfiles)"
  elif hadolint --failure-threshold error "${docker_files[@]}"; then
    # Block on errors; style/info findings are reported by .hadolint.yaml config
    # but do not fail the gate (the shared Dockerfiles are multi-stage and
    # intentionally keep some apk/apt patterns).
    note_pass "hadolint"
  else
    note_fail "hadolint"
  fi
else
  note_skip "hadolint"
fi

# --- helm lint + template (render once, reused by kubeconform) ---------------
HELM_CHART="infra/helm/aivo-service"
RENDERED=""
if have helm; then
  if [ -d "${HELM_CHART}" ]; then
    helm_ok=1
    # The chart fails closed without a full image.repository + digest, so the
    # validation render must supply representative values (mirrors what CI pins
    # from ci/components.json at deploy time).
    if ! helm lint "${HELM_CHART}" \
      --set serviceName=validate-svc \
      --set image.repository=ghcr.io/artpromedia/aivo-validate-svc \
      --set image.digest="sha256:0000000000000000000000000000000000000000000000000000000000000000"; then
      helm_ok=0
    fi
    RENDERED="$(mktemp)"
    if helm template validate "${HELM_CHART}" \
      --set serviceName=validate-svc \
      --set image.repository=ghcr.io/artpromedia/aivo-validate-svc \
      --set image.digest="sha256:0000000000000000000000000000000000000000000000000000000000000000" \
      >"${RENDERED}"; then
      :
    else
      helm_ok=0
      RENDERED=""
    fi
    if [ "${helm_ok}" -eq 1 ]; then note_pass "helm lint/template"; else note_fail "helm lint/template"; fi
  else
    note_skip "helm (no ${HELM_CHART})"
  fi
else
  note_skip "helm"
fi

# --- kubeconform on rendered manifests --------------------------------------
if have kubeconform; then
  if [ -n "${RENDERED}" ] && [ -s "${RENDERED}" ]; then
    if kubeconform -strict -summary -ignore-missing-schemas "${RENDERED}"; then
      note_pass "kubeconform"
    else
      note_fail "kubeconform"
    fi
  else
    note_skip "kubeconform (no rendered manifests — helm did not run)"
  fi
else
  note_skip "kubeconform"
fi
[ -n "${RENDERED}" ] && rm -f "${RENDERED}"

# --- node --check on every .mjs ---------------------------------------------
if have node; then
  mjs_files=()
  while IFS= read -r -d '' f; do mjs_files+=("$f"); done \
    < <(find scripts -type f -name '*.mjs' -print0)
  if [ "${#mjs_files[@]}" -eq 0 ]; then
    note_skip "node --check (no *.mjs)"
  else
    node_ok=1
    for f in "${mjs_files[@]}"; do
      if ! node --check "${f}"; then
        echo "ERROR: node --check failed for ${f}" >&2
        node_ok=0
      fi
    done
    if [ "${node_ok}" -eq 1 ]; then note_pass "node --check"; else note_fail "node --check"; fi
  fi
else
  note_skip "node"
fi

# --- summary -----------------------------------------------------------------
echo
echo "==================== validate-workflows summary ===================="
printf 'PASS: %d  SKIP: %d  FAIL: %d\n' "${#PASS[@]}" "${#SKIP[@]}" "${#FAIL[@]}"
if [ "${#FAIL[@]}" -gt 0 ]; then
  printf 'FAILED checks: %s\n' "${FAIL[*]}" >&2
  exit 1
fi
echo "All installed validators passed."
