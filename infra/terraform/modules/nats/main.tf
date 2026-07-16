# =============================================================================
# nats — per-environment NATS + JetStream (CACHE-002)
# -----------------------------------------------------------------------------
# DECISION (explicit): one NATS cluster *per environment namespace* (staging
# must not share the prod broker), deployed with the official nats chart.
# JetStream is enabled with a file store on Hetzner CSI volumes so
# cross-service events (safety flags, notifications) are durable, and
# authorization is REQUIRED: an application user is minted here and the
# authenticated NATS_URL surfaces only through the sensitive nats_url output,
# which the env root writes to Vault (secret/aivo-<env>/platform → NATS_URL).
# The plaintext, unauthenticated NATS_URL previously hard-coded in
# infra/helm/aivo-service/values-*.yaml `env:` is replaced by this
# ESO-delivered credentialed URL.
#
# This module supersedes the static manifests in infra/k8s/base/nats for
# terraform-managed environments (those manifests remain for clusters
# bootstrapped without terraform; see infra/terraform/README.md).
# =============================================================================

locals {
  release  = "nats"
  hostname = "${local.release}.${var.namespace}.svc.cluster.local"
}

resource "random_password" "app_user" {
  length  = 40
  special = false
}

resource "helm_release" "nats" {
  name       = local.release
  namespace  = var.namespace
  repository = "https://nats-io.github.io/k8s/helm/charts/"
  chart      = "nats"
  version    = var.chart_version

  values = [yamlencode({
    config = {
      cluster = {
        enabled  = var.cluster_replicas > 1
        replicas = var.cluster_replicas
      }
      jetstream = {
        enabled = true
        fileStore = {
          pvc = {
            size             = var.jetstream_storage_size
            storageClassName = var.storage_class
          }
        }
      }
      merge = {
        authorization = {
          users = [
            {
              user     = var.app_username
              password = random_password.app_user.result
            },
          ]
        }
      }
    }
    podTemplate = {
      merge = {
        metadata = {
          labels = merge(var.tags, {
            "aivo.dev/environment" = var.environment
          })
        }
      }
    }
  })]
}
