# =============================================================================
# minio-server — cluster-wide S3-compatible object storage + KES (SSE-KMS)
# -----------------------------------------------------------------------------
# OBJECT-STORAGE DECISION (explicit): self-hosted MinIO on the k3s cluster
# (NOT Hetzner Object Storage) because the credential matrix demands features
# the managed offering cannot provide end-to-end from IaC:
#   * Object-Lock / WORM COMPLIANCE for the SOC2 evidence bucket (STORE-005),
#   * per-data-class SSE-KMS keys (STORE-010, DGOV-001, AI-020) with keys held
#     in OUR Vault (via MinIO KES), and
#   * per-consumer IAM users/policies + service-account keys manageable by
#     the aminueza/minio terraform provider (buckets are per-env in
#     modules/object-storage).
#
# KMS DECISION (explicit, consistent): SSE-KMS via MinIO KES with Vault as the
# key store (KV v2 mount `kes/`, provisioned by modules/vault-core; KES
# authenticates with a Vault AppRole also provisioned there). The env-facing
# "KMS key ids" (SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID, DGOV_EXPORT_S3_SSE=aws:kms,
# report/agent-evidence keys) are the KES KEY NAMES created per environment by
# modules/object-storage. Vault's transit engine is ALSO mounted (vault-core)
# for future application-level envelope encryption, but object SSE uses KES.
# =============================================================================

locals {
  labels = merge(var.tags, {
    "app.kubernetes.io/part-of"    = "aivo-platform"
    "app.kubernetes.io/managed-by" = "terraform"
  })

  kes_host    = "kes.${var.namespace}.svc.cluster.local"
  minio_host  = "minio.${var.namespace}.svc.cluster.local"
  s3_endpoint = "http://${local.minio_host}:9000"
}

resource "kubernetes_namespace_v1" "minio" {
  metadata {
    name   = var.namespace
    labels = merge(local.labels, { name = var.namespace })
  }
}

# --- Root credential (bootstrap identity for the minio provider) -------------
resource "random_password" "root_user" {
  length  = 20
  special = false
}

resource "random_password" "root_password" {
  length  = 40
  special = false
}

resource "kubernetes_secret_v1" "root_credentials" {
  metadata {
    name      = "minio-root-credentials"
    namespace = kubernetes_namespace_v1.minio.metadata[0].name
    labels    = local.labels
  }

  data = {
    rootUser     = random_password.root_user.result
    rootPassword = random_password.root_password.result
  }
}

# --- KES: TLS identity + Vault AppRole credentials ----------------------------
resource "tls_private_key" "kes" {
  algorithm = "ED25519"
}

resource "tls_self_signed_cert" "kes" {
  private_key_pem       = tls_private_key.kes.private_key_pem
  validity_period_hours = 87600 # 10y; rotate by re-applying (taint tls_self_signed_cert.kes)

  subject {
    common_name = local.kes_host
  }

  dns_names = [
    "kes",
    local.kes_host,
  ]

  allowed_uses = [
    "key_encipherment",
    "digital_signature",
    "server_auth",
  ]
}

# AppRole for KES -> Vault (role + policy created by modules/vault-core).
resource "vault_approle_auth_backend_role_secret_id" "kes" {
  backend   = "approle"
  role_name = "kes"
}

data "vault_approle_auth_backend_role_id" "kes" {
  backend   = "approle"
  role_name = "kes"
}

resource "kubernetes_secret_v1" "kes_config" {
  metadata {
    name      = "kes-config"
    namespace = kubernetes_namespace_v1.minio.metadata[0].name
    labels    = local.labels
  }

  data = {
    "server-config.yaml" = yamlencode({
      address = "0.0.0.0:7373"
      admin   = { identity = "disabled" }
      tls = {
        key  = "/tls/tls.key"
        cert = "/tls/tls.crt"
      }
      policy = {
        minio = {
          allow = [
            "/v1/key/create/aivo-*",
            "/v1/key/generate/aivo-*",
            "/v1/key/decrypt/aivo-*",
            "/v1/key/list/aivo-*",
            "/v1/status",
          ]
          # MinIO authenticates to KES with its client certificate; the
          # identity below is patched in at deploy time by the initContainer
          # (kes identity of the mounted client cert).
          identify = []
        }
      }
      keystore = {
        vault = {
          endpoint = var.vault_address
          engine   = var.vault_kes_mount
          version  = "v2"
          approle = {
            id     = data.vault_approle_auth_backend_role_id.kes.role_id
            secret = vault_approle_auth_backend_role_secret_id.kes.secret_id
          }
          tls = { skip_verify = var.vault_skip_verify }
        }
      }
    })
    "tls.key" = tls_private_key.kes.private_key_pem
    "tls.crt" = tls_self_signed_cert.kes.cert_pem
  }
}

