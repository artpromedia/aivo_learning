variable "environment" {
  type        = string
  description = "Deployment environment (staging | production)."
}

variable "namespace" {
  type        = string
  description = "Kubernetes namespace (aivo-staging | aivo-prod)."
}

variable "chart_version" {
  type        = string
  default     = "1.2.6"
  description = "Official nats chart version (pinned)."
}

variable "cluster_replicas" {
  type        = number
  default     = 3
  description = "NATS server replicas (production: 3 across k3s nodes; staging: 1)."
}

variable "jetstream_storage_size" {
  type        = string
  default     = "10Gi"
  description = "JetStream file-store PVC size per server."
}

variable "storage_class" {
  type        = string
  default     = "hcloud-volumes"
  description = "StorageClass (Hetzner CSI)."
}

variable "app_username" {
  type        = string
  default     = "aivo"
  description = "NATS application user (non-secret; the password is minted in-module)."
}

variable "tags" {
  type        = map(string)
  default     = {}
  description = "Common labels."
}
