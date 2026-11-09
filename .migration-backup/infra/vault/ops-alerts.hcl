# ops-alerts — Vault policy (mirrors the credential matrix owner: Platform/DevOps).
#
# Layout: kv-v2 mount `secret/`, documents at secret/<env-prefix>/<area> with
# FIELDS named exactly like the env vars they feed (see infra/vault/README.md).
# Services normally consume credentials via External Secrets Operator (the
# `k8s-secret-store` ClusterSecretStore reads with the aivo-eso-read policy);
# this per-service policy scopes any DIRECT Vault integration and documents
# ownership. Read-only: rotation runs through an operator policy holding
# `update` on the same paths.

# --- aivo-staging ---
path "secret/data/aivo-staging/observability" {
  capabilities = ["read"]
}

# --- aivo-prod ---
path "secret/data/aivo-prod/observability" {
  capabilities = ["read"]
}
