output "minio_server" {
  value       = module.minio_server.minio_server
  description = "host:port for the env roots' minio provider (minio_server tfvar)."
}

output "s3_endpoint_url" {
  value       = module.minio_server.s3_endpoint
  description = "S3 endpoint URL for the env roots (s3_endpoint_url tfvar) and service env vars."
}

output "minio_root_user" {
  value       = module.minio_server.root_user
  sensitive   = true
  description = "Copy into the staging/production workspace variable minio_user (sensitive)."
}

output "minio_root_password" {
  value       = module.minio_server.root_password
  sensitive   = true
  description = "Copy into the staging/production workspace variable minio_password (sensitive)."
}

output "vault_kv_mount" {
  value       = module.vault_core.kv_mount
  description = "KV v2 mount for runtime credentials."
}

output "vault_service_policies" {
  value       = module.vault_core.service_policies
  description = "Per-service Vault policies applied from infra/vault/*.hcl."
}
