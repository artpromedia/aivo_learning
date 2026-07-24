#!/usr/bin/env bash
# install-secrets-infra.sh — install + validate the secrets control plane:
#   1. External Secrets Operator (with CRDs) — infra/helm/external-secrets
#   2. HashiCorp Vault (HA raft)            — infra/helm/vault
#   3. Stakater Reloader (secret-rotation pod restarts)
#   4. ClusterSecretStore "k8s-secret-store" — infra/k8s/base/external-secrets
#   5. Live validation: store Ready + a probe ExternalSecret syncs a real key
#
# Idempotent (helm upgrade --install / kubectl apply). Fail-closed: every step
# must succeed and validation must observe SecretSynced=True, otherwise the
# script exits nonzero and the caller must NOT proceed to app deployment.
#
# Usage: scripts/deploy/install-secrets-infra.sh <staging|production>
# Requires: kubectl context pointed at the target cluster; helm 3.
set -euo pipefail

ENVIRONMENT="${1:?usage: install-secrets-infra.sh <staging|production>}"
case "$ENVIRONMENT" in
  staging)    VAULT_PREFIX="aivo-staging" ;;
  production) VAULT_PREFIX="aivo-prod" ;;
  *) echo "unknown environment: $ENVIRONMENT" >&2; exit 2 ;;
esac

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TIMEOUT="${SECRETS_INFRA_TIMEOUT:-300s}"

# Chart versions pinned to the SAME versions as the terraform equivalent
# (infra/terraform/envs/shared + modules/external-secrets) so both paths
# install identical bits. ESO must stay on a version that serves
# external-secrets.io/v1beta1 (the API every manifest in this repo uses).
ESO_CHART_VERSION="${ESO_CHART_VERSION:-0.10.5}"
VAULT_CHART_VERSION="${VAULT_CHART_VERSION:-0.28.1}"
RELOADER_CHART_VERSION="${RELOADER_CHART_VERSION:-1.1.0}"

echo "==> [1/5] External Secrets Operator (CRDs included)"
helm repo add external-secrets https://charts.external-secrets.io --force-update >/dev/null
helm upgrade --install external-secrets external-secrets/external-secrets \
  --namespace external-secrets --create-namespace \
  --version "$ESO_CHART_VERSION" \
  -f "$ROOT/infra/helm/external-secrets/values.yaml" \
  --wait --timeout "$TIMEOUT"
kubectl -n external-secrets rollout status deploy/external-secrets-webhook --timeout="$TIMEOUT"

echo "==> [2/5] HashiCorp Vault (HA raft)"
helm repo add hashicorp https://helm.releases.hashicorp.com --force-update >/dev/null
helm upgrade --install vault hashicorp/vault \
  --namespace vault --create-namespace \
  --version "$VAULT_CHART_VERSION" \
  -f "$ROOT/infra/helm/vault/values.yaml" \
  --wait --timeout "$TIMEOUT" || {
    # `helm --wait` fails while Vault pods sit sealed/uninitialized (Ready
    # gate). First install therefore tolerates the wait failure, but the
    # sealed/uninitialized state must then be resolved by vault-bootstrap.sh
    # before validation below can ever pass.
    echo "WARN: vault release applied but pods not Ready (likely sealed/uninitialized)."
    echo "      Run scripts/deploy/vault-bootstrap.sh, then re-run this script."
  }

echo "==> [3/5] Stakater Reloader (secret-rotation restarts)"
helm repo add stakater https://stakater.github.io/stakater-charts --force-update >/dev/null
helm upgrade --install reloader stakater/reloader \
  --namespace external-secrets \
  --version "$RELOADER_CHART_VERSION" \
  --set reloader.reloadOnCreate=true \
  --wait --timeout "$TIMEOUT"

echo "==> [4/5] ClusterSecretStore"
kubectl apply -k "$ROOT/infra/k8s/base/external-secrets"

echo "==> [5/5] Live validation"
echo "  - waiting for ClusterSecretStore k8s-secret-store to report Ready"
kubectl wait clustersecretstore/k8s-secret-store \
  --for=condition=Ready=True --timeout="$TIMEOUT"

# Probe: sync a real, required key end to end into a throwaway Secret. Per
# the authoritative KV layout (infra/vault/README.md) DATABASE_URL lives in
# the `<env-prefix>/platform` document — its absence is a deploy blocker,
# not a warning.
PROBE_NS="external-secrets"
PROBE_NAME="secrets-infra-probe-$ENVIRONMENT"
cat <<EOF | kubectl apply -f -
apiVersion: external-secrets.io/v1beta1
kind: ExternalSecret
metadata:
  name: $PROBE_NAME
  namespace: $PROBE_NS
spec:
  refreshInterval: 1h
  secretStoreRef:
    kind: ClusterSecretStore
    name: k8s-secret-store
  target:
    name: $PROBE_NAME
    creationPolicy: Owner
  data:
    - secretKey: DATABASE_URL
      remoteRef:
        key: $VAULT_PREFIX/platform
        property: DATABASE_URL
EOF
echo "  - waiting for probe ExternalSecret to reach SecretSynced=True"
if ! kubectl -n "$PROBE_NS" wait externalsecret/"$PROBE_NAME" \
  --for=condition=Ready=True --timeout="$TIMEOUT"; then
  echo "FATAL: probe ExternalSecret did not sync. The Vault field" >&2
  echo "       $VAULT_PREFIX/platform DATABASE_URL is missing or ESO auth is broken." >&2
  echo "       Deployment MUST NOT proceed." >&2
  kubectl -n "$PROBE_NS" describe externalsecret "$PROBE_NAME" >&2 || true
  exit 1
fi
kubectl -n "$PROBE_NS" delete externalsecret "$PROBE_NAME" --ignore-not-found
kubectl -n "$PROBE_NS" delete secret "$PROBE_NAME" --ignore-not-found

echo "OK: secrets control plane installed and live-validated for $ENVIRONMENT."
