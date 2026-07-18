#!/usr/bin/env bash

cleanup_sensitive_file() {
  local path="${1:-}"
  if [ -n "${path}" ] && [ -f "${path}" ]; then
    if command -v shred >/dev/null 2>&1; then
      shred -u "${path}"
    else
      rm -f "${path}"
    fi
  fi
}

kubeconfig_looks_valid() {
  local path="$1"
  grep -Eq '^[[:space:]]*apiVersion:[[:space:]]*v1([[:space:]]|$)' "${path}" &&
    grep -Eq '^[[:space:]]*kind:[[:space:]]*Config([[:space:]]|$)' "${path}" &&
    grep -Eq '^[[:space:]]*clusters:' "${path}" &&
    grep -Eq '^[[:space:]]*contexts:' "${path}" &&
    grep -Eq '^[[:space:]]*users:' "${path}" &&
    grep -Eq '^[[:space:]]*current-context:' "${path}"
}

materialize_kubeconfig_value() {
  local value="$1" out="$2"
  if printf '%s' "${value}" | base64 -d >"${out}" 2>/dev/null &&
     kubeconfig_looks_valid "${out}"; then
    return 0
  fi
  printf '%s' "${value}" >"${out}"
  kubeconfig_looks_valid "${out}"
}

write_kubeconfig_from_env() {
  local name="${1:-KUBE_CONFIG}"
  local out="${2:-$HOME/.kube/config}"
  local value="${!name-}"
  local tmp

  if [ -z "${value}" ]; then
    echo "::error title=No kubeconfig::${name} is empty."
    exit 1
  fi

  mkdir -p "$(dirname "${out}")"
  tmp="$(mktemp)"
  chmod 600 "${tmp}"
  cleanup_tmp_on_exit() {
    cleanup_sensitive_file "${tmp}"
  }
  trap cleanup_tmp_on_exit EXIT

  if ! materialize_kubeconfig_value "${value}" "${tmp}"; then
    echo "::error title=Invalid kubeconfig::${name} is neither valid base64 kubeconfig data nor raw kubeconfig YAML."
    exit 1
  fi

  mv "${tmp}" "${out}"
  trap - EXIT
  chmod 600 "${out}"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  set -euo pipefail
  write_kubeconfig_from_env "${1:-KUBE_CONFIG}" "${2:-$HOME/.kube/config}"
fi
