output "host" {
  value       = local.hostname
  description = "In-cluster DNS name of the NATS service."
}

output "nats_url" {
  value       = "nats://${var.app_username}:${random_password.app_user.result}@${local.hostname}:4222"
  sensitive   = true
  description = "Authenticated NATS_URL for the env root to write to Vault (secret/aivo-<env>/platform)."
}
