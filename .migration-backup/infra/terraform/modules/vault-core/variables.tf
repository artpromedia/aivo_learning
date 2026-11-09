variable "env_prefixes" {
  type        = list(string)
  default     = ["aivo-staging", "aivo-prod"]
  description = "Environment prefixes under the KV mount (paths: secret/<prefix>/<area>)."
}

variable "kubernetes_host" {
  type        = string
  default     = "https://kubernetes.default.svc"
  description = "Kubernetes API address for the kubernetes auth backend config."
}

variable "eso_service_account" {
  type        = string
  default     = "external-secrets"
  description = "ServiceAccount name of the External Secrets Operator controller."
}

variable "eso_namespace" {
  type        = string
  default     = "external-secrets"
  description = "Namespace of the External Secrets Operator controller."
}

variable "policies_dir" {
  type        = string
  description = "Directory containing the per-service Vault policy files (infra/vault)."
}
