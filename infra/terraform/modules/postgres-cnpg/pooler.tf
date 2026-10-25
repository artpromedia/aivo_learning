# =============================================================================
# CNPG Pooler — PgBouncer in front of the cluster primary (B14 / G-009, D-02
# Case A: CNPG serves the environment).
# -----------------------------------------------------------------------------
# The fleet's connection math fails without a pooler: 24 Node services ×
# PG_POOL_MAX × HPA replicas lands far above max_connections=200. The Pooler
# runs PgBouncer in TRANSACTION mode (server connections are shared per
# statement-transaction), so services must run with postgres.js prepared
# statements off — the chart sets PG_POOLER=transaction (packages/db
# createDb() then passes prepare: false).
#
# OPERATOR NOTES (also in docs/launch-redteam-2026-10-27/changes/B14.md):
#   * Services connect through the pooler (pooler_database_url is written to
#     Vault as DATABASE_URL by the env root). Migrations and CREATE INDEX
#     CONCURRENTLY must connect DIRECTLY to the rw service (DATABASE_URL_DIRECT
#     in the same Vault doc): session advisory locks and CONCURRENTLY both
#     break through a transaction pooler.
#   * This is Case A of the D-02 decision. If production actually runs on the
#     db1 single host (10.0.0.1, docs/devops/server-inventory.md), apply the
#     standalone PgBouncer in infra/k8s/base/pgbouncer/ instead (Case B) and
#     do not enable this resource.
# =============================================================================

locals {
  pooler_name = "${var.cluster_name}-pooler-rw"
  pooler_host = "${local.pooler_name}.${var.namespace}.svc.cluster.local"
}

resource "kubernetes_manifest" "pooler" {
  count = var.pooler.enabled ? 1 : 0

  manifest = {
    apiVersion = "postgresql.cnpg.io/v1"
    kind       = "Pooler"
    metadata = {
      name      = local.pooler_name
      namespace = var.namespace
      labels    = local.labels
    }
    spec = {
      cluster   = { name = var.cluster_name }
      instances = var.pooler.instances
      type      = "rw"

      pgbouncer = {
        poolMode = "transaction"
        parameters = {
          # Client-side ceiling: the CI budget gate
          # (scripts/ci/check-db-connection-budget.mjs) asserts
          # Σ(service maxReplicas × PG_POOL_MAX) stays under this.
          max_client_conn = tostring(var.pooler.max_client_conn)
          # Server-side pool per (user, database) pair — one app user, one
          # database, so instances × default_pool_size is the whole backend
          # footprint; it must stay well under max_connections=200 so
          # migrations/ops retain direct headroom (budget gate caps it ≤ 180).
          default_pool_size = tostring(var.pooler.default_pool_size)
        }
      }

      # One PgBouncer per node where possible; the operator manages the
      # Deployment and a matching PDB from this template.
      template = {
        metadata = { labels = local.labels }
        spec = {
          containers = []
          affinity = {
            podAntiAffinity = {
              preferredDuringSchedulingIgnoredDuringExecution = [
                {
                  weight = 100
                  podAffinityTerm = {
                    topologyKey = "kubernetes.io/hostname"
                    labelSelector = {
                      matchLabels = { "cnpg.io/poolerName" = local.pooler_name }
                    }
                  }
                }
              ]
            }
          }
        }
      }
    }
  }

  depends_on = [kubernetes_manifest.cluster]
}
