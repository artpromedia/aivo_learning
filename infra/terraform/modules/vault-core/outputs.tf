output "kv_mount" {
  value       = vault_mount.kv.path
  description = "KV v2 mount for runtime credentials (secret)."
}

output "kes_mount" {
  value       = vault_mount.kes.path
  description = "KV v2 mount for the MinIO KES key store."
}

output "transit_mount" {
  value       = vault_mount.transit.path
  description = "Transit mount for platform envelope keys."
}

output "eso_role" {
  value       = vault_kubernetes_auth_backend_role.external_secrets.role_name
  description = "Kubernetes auth role bound to the ESO service account."
}

output "service_policies" {
  value       = sort([for p in vault_policy.service : p.name])
  description = "Per-service policies applied from infra/vault/*.hcl."
}
