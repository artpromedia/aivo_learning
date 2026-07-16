terraform {
  required_version = ">= 1.7.0"

  required_providers {
    minio = {
      source  = "aminueza/minio"
      version = "~> 2.5"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.33"
    }
    vault = {
      source  = "hashicorp/vault"
      version = "~> 4.4"
    }
  }
}
