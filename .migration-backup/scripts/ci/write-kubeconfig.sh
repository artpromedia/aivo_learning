#!/usr/bin/env bash
# =============================================================================
# write-kubeconfig.sh — the ONE way CI materializes a kubeconfig from a secret.
# -----------------------------------------------------------------------------
# Accepts either raw kubeconfig YAML or base64-encoded kubeconfig content in
# the named environment variable, validates the rendered document against the
# required kubeconfig structure, and writes it with mode 0600.
#
#   bash scripts/ci/write-kubeconfig.sh [ENV_VAR_NAME] [OUTPUT_PATH]
#     ENV_VAR_NAME  defaults to KUBE_CONFIG
#     OUTPUT_PATH   defaults to $HOME/.kube/config
#
# Guarantees (all fail-closed):
#   - the secret value is NEVER printed, echoed, or traced (xtrace is forced
#     off inside every function that touches the value);
#   - a document missing any of apiVersion, kind: Config, clusters, contexts,
#     users, or current-context is rejected — partial kubeconfigs never land;
#   - temporary files are created 0600 under a 0700 private directory and are
#     securely removed (shred when available) on every exit path;
#   - an empty or unset secret is a hard error;
#   - input that is neither valid base64 kubeconfig data nor raw kubeconfig
#     YAML is a hard error.
#
# The file is sourceable: secret-preflight.sh reuses
# materialize_kubeconfig_value / kubeconfig_looks_valid so the preflight gate
# and the deploy path can never disagree about what a valid secret is.
# =============================================================================

# cleanup_sensitive_file PATH — best-effort secure removal of a secret file.
cleanup_sensitive_file() {
  local path="${1:-}"
  if [ -n "${path}" ] && [ -e "${path}" ]; then
    if command -v shred >/dev/null 2>&1; then
      shred -u -- "${path}" 2>/dev/null || rm -f -- "${path}"
    else
      rm -f -- "${path}"
    fi
  fi
}

# cleanup_sensitive_dir DIR — securely remove every file in DIR, then DIR.
cleanup_sensitive_dir() {
  local dir="${1:-}"
  if [ -n "${dir}" ] && [ -d "${dir}" ]; then
    local f
    for f in "${dir}"/*; do
      [ -e "${f}" ] && cleanup_sensitive_file "${f}"
    done
    rmdir -- "${dir}" 2>/dev/null || rm -rf -- "${dir}"
  fi
}

# kubeconfig_looks_valid PATH — structural validation. Every required top-level
# section must be present; a partial kubeconfig is as unusable as garbage.
kubeconfig_looks_valid() {
  local path="$1"
  [ -s "${path}" ] || return 1
  grep -Eq '^[[:space:]]*apiVersion:[[:space:]]*v1([[:space:]]|$)' "${path}" &&
    grep -Eq '^[[:space:]]*kind:[[:space:]]*Config([[:space:]]|$)' "${path}" &&
    grep -Eq '^[[:space:]]*clusters:' "${path}" &&
    grep -Eq '^[[:space:]]*contexts:' "${path}" &&
    grep -Eq '^[[:space:]]*users:' "${path}" &&
    grep -Eq '^[[:space:]]*current-context:[[:space:]]*[^[:space:]]' "${path}"
}

# materialize_kubeconfig_value VALUE OUT — decode-or-passthrough, validate.
# Never prints VALUE. Returns non-zero (and leaves OUT unusable) on failure.
materialize_kubeconfig_value() {
  { local xtrace_was_on=0; case "$-" in *x*) xtrace_was_on=1;; esac; set +x; } 2>/dev/null
  local value="$1" out="$2" rc=1
  # Try base64 first: raw YAML can never decode (":" and spaces are not in the
  # base64 alphabet), so the two formats are unambiguous.
  if printf '%s' "${value}" | base64 -d >"${out}" 2>/dev/null &&
    kubeconfig_looks_valid "${out}"; then
    rc=0
  else
    printf '%s' "${value}" >"${out}"
    if kubeconfig_looks_valid "${out}"; then
      rc=0
    else
      : >"${out}" # never leave rejected secret material behind
      rc=1
    fi
  fi
  { [ "${xtrace_was_on}" = "1" ] && set -x; } 2>/dev/null
  return "${rc}"
}

# write_kubeconfig_from_env [NAME] [OUT] — CLI entrypoint body.
write_kubeconfig_from_env() {
  { local xtrace_was_on=0; case "$-" in *x*) xtrace_was_on=1;; esac; set +x; } 2>/dev/null
  local name="${1:-KUBE_CONFIG}"
  local out="${2:-$HOME/.kube/config}"
  local value="${!name-}"
  local tmpdir tmp

  if [ -z "${value}" ]; then
    echo "::error title=No kubeconfig::${name} is empty or unset." >&2
    { [ "${xtrace_was_on}" = "1" ] && set -x; } 2>/dev/null
    return 1
  fi

  local old_umask
  old_umask="$(umask)"
  umask 077
  mkdir -p "$(dirname "${out}")"
  tmpdir="$(mktemp -d)" || {
    echo "::error title=Kubeconfig write failed::could not create a private temp dir." >&2
    umask "${old_umask}"
    { [ "${xtrace_was_on}" = "1" ] && set -x; } 2>/dev/null
    return 1
  }
  tmp="${tmpdir}/kubeconfig"
  : >"${tmp}"
  chmod 600 "${tmp}"

  # Expand tmpdir now; it is what must be cleaned.
  # shellcheck disable=SC2064
  trap "cleanup_sensitive_dir '${tmpdir}'" EXIT INT TERM

  if ! materialize_kubeconfig_value "${value}" "${tmp}"; then
    echo "::error title=Invalid kubeconfig::${name} is neither base64-encoded kubeconfig data nor raw kubeconfig YAML (apiVersion v1, kind Config, clusters, contexts, users and current-context are all required)." >&2
    cleanup_sensitive_dir "${tmpdir}"
    trap - EXIT INT TERM
    umask "${old_umask}"
    { [ "${xtrace_was_on}" = "1" ] && set -x; } 2>/dev/null
    return 1
  fi

  mv -f "${tmp}" "${out}"
  chmod 600 "${out}"
  cleanup_sensitive_dir "${tmpdir}"
  trap - EXIT INT TERM
  umask "${old_umask}"
  echo "kubeconfig written to ${out} from \$${name} (mode 0600)."
  { [ "${xtrace_was_on}" = "1" ] && set -x; } 2>/dev/null
  return 0
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  set -uo pipefail
  write_kubeconfig_from_env "${1:-KUBE_CONFIG}" "${2:-$HOME/.kube/config}" || exit 1
fi
