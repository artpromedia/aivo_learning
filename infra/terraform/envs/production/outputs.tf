output "namespace" {
  value       = kubernetes_namespace_v1.env.metadata[0].name
  description = "Environment namespace."
}

output "postgres_rw_host" {
  value       = module.postgres.rw_host
  description = "PostgreSQL primary service DNS."
}

output "redis_host" {
  value       = module.redis.host
  description = "Redis master service DNS."
}

output "nats_host" {
  value       = module.nats.host
  description = "NATS service DNS."
}

output "bucket_names" {
  value       = module.object_storage.bucket_names
  description = "Per-env bucket names (feed the *_S3_BUCKET env values)."
}

output "kms_key_names" {
  value       = module.object_storage.kms_key_names
  description = "KES SSE-KMS key names (feed the *_KMS_KEY_ID env values)."
}

output "s3_endpoint_url" {
  value       = module.object_storage.s3_endpoint_url
  description = "S3 endpoint URL (feed AVATAR_S3_ENDPOINT / AWS_ENDPOINT_URL_S3 / DGOV_EXPORT_S3_ENDPOINT)."
}
