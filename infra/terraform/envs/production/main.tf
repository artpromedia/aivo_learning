# =============================================================================
# envs/production — namespaced data plane for aivo-prod (apply AFTER shared,
# behind the production Environment approval gate in infra-deploy.yml).
# HA sizing: 3-instance PostgreSQL, replicated Redis, 3-node NATS/JetStream —
# one instance per k3s node (aivo-app1/app2/ml1).
# =============================================================================

locals {
  environment = "production"
  namespace   = "aivo-prod"
  env_prefix  = "aivo-prod"

  tags = {
    "aivo.dev/environment" = local.environment
  }
}

resource "kubernetes_namespace_v1" "env" {
  metadata {
    name = local.namespace
    labels = {
      # NetworkPolicies in the helm chart match on this label.
      name                           = local.namespace
      "app.kubernetes.io/part-of"    = "aivo-platform"
      "app.kubernetes.io/managed-by" = "terraform"
      "aivo.dev/environment"         = local.environment
    }
  }
}

# --- Object storage (buckets, SSE-KMS keys, per-consumer credentials -> Vault) --
module "object_storage" {
  source = "../../modules/object-storage"

  environment             = local.environment
  env_prefix              = local.env_prefix
  s3_endpoint_url         = var.s3_endpoint_url
  evidence_retention_days = 365
  tags                    = local.tags
}

# CNPG barman credentials Secret (from the backup service account).
resource "kubernetes_secret_v1" "pg_backup_s3" {
  metadata {
    name      = "pg-backup-s3"
    namespace = kubernetes_namespace_v1.env.metadata[0].name
    labels    = local.tags
  }

  data = {
    ACCESS_KEY_ID     = module.object_storage.backup_access_key
    ACCESS_SECRET_KEY = module.object_storage.backup_secret_key
  }
}

# --- PostgreSQL -------------------------------------------------------------------
module "postgres" {
  source = "../../modules/postgres-cnpg"

  environment   = local.environment
  namespace     = kubernetes_namespace_v1.env.metadata[0].name
  cluster_name  = "aivo-prod-pg"
  instances     = 3
  storage_size  = "100Gi"
  database_name = "aivo_prod"

  resources = {
    requests = { cpu = "1", memory = "2Gi" }
    limits   = { cpu = "4", memory = "8Gi" }
  }

  backup = {
    enabled        = true
    bucket         = module.object_storage.bucket_names["pg-backups"]
    endpoint_url   = var.s3_endpoint_url
    s3_secret_name = kubernetes_secret_v1.pg_backup_s3.metadata[0].name
    retention      = "30d"
    schedule       = "0 0 2 * * *"
    # SEC-3: SSE for every WAL segment and base backup (docs/devops/backup-encryption.md).
    encryption = "AES256"
  }

  tags = local.tags
}

# --- Redis ------------------------------------------------------------------------
module "redis" {
  source = "../../modules/redis"

  environment   = local.environment
  namespace     = kubernetes_namespace_v1.env.metadata[0].name
  architecture  = "replication"
  replica_count = 2
  storage_size  = "8Gi"
  tags          = local.tags
}

# --- NATS (JetStream) ---------------------------------------------------------------
module "nats" {
  source = "../../modules/nats"

  environment            = local.environment
  namespace              = kubernetes_namespace_v1.env.metadata[0].name
  cluster_replicas       = 3
  jetstream_storage_size = "10Gi"
  tags                   = local.tags
}

# --- Vault: platform connection strings (TF-owned document) -------------------------
# secret/aivo-prod/platform is written EXCLUSIVELY by terraform; the
# vault-seed-paths.sh scaffolder skips it. ESO reads the fields by name.
resource "vault_kv_secret_v2" "platform" {
  mount               = "secret"
  name                = "${local.env_prefix}/platform"
  delete_all_versions = false

  data_json = jsonencode({
    DATABASE_URL = module.postgres.database_url
    REDIS_URL    = module.redis.redis_url
    NATS_URL     = module.nats.nats_url
  })

  custom_metadata {
    data = {
      managed_by  = "terraform"
      module      = "infra/terraform/envs/production"
      environment = local.environment
    }
  }
}
