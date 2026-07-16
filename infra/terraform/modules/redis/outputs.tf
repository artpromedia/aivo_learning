output "host" {
  value       = local.hostname
  description = "In-cluster DNS name of the Redis master."
}

output "redis_url" {
  value       = "redis://:${random_password.redis.result}@${local.hostname}:6379/0"
  sensitive   = true
  description = "REDIS_URL for the env root to write to Vault (secret/aivo-<env>/platform)."
}
