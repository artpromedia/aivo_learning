#!/usr/bin/env bash
set -euo pipefail

name="${1:-KUBE_CONFIG}"
out="${2:-$HOME/.kube/config}"
value="${!name-}"

if [ -z "${value}" ]; then
  echo "::error title=No kubeconfig::${name} is empty."
  exit 1
fi

mkdir -p "$(dirname "${out}")"
tmp="$(mktemp)"
cleanup() {
  rm -f "${tmp}"
}
trap cleanup EXIT

if ! printf '%s' "${value}" | base64 -d >"${tmp}" 2>/dev/null; then
  printf '%s' "${value}" >"${tmp}"
fi

if ! grep -Eq '^[[:space:]]*apiVersion:' "${tmp}" ||
   ! grep -Eq '^[[:space:]]*(clusters|contexts|users):' "${tmp}"; then
  echo "::error title=Invalid kubeconfig::${name} is neither valid base64 kubeconfig data nor raw kubeconfig YAML."
  exit 1
fi

mv "${tmp}" "${out}"
trap - EXIT
chmod 600 "${out}"
