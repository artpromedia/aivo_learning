output "s3_endpoint" {
  value       = local.s3_endpoint
  description = "In-cluster S3 endpoint (http://minio.<ns>.svc.cluster.local:9000)."
}

output "minio_server" {
  value       = "${local.minio_host}:9000"
  description = "host:port form consumed by the aminueza/minio provider in the env roots."
}

output "root_user" {
  value       = random_password.root_user.result
  sensitive   = true
  description = "MinIO root user — copy into the staging/production workspace variables (minio_user)."
}

output "root_password" {
  value       = random_password.root_password.result
  sensitive   = true
  description = "MinIO root password — copy into the staging/production workspace variables (minio_password)."
}

output "kes_endpoint" {
  value       = "https://${local.kes_host}:7373"
  description = "KES endpoint MinIO uses for SSE-KMS."
}
