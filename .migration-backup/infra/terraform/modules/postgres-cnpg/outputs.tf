output "rw_host" {
  value       = local.rw_host
  description = "In-cluster DNS name of the read-write (primary) service."
}

output "database_name" {
  value       = var.database_name
  description = "Application database name."
}

output "app_username" {
  value       = var.app_username
  description = "Application role (owns the database; also the migration role)."
}

output "database_url" {
  value       = "postgresql://${var.app_username}:${random_password.app.result}@${local.rw_host}:5432/${var.database_name}?sslmode=require"
  sensitive   = true
  description = "DATABASE_URL for the env root to write to Vault (secret/aivo-<env>/platform)."
}
