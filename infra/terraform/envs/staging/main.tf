# =============================================================================
# envs/staging — namespaced data plane for aivo-staging (apply AFTER shared).
# Everything is per-environment: its own PostgreSQL cluster, Redis, NATS,
# buckets and Vault paths — staging shares NOTHING with production
# (DB-001 / CACHE-001 / CACHE-002 isolation requirements).
# =============================================================================

locals {
  environment = "staging"
  namespace   = "aivo-staging"
  env_prefix  = "aivo-staging"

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
  evidence_retention_days = 30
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
  cluster_name  = "aivo-staging-pg"
  instances     = 1
  storage_size  = "20Gi"
  database_name = "aivo_staging"

  resources = {
    requests = { cpu = "250m", memory = "512Mi" }
    limits   = { cpu = "1", memory = "2Gi" }
  }

  backup = {
    enabled        = true
    bucket         = module.object_storage.bucket_names["pg-backups"]
    endpoint_url   = var.s3_endpoint_url
    s3_secret_name = kubernetes_secret_v1.pg_backup_s3.metadata[0].name
    retention      = "14d"
    schedule       = "0 0 3 * * *"
  }

  # B14 / G-009 (D-02 Case A): same transaction-mode pooler production runs,
  # so staging rehearses the exact connection path (prepare:false via
  # PG_POOLER=transaction) before launch. Smaller: one instance in front of
  # the single staging Postgres instance.
  pooler = {
    enabled           = true
    instances         = 1
    default_pool_size = 20
    max_client_conn   = 2000
  }

  tags = local.tags
}

# --- Redis ------------------------------------------------------------------------
module "redis" {
  source = "../../modules/redis"

  environment  = local.environment
  namespace    = kubernetes_namespace_v1.env.metadata[0].name
  architecture = "standalone"
  storage_size = "4Gi"
  tags         = local.tags
}

# --- NATS (JetStream) ---------------------------------------------------------------
module "nats" {
  source = "../../modules/nats"

  environment            = local.environment
  namespace              = kubernetes_namespace_v1.env.metadata[0].name
  cluster_replicas       = 1
  jetstream_storage_size = "5Gi"
  tags                   = local.tags
}

# --- Vault: platform connection strings (TF-owned document) -------------------------
# secret/aivo-staging/platform is written EXCLUSIVELY by terraform; the
# vault-seed-paths.sh scaffolder skips it. ESO reads the fields by name.
resource "vault_kv_secret_v2" "platform" {
  mount               = "secret"
  name                = "${local.env_prefix}/platform"
  delete_all_versions = false

  data_json = jsonencode({
    # Services connect THROUGH the transaction-mode pooler (B14/G-009);
    # migrations and CREATE INDEX CONCURRENTLY use DATABASE_URL_DIRECT.
    DATABASE_URL        = module.postgres.pooler_database_url
    DATABASE_URL_DIRECT = module.postgres.database_url
    REDIS_URL           = module.redis.redis_url
    NATS_URL            = module.nats.nats_url
  })

  custom_metadata {
    data = {
      managed_by  = "terraform"
      module      = "infra/terraform/envs/staging"
      environment = local.environment
    }
  }
}