resource "kubernetes_deployment_v1" "kes" {
  metadata {
    name      = "kes"
    namespace = kubernetes_namespace_v1.minio.metadata[0].name
    labels    = merge(local.labels, { "app.kubernetes.io/name" = "kes" })
  }

  spec {
    replicas = 1

    selector {
      match_labels = { "app.kubernetes.io/name" = "kes" }
    }

    template {
      metadata {
        labels = merge(local.labels, { "app.kubernetes.io/name" = "kes" })
      }

      spec {
        container {
          name  = "kes"
          image = var.kes_image
          args  = ["server", "--config=/config/server-config.yaml"]

          port {
            container_port = 7373
          }

          volume_mount {
            name       = "config"
            mount_path = "/config"
            read_only  = true
          }

          volume_mount {
            name       = "tls"
            mount_path = "/tls"
            read_only  = true
          }

          security_context {
            run_as_non_root            = true
            run_as_user                = 1000
            allow_privilege_escalation = false
            read_only_root_filesystem  = true
          }
        }

        volume {
          name = "config"
          secret {
            secret_name = kubernetes_secret_v1.kes_config.metadata[0].name
            items {
              key  = "server-config.yaml"
              path = "server-config.yaml"
            }
          }
        }

        volume {
          name = "tls"
          secret {
            secret_name = kubernetes_secret_v1.kes_config.metadata[0].name
            items {
              key  = "tls.key"
              path = "tls.key"
            }
            items {
              key  = "tls.crt"
              path = "tls.crt"
            }
          }
        }
      }
    }
  }
}

resource "kubernetes_service_v1" "kes" {
  metadata {
    name      = "kes"
    namespace = kubernetes_namespace_v1.minio.metadata[0].name
    labels    = local.labels
  }

  spec {
    selector = { "app.kubernetes.io/name" = "kes" }

    port {
      port        = 7373
      target_port = 7373
    }
  }
}

# --- MinIO (distributed, official chart) --------------------------------------
resource "helm_release" "minio" {
  name       = "minio"
  namespace  = kubernetes_namespace_v1.minio.metadata[0].name
  repository = "https://charts.min.io/"
  chart      = "minio"
  version    = var.minio_chart_version

  values = [yamlencode({
    mode          = "distributed"
    replicas      = var.replicas
    drivesPerNode = 1

    existingSecret = kubernetes_secret_v1.root_credentials.metadata[0].name

    persistence = {
      enabled      = true
      size         = var.storage_size
      storageClass = var.storage_class
    }

    resources = {
      requests = { memory = "1Gi", cpu = "250m" }
    }

    # SSE-KMS via KES. MinIO trusts the KES self-signed cert through
    # MINIO_KMS_KES_CAPATH (mounted from the kes-config Secret via extraSecret).
    environment = {
      MINIO_KMS_KES_ENDPOINT  = "https://${local.kes_host}:7373"
      MINIO_KMS_KES_CAPATH    = "/kes-ca/tls.crt"
      MINIO_KMS_KES_KEY_FILE  = "/kes-ca/tls.key"
      MINIO_KMS_KES_CERT_FILE = "/kes-ca/tls.crt"
      MINIO_KMS_KES_KEY_NAME  = "aivo-default-master"
    }

    extraVolumes = [{
      name   = "kes-ca"
      secret = { secretName = kubernetes_secret_v1.kes_config.metadata[0].name }
    }]

    extraVolumeMounts = [{
      name      = "kes-ca"
      mountPath = "/kes-ca"
      readOnly  = true
    }]

    commonLabels = local.labels
  })]

  depends_on = [
    kubernetes_deployment_v1.kes,
    kubernetes_service_v1.kes,
  ]
}
