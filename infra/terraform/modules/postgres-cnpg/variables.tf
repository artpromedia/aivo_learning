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
    # SEC-3: server-side encryption for barman WAL + base backups. CNPG
    # accepts "AES256" (SSE-S3) or "aws:kms"; there is deliberately no way
    # to turn it off. Key custody: docs/devops/backup-encryption.md.
    encryption = optional(string, "AES256")
  })
  default = {
    enabled        = false
    bucket         = ""
    endpoint_url   = ""
    s3_secret_name = ""
    retention      = "30d"
    schedule       = "0 0 2 * * *"
    encryption     = "AES256"
  }
  description = "Barman object-store backups to the per-env aivo-<env>-pg-backups MinIO bucket. s3_secret_name must hold ACCESS_KEY_ID / ACCESS_SECRET_KEY keys (created by the env root from module.object_storage outputs). encryption is the server-side encryption barman requests for WAL and data (AES256 or aws:kms)."

  validation {
    condition     = contains(["AES256", "aws:kms"], var.backup.encryption)
    error_message = "backup.encryption must be \"AES256\" or \"aws:kms\" — backups are never written unencrypted."
  }
}

variable "tags" {
  type        = map(string)
  default     = {}
  description = "Common labels applied to every resource."
}
