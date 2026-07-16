# No variable carries a real secret value; per-consumer access keys are
# minted by MinIO (minio_iam_service_account) and written straight into Vault
# KV (secret/aivo-<env>/storage/<consumer>) for ESO to distribute.

variable "environment" {
  type        = string
  description = "Deployment environment (staging | production)."

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be staging or production."
  }
}

variable "env_prefix" {
  type        = string
  description = "Vault KV env prefix (aivo-staging | aivo-prod)."
}

variable "s3_endpoint_url" {
  type        = string
  description = "S3 endpoint URL services use (http://minio.minio.svc.cluster.local:9000)."
}

variable "s3_region" {
  type        = string
  default     = "us-east-1"
  description = "Nominal region for S3 SDK compatibility (MinIO default)."
}

variable "minio_job_namespace" {
  type        = string
  default     = "minio"
  description = "Namespace for the bucket-hardening Job (KES keys, bucket SSE, WORM retention)."
}

variable "minio_admin_secret_name" {
  type        = string
  default     = "minio-root-credentials"
  description = "Secret in minio_job_namespace holding rootUser/rootPassword (created by modules/minio-server)."
}

variable "mc_image" {
  type        = string
  default     = "minio/mc:RELEASE.2024-11-17T19-35-25Z"
  description = "MinIO client image for the hardening Job (pinned)."
}

variable "evidence_retention_days" {
  type        = number
  default     = 365
  description = "Object-Lock COMPLIANCE default retention for the compliance-evidence bucket (STORE-005 WORM). 365 in production, 30 in staging."
}

variable "dsar_export_expiry_days" {
  type        = number
  default     = 30
  description = "Lifecycle expiry for DSAR export artifacts (DGOV-001: short-lived by design)."
}

variable "backup_expiry_days" {
  type        = number
  default     = 35
  description = "Lifecycle expiry for pgBackRest/barman backups (matches the 30d retention + margin)."
}

variable "kv_mount" {
  type        = string
  default     = "secret"
  description = "Vault KV v2 mount where per-consumer S3 credentials are written."
}

variable "tags" {
  type        = map(string)
  default     = {}
  description = "Common labels."
}
