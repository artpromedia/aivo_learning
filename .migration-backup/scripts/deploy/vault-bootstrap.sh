#!/usr/bin/env bash
# vault-bootstrap.sh — one-time (idempotent) Vault configuration for AIVO:
#   - enable kv-v2 at mount "secret"
#   - enable kubernetes auth and bind the "external-secrets" role to ESO's
#     controller service account
#   - apply the per-service policies in infra/vault/*.hcl
#
# Run with a Vault token that can manage mounts/auth/policies:
#   VAULT_ADDR=https://vault.<cluster>:8200 VAULT_TOKEN=... \
#     scripts/deploy/vault-bootstrap.sh
#
# Unseal/init is deliberately NOT automated here: key custody is an
# operational decision (auto-unseal via cloud KMS is configured in
# infra/helm/vault/values.yaml when the seal stanza is enabled).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
: "${VAULT_ADDR:?VAULT_ADDR is required}"
: "${VAULT_TOKEN:?VAULT_TOKEN is required}"

echo "==> kv-v2 mount 'secret'"
vault secrets enable -path=secret kv-v2 2>/dev/null || echo "  (already enabled)"

echo "==> kubernetes auth"
vault auth enable kubernetes 2>/dev/null || echo "  (already enabled)"
vault write auth/kubernetes/config \
  kubernetes_host="${KUBERNETES_HOST:-https://kubernetes.default.svc}"

echo "==> external-secrets read policy + role"
vault policy write external-secrets-read - <<'EOF'
# ESO needs read-only access to every AIVO runtime credential.
path "secret/data/*" {
  capabilities = ["read"]
}
path "secret/metadata/*" {
  capabilities = ["read", "list"]
}
EOF
vault write auth/kubernetes/role/external-secrets \
  bound_service_account_names=external-secrets \
  bound_service_account_namespaces=external-secrets \
  policies=external-secrets-read \
  ttl=15m

echo "==> per-service policies (infra/vault/*.hcl)"
for policy_file in "$ROOT"/infra/vault/*.hcl; do
  name="$(basename "$policy_file" .hcl)"
  echo "  - $name"
  vault policy write "$name" "$policy_file"
done

echo "OK: Vault bootstrapped. Load credentials with:"
echo "  vault kv put secret/aivo-prod/platform DATABASE_URL=postgres://... REDIS_URL=... NATS_URL=..."
echo "then run scripts/deploy/install-secrets-infra.sh <env> to live-validate."
