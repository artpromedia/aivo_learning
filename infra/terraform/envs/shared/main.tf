# =============================================================================
# envs/shared — cluster-scoped secrets/data control plane (apply FIRST).
# One k3s cluster hosts both aivo-staging and aivo-prod namespaces (see
# docs/devops/server-inventory.md), so operators and cluster-wide services
# live in this root; the per-environment roots (envs/staging, envs/production)
# only create namespaced resources.
#
# Bootstrap order (full sequence in ../../README.md):
#   1. apply -target=helm_release.vault -target=module.external_secrets \
#            -target=helm_release.cloudnative_pg
#   2. operator: vault operator init/unseal (manual key custody)
#   3. full apply (vault-core config, MinIO+KES)
# =============================================================================

locals {
  repo_root = "${path.module}/../../../.."
}

# --- HashiCorp Vault (deployment; config is module.vault_core) ----------------
resource "helm_release" "vault" {
  name             = "vault"
  namespace        = "vault"
  create_namespace = true
  repository       = "https://helm.releases.hashicorp.com"
  chart            = "vault"
  version          = var.vault_chart_version

  values = [file("${local.repo_root}/infra/helm/vault/values.yaml")]

  # First install: pods sit sealed/uninitialised and never pass readiness —
  # that is expected (operator unseals next), so don't block on it.
  wait = false
}

# --- CloudNativePG operator (Cluster CRs live in the env roots) ----------------
resource "helm_release" "cloudnative_pg" {
  name             = "cloudnative-pg"
  namespace        = "cnpg-system"
  create_namespace = true
  repository       = "https://cloudnative-pg.github.io/charts"
  chart            = "cloudnative-pg"
  version          = var.cnpg_chart_version
}

# --- Vault configuration (after init/unseal) -----------------------------------
module "vault_core" {
  source = "../../modules/vault-core"

  env_prefixes = ["aivo-staging", "aivo-prod"]
  policies_dir = "${local.repo_root}/infra/vault"

  depends_on = [helm_release.vault]
}

# --- External Secrets Operator + reloader + ClusterSecretStore -----------------
module "external_secrets" {
  source = "../../modules/external-secrets"

  eso_values_file           = "${local.repo_root}/infra/helm/external-secrets/values.yaml"
  cluster_secret_store_file = "${local.repo_root}/infra/k8s/base/external-secrets/cluster-secret-store.yaml"
}

# --- MinIO + KES (SSE-KMS) ------------------------------------------------------
module "minio_server" {
  source = "../../modules/minio-server"

  vault_address     = var.vault_address_in_cluster
  vault_kes_mount   = module.vault_core.kes_mount
  vault_skip_verify = var.vault_skip_verify
  storage_size      = var.minio_storage_size

  depends_on = [module.vault_core]
}
