# =============================================================================
# postgres-cnpg — in-cluster HA PostgreSQL via CloudNativePG (DB-001 / DB-002)
# -----------------------------------------------------------------------------
# TOPOLOGY DECISION (explicit): Hetzner has no managed PostgreSQL, and the
# existing db1 host (10.0.0.1, single primary, no replica — see
# docs/devops/server-inventory.md) is the exact single-point-of-failure the
# credential matrix flags. We therefore run PostgreSQL *in-cluster* with the
# CloudNativePG operator (installed once by envs/shared): production gets a
# 3-instance cluster spread across the three k3s nodes with Hetzner CSI
# volumes; staging gets a 1-instance cluster in its own namespace, giving the
# per-environment DATABASE isolation DB-001 requires (staging can never point
# at the prod DB). The legacy db1 host remains read-only source material for
# the one-time migration (documented in infra/terraform/README.md).
# =============================================================================

locals {
  labels = merge(var.tags, {
    "app.kubernetes.io/name"       = var.cluster_name
    "app.kubernetes.io/part-of"    = "aivo-platform"
    "app.kubernetes.io/managed-by" = "terraform"
    "aivo.dev/environment"         = var.environment
  })

  rw_host = "${var.cluster_name}-rw.${var.namespace}.svc.cluster.local"
}

# Application role password. Minted here, delivered to CNPG through a
# basic-auth Secret, surfaced only via the sensitive database_url output
# (which the env root writes to Vault for ESO to distribute).
resource "random_password" "app" {
  length  = 40
  special = false
}

resource "kubernetes_secret_v1" "app_credentials" {
  metadata {
    name      = "${var.cluster_name}-app-credentials"
    namespace = var.namespace
    labels    = local.labels
  }

  type = "kubernetes.io/basic-auth"

  data = {
    username = var.app_username
    password = random_password.app.result
  }
}

# kubernetes_manifest needs the CNPG CRDs at plan time: the operator is
# installed by envs/shared BEFORE the env roots plan/apply (README order).
resource "kubernetes_manifest" "cluster" {
  manifest = {
    apiVersion = "postgresql.cnpg.io/v1"
    kind       = "Cluster"
    metadata = {
      name      = var.cluster_name
      namespace = var.namespace
      labels    = local.labels
    }
    spec = merge({
      instances             = var.instances
      imageName             = var.postgres_image
      primaryUpdateStrategy = "unsupervised"

      bootstrap = {
        initdb = {
          database = var.database_name
          owner    = var.app_username
          secret   = { name = kubernetes_secret_v1.app_credentials.metadata[0].name }
        }
      }

      storage = {
        size         = var.storage_size
        storageClass = var.storage_class
      }

      resources = var.resources

      # One instance per node; production instances=3 covers all three k3s nodes.
      affinity = {
        topologyKey           = "kubernetes.io/hostname"
        podAntiAffinityType   = "preferred"
        enablePodAntiAffinity = true
      }

      postgresql = {
        parameters = {
          max_connections            = "200"
          shared_buffers             = "512MB"
          wal_compression            = "on"
          log_min_duration_statement = "1000"
        }
      }

      monitoring = { enablePodMonitor = false }
      }, var.backup.enabled ? {
      backup = {
        retentionPolicy = var.backup.retention
        barmanObjectStore = {
          destinationPath = "s3://${var.backup.bucket}/${var.cluster_name}"
          endpointURL     = var.backup.endpoint_url
          s3Credentials = {
            accessKeyId = {
              name = var.backup.s3_secret_name
              key  = "ACCESS_KEY_ID"
            }
            secretAccessKey = {
              name = var.backup.s3_secret_name
              key  = "ACCESS_SECRET_KEY"
            }
          }
          # SEC-3 (red team 2026-11-04): server-side encryption of every WAL
          # segment and base backup barman writes. AES256 asks the object
          # store for SSE-S3 (MinIO encrypts with its KMS key — today the
          # single static aivo-sse-1, see docs/devops/backup-encryption.md);
          # "aws:kms" uses the bucket's default KMS key once per-bucket KES
          # keys exist. Never unset: var.backup.encryption has no "none".
          wal  = { compression = "gzip", encryption = var.backup.encryption }
          data = { compression = "gzip", encryption = var.backup.encryption }
        }
      }
    } : {})
  }

  depends_on = [kubernetes_secret_v1.app_credentials]
}

resource "kubernetes_manifest" "scheduled_backup" {
  count = var.backup.enabled ? 1 : 0

  manifest = {
    apiVersion = "postgresql.cnpg.io/v1"
    kind       = "ScheduledBackup"
    metadata = {
      name      = "${var.cluster_name}-nightly"
      namespace = var.namespace
      labels    = local.labels
    }
    spec = {
      schedule             = var.backup.schedule
      backupOwnerReference = "self"
      cluster              = { name = var.cluster_name }
    }
  }

  depends_on = [kubernetes_manifest.cluster]
}
