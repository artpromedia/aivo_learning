# =============================================================================
# vault-core — Vault CONFIGURATION (mounts, auth, policies). The Vault
# DEPLOYMENT (helm) lives in envs/shared; this module can only apply after the
# operator has initialised + unsealed Vault (see infra/terraform/README.md
# bootstrap sequence: Vault init/unseal → auth → ESO).
# -----------------------------------------------------------------------------
# KV LAYOUT (authoritative; mirrored by infra/vault/README.md and every
# ExternalSecret remoteRef): kv-v2 mount `secret/`, documents at
#   secret/<env-prefix>/<area>            env-prefix ∈ {aivo-staging, aivo-prod}
# with FIELDS named exactly like the env vars they feed.
# =============================================================================

# --- Mounts -------------------------------------------------------------------
resource "vault_mount" "kv" {
  path        = "secret"
  type        = "kv"
  options     = { version = "2" }
  description = "AIVO runtime credentials (kv-v2). Layout: secret/<env-prefix>/<area> — see infra/vault/README.md."
}

# KES key store: MinIO KES persists its generated SSE-KMS data keys here.
# Only the kes AppRole below may touch it.
resource "vault_mount" "kes" {
  path        = "kes"
  type        = "kv"
  options     = { version = "2" }
  description = "MinIO KES key store (SSE-KMS data keys). Access: kes AppRole only."
}

# Transit: platform envelope-encryption keys (documented fallback / future
# application-level encryption; object SSE uses KES — see modules/minio-server).
resource "vault_mount" "transit" {
  path        = "transit"
  type        = "transit"
  description = "AIVO platform envelope-encryption keys (per environment)."
}

resource "vault_transit_secret_backend_key" "envelope" {
  for_each = toset(var.env_prefixes)

  backend                = vault_mount.transit.path
  name                   = "${each.value}-envelope"
  type                   = "aes256-gcm96"
  deletion_allowed       = false
  exportable             = false
  allow_plaintext_backup = false
}

# --- Kubernetes auth (ESO) -----------------------------------------------------
resource "vault_auth_backend" "kubernetes" {
  type = "kubernetes"
  path = "kubernetes"
}

resource "vault_kubernetes_auth_backend_config" "this" {
  backend         = vault_auth_backend.kubernetes.path
  kubernetes_host = var.kubernetes_host
}

resource "vault_policy" "eso_read" {
  name = "aivo-eso-read"

  policy = join("\n", concat(
    ["# External Secrets Operator: read-only on every AIVO runtime credential."],
    flatten([for prefix in var.env_prefixes : [
      "path \"secret/data/${prefix}/*\" {",
      "  capabilities = [\"read\"]",
      "}",
      "path \"secret/metadata/${prefix}/*\" {",
      "  capabilities = [\"read\", \"list\"]",
      "}",
    ]]),
  ))
}

resource "vault_kubernetes_auth_backend_role" "external_secrets" {
  backend                          = vault_auth_backend.kubernetes.path
  role_name                        = "external-secrets"
  bound_service_account_names      = [var.eso_service_account]
  bound_service_account_namespaces = [var.eso_namespace]
  token_policies                   = [vault_policy.eso_read.name]
  token_ttl                        = 900
}

# --- AppRole (MinIO KES) --------------------------------------------------------
resource "vault_auth_backend" "approle" {
  type = "approle"
  path = "approle"
}

resource "vault_policy" "kes" {
  name = "aivo-kes"

  policy = <<-EOT
    # MinIO KES: full control of its own key store, nothing else.
    path "kes/data/*" {
      capabilities = ["create", "read", "update", "delete", "list"]
    }
    path "kes/metadata/*" {
      capabilities = ["read", "list", "delete"]
    }
  EOT
}

resource "vault_approle_auth_backend_role" "kes" {
  backend        = vault_auth_backend.approle.path
  role_name      = "kes"
  token_policies = [vault_policy.kes.name]
  token_ttl      = 3600
}

# --- Per-service policies (infra/vault/*.hcl, mirroring the matrix owners) -------
resource "vault_policy" "service" {
  for_each = fileset(var.policies_dir, "*.hcl")

  name   = trimsuffix(each.value, ".hcl")
  policy = file("${var.policies_dir}/${each.value}")
}
