#!/usr/bin/env bash
# =============================================================================
# check-k8s-secrets.sh — verify required K8s Secret OBJECTS and KEYS exist in a
# namespace, printing only names (never values). Cross-checks against the secret
# names declared in docs/devops/kubernetes-secrets-provisioning.md.
#
# Usage:  NAMESPACE=aivo-prod scripts/env/check-k8s-secrets.sh
# Requires kubectl with read access to the namespace. Exits 1 if any required
# Secret is absent.
# =============================================================================
set -uo pipefail

NAMESPACE="${NAMESPACE:-aivo-prod}"
FAIL=0

REQUIRED_SECRETS=(
  aivo-common-env
  ghcr-pull-secret
  cloudflare-origin-tls
  identity-svc-secrets
  billing-svc-secrets
  comms-svc-secrets
  ai-common-secrets
  web-platform-admin-secrets
)

if ! command -v kubectl >/dev/null 2>&1; then
  echo "kubectl not found. This check must run where kubectl can reach the cluster."
  echo "Required Secret objects in namespace '${NAMESPACE}':"
  printf '  - %s\n' "${REQUIRED_SECRETS[@]}"
  exit 2
fi

echo "== K8s secret presence :: namespace=${NAMESPACE} (keys only, no values) =="
for s in "${REQUIRED_SECRETS[@]}"; do
  if kubectl -n "${NAMESPACE}" get secret "${s}" >/dev/null 2>&1; then
    # list KEYS only — never the decoded value
    keys=$(kubectl -n "${NAMESPACE}" get secret "${s}" -o jsonpath='{.data}' 2>/dev/null \
            | tr ',' '\n' | grep -oE '"[A-Za-z0-9._-]+":' | tr -d '":' | paste -sd, -)
    printf '  FOUND    %-28s keys: %s\n' "${s}" "${keys:-<none>}"
  else
    printf '  MISSING  %s\n' "${s}"; FAIL=1
  fi
done

echo
if [ "${FAIL}" -ne 0 ]; then
  echo "RESULT: FAIL — provision missing Secrets via Vault/ExternalSecret (see kubernetes-secrets-provisioning.md)."
  exit 1
fi
echo "RESULT: PASS — required Secret objects present in ${NAMESPACE}."
