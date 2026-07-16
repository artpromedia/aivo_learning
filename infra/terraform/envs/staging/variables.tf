# The ONLY sensitive inputs are the MinIO admin credentials, which are the
# shared root's generated outputs relayed through SENSITIVE workspace
# variables — they are still not real-world third-party secrets and no
# default ever contains a value. Everything else is addressing/sizing.

variable "kubeconfig_path" {
  type        = string
  default     = "~/.kube/config"
  description = "Kubeconfig for the k3s cluster."
}

variable "vault_address" {
  type        = string
  default     = "https://vault.vault.svc.cluster.local:8200"
  description = "Vault address as reachable from where terraform runs."
}

variable "minio_server" {
  type        = string
  default     = "minio.minio.svc.cluster.local:9000"
  description = "MinIO host:port (shared root output minio_server)."
}

variable "minio_user" {
  type        = string
  sensitive   = true
  description = "MinIO admin user (shared root output minio_root_user; set as a sensitive workspace variable)."
}

variable "minio_password" {
  type        = string
  sensitive   = true
  description = "MinIO admin password (shared root output minio_root_password; set as a sensitive workspace variable)."
}

variable "s3_endpoint_url" {
  type        = string
  default     = "http://minio.minio.svc.cluster.local:9000"
  description = "S3 endpoint URL services use."
}

variable "s3_region" {
  type        = string
  default     = "us-east-1"
  description = "Nominal region for S3 SDK compatibility (MinIO default)."
}
