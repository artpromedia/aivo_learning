# No variable in this module ever carries a real secret value. The application
# role password is minted inside the module (random_password) and surfaces only
# through the sensitive `database_url` output, which the env root writes to
# Vault (secret/aivo-<env>/platform). See infra/terraform/README.md — "Secrets
# in state".

variable "environment" {
  type        = string
  description = "Deployment environment (staging | production). Used for naming and tags."

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be staging or production."
  }
}

variable "namespace" {
  type        = string
  description = "Kubernetes namespace the PostgreSQL cluster lives in (aivo-staging | aivo-prod)."
}

variable "cluster_name" {
  type        = string
  description = "CloudNativePG Cluster name (per-env, e.g. aivo-staging-pg)."
}

variable "instances" {
  type        = number
  default     = 3
  description = "Number of PostgreSQL instances (1 primary + N-1 streaming replicas). Production: 3 (one per k3s node); staging: 1."
}

variable "postgres_image" {
  type        = string
  default     = "ghcr.io/cloudnative-pg/postgresql:16.4"
  description = "PostgreSQL container image (major version 16 matches the legacy db1 host)."
}

variable "storage_size" {
  type        = string
  default     = "50Gi"
  description = "PVC size per instance."
}

variable "storage_class" {
  type        = string
  default     = "hcloud-volumes"
  description = "StorageClass for data volumes (Hetzner CSI)."
}

variable "database_name" {
  type        = string
  description = "Application database name (e.g. aivo_staging / aivo_prod)."
}

variable "app_username" {
  type        = string
  default     = "aivo_app"
  description = "Application role. Owns the app database, so it holds CREATE on the schema — the same role runs migrations (verified live by scripts/ci/secret-preflight-live.mjs)."
}

variable "resources" {
  type = object({
    requests = map(string)
    limits   = map(string)
  })
  default = {
    requests = { cpu = "500m", memory = "1Gi" }
    limits   = { cpu = "2", memory = "4Gi" }
  }
  description = "Pod resources for each PostgreSQL instance."
}

variable "backup" {
  type = object({
    enabled        = bool
    bucket         = string
    endpoint_url   = string
    s3_secret_name = string
    retention      = string
    schedule       = string
  })
  default = {
    enabled        = false
    bucket         = ""
    endpoint_url   = ""
    s3_secret_name = ""
    retention      = "30d"
    schedule       = "0 0 2 * * *"
  }
  description = "Barman object-store backups to the per-env aivo-<env>-pg-backups MinIO bucket. s3_secret_name must hold ACCESS_KEY_ID / ACCESS_SECRET_KEY keys (created by the env root from module.object_storage outputs)."
}

variable "tags" {
  type        = map(string)
  default     = {}
  description = "Common labels applied to every resource."
}

variable "pooler" {
  type = object({
    enabled           = bool
    instances         = number
    default_pool_size = number
    max_client_conn   = number
  })
  default = {
    enabled           = false
    instances         = 2
    default_pool_size = 40
    max_client_conn   = 2000
  }
  description = "CNPG Pooler (PgBouncer, transaction mode) in front of the rw service (B14/G-009, D-02 Case A). Services connect through it; migrations keep the direct rw URL (database_url output)."
}
