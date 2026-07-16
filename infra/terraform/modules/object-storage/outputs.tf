output "bucket_names" {
  value       = local.bucket_name
  description = "Map of logical bucket key -> real per-env bucket name."
}

output "kms_key_names" {
  value       = local.kms_keys
  description = "KES SSE-KMS key names (these ARE the *_KMS_KEY_ID env values)."
}

output "s3_endpoint_url" {
  value       = var.s3_endpoint_url
  description = "S3 endpoint URL for services (AVATAR_S3_ENDPOINT / AWS_ENDPOINT_URL_S3 / DGOV_EXPORT_S3_ENDPOINT)."
}

output "s3_region" {
  value       = var.s3_region
  description = "Nominal region (AWS_REGION / *_S3_REGION)."
}

output "backup_credentials_vault_path" {
  value       = "${var.kv_mount}/${var.env_prefix}/storage/backup"
  description = "Vault KV path of the pg-backups credentials (consumed by the env root to build the CNPG backup Secret)."
}

output "backup_access_key" {
  value       = minio_iam_service_account.consumer["backup"].access_key
  sensitive   = true
  description = "pg-backups access key (fed to the CNPG barman Secret by the env root; never printed)."
}

output "backup_secret_key" {
  value       = minio_iam_service_account.consumer["backup"].secret_key
  sensitive   = true
  description = "pg-backups secret key (fed to the CNPG barman Secret by the env root; never printed)."
}
