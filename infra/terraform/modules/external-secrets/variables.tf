variable "eso_chart_version" {
  type        = string
  default     = "0.10.5"
  description = "external-secrets chart version (pinned)."
}

variable "reloader_chart_version" {
  type        = string
  default     = "1.1.0"
  description = "stakater reloader chart version (pinned; the aivo-service chart's rotation-restart annotation depends on it)."
}

variable "eso_values_file" {
  type        = string
  description = "Path to infra/helm/external-secrets/values.yaml (single source of truth for ESO sizing)."
}

variable "cluster_secret_store_file" {
  type        = string
  description = "Path to infra/k8s/base/external-secrets/cluster-secret-store.yaml (single source of truth for the k8s-secret-store definition)."
}
