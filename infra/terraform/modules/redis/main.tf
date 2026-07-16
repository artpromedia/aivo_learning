# =============================================================================
# redis — per-environment Redis (CACHE-001)
# -----------------------------------------------------------------------------
# DECISION (explicit): one Redis *instance per environment* (not a shared
# instance with DB-index separation) — the matrix requires that staging must
# never share prod Redis. Deployed in-cluster via the Bitnami chart with auth
# REQUIRED; the password is minted here and surfaces only through the
# sensitive redis_url output, which the env root writes to Vault
# (secret/aivo-<env>/platform → REDIS_URL) for ESO to distribute.
# =============================================================================

locals {
  release  = "aivo-redis"
  hostname = "${local.release}-master.${var.namespace}.svc.cluster.local"
}

resource "random_password" "redis" {
  length  = 40
  special = false
}

resource "kubernetes_secret_v1" "auth" {
  metadata {
    name      = "${local.release}-auth"
    namespace = var.namespace
    labels = merge(var.tags, {
      "app.kubernetes.io/part-of"    = "aivo-platform"
      "app.kubernetes.io/managed-by" = "terraform"
      "aivo.dev/environment"         = var.environment
    })
  }

  data = {
    redis-password = random_password.redis.result
  }
}

resource "helm_release" "redis" {
  name       = local.release
  namespace  = var.namespace
  repository = "https://charts.bitnami.com/bitnami"
  chart      = "redis"
  version    = var.chart_version

  values = [yamlencode({
    architecture = var.architecture
    auth = {
      enabled                   = true
      existingSecret            = kubernetes_secret_v1.auth.metadata[0].name
      existingSecretPasswordKey = "redis-password"
    }
    master = {
      persistence = {
        enabled      = true
        size         = var.storage_size
        storageClass = var.storage_class
      }
      resources = var.resources
    }
    replica = {
      replicaCount = var.architecture == "replication" ? var.replica_count : 0
      persistence = {
        enabled      = true
        size         = var.storage_size
        storageClass = var.storage_class
      }
      resources = var.resources
    }
    commonLabels = {
      "aivo.dev/environment" = var.environment
    }
    metrics = { enabled = true }
  })]
}
