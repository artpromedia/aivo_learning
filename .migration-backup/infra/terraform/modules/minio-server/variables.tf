# No variable carries a real secret value: the MinIO root credential is
# minted in-module (random_password) and exposed only through sensitive
# outputs, which the operator copies into the staging/production workspace
# variables (see infra/terraform/README.md — "Cross-root wiring").

variable "namespace" {
  type        = string
  default     = "minio"
  description = "Namespace for the MinIO object-storage deployment."
}

variable "minio_chart_version" {
  type        = string
  default     = "5.3.0"
  description = "Official min.io chart version (pinned)."
}

variable "replicas" {
  type        = number
  default     = 4
  description = "MinIO server pods (distributed mode; 4 pods x 1 drive = EC:2 erasure set on the 3 k3s nodes)."
}

variable "storage_size" {
  type        = string
  default     = "100Gi"
  description = "PVC size per MinIO server pod."
}

variable "storage_class" {
  type        = string
  default     = "hcloud-volumes"
  description = "StorageClass (Hetzner CSI)."
}

variable "kes_image" {
  type        = string
  default     = "minio/kes:2024-11-25T13-44-31Z"
  description = "MinIO KES image (pinned) — the SSE-KMS bridge between MinIO and Vault."
}

variable "vault_kes_mount" {
  type        = string
  default     = "kes"
  description = "Vault KV v2 mount where KES stores its generated data-encryption keys (created by modules/vault-core)."
}

variable "vault_address" {
  type        = string
  description = "Vault address reachable from the KES pod (e.g. https://vault.vault.svc.cluster.local:8200)."
}

variable "vault_skip_verify" {
  type        = bool
  default     = false
  description = "Skip TLS verification from KES to Vault (only for bootstrap against a self-signed listener; supply the CA instead where possible)."
}

variable "tags" {
  type        = map(string)
  default     = {}
  description = "Common labels."
}
