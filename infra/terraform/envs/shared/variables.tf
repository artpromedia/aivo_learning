# No secret values here — the vault token comes from the VAULT_TOKEN env var
# and cluster access from the kubeconfig file. See terraform.tfvars.example.

variable "kubeconfig_path" {
  type        = string
  default     = "~/.kube/config"
  description = "Kubeconfig for the k3s cluster (CI writes it from the environment's KUBECONFIG_B64 secret)."
}

variable "vault_address" {
  type        = string
  default     = "https://vault.vault.svc.cluster.local:8200"
  description = "Vault address as reachable from where terraform runs. From outside the cluster use the bastion port-forward address (see README)."
}

variable "vault_address_in_cluster" {
  type        = string
  default     = "https://vault.vault.svc.cluster.local:8200"
  description = "Vault address as reachable from IN-cluster consumers (KES)."
}

variable "vault_skip_verify" {
  type        = bool
  default     = true
  description = "KES -> Vault TLS verification skip. The vault-tls listener cert is cluster-internal self-signed at bootstrap; switch to false once a trusted CA is in place."
}

variable "cnpg_chart_version" {
  type        = string
  default     = "0.22.1"
  description = "cloudnative-pg operator chart version (pinned)."
}

variable "vault_chart_version" {
  type        = string
  default     = "0.28.1"
  description = "hashicorp/vault chart version (pinned; values from infra/helm/vault/values.yaml)."
}

variable "minio_storage_size" {
  type        = string
  default     = "100Gi"
  description = "PVC size per MinIO server pod."
}
