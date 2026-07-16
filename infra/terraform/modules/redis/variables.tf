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
  default     = "20.3.0"
  description = "Bitnami Redis chart version (pinned)."
}

variable "architecture" {
  type        = string
  default     = "replication"
  description = "standalone (staging) or replication (production, master + replicas)."
}

variable "replica_count" {
  type        = number
  default     = 2
  description = "Replica count when architecture = replication."
}

variable "storage_size" {
  type        = string
  default     = "8Gi"
  description = "PVC size."
}

variable "storage_class" {
  type        = string
  default     = "hcloud-volumes"
  description = "StorageClass (Hetzner CSI)."
}

variable "resources" {
  type = object({
    requests = map(string)
    limits   = map(string)
  })
  default = {
    requests = { cpu = "100m", memory = "256Mi" }
    limits   = { cpu = "500m", memory = "1Gi" }
  }
  description = "Pod resources."
}

variable "tags" {
  type        = map(string)
  default     = {}
  description = "Common labels."
}
