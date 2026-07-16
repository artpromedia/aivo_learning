terraform {
  required_version = ">= 1.7.0"

  required_providers {
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.16"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.33"
    }
    vault = {
      source  = "hashicorp/vault"
      version = "~> 4.4"
    }
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

provider "kubernetes" {
  config_path = var.kubeconfig_path
}

provider "helm" {
  kubernetes {
    config_path = var.kubeconfig_path
  }
}

# Token comes from the VAULT_TOKEN environment variable (never a tfvar).
provider "vault" {
  address = var.vault_address
}

# S3-compatible mode against the in-cluster MinIO. minio_user/minio_password
# are the shared root's sensitive outputs, set as SENSITIVE workspace
# variables (see ../../README.md — "Cross-root wiring").
provider "aws" {
  access_key = var.minio_user
  secret_key = var.minio_password
  region     = var.s3_region

  s3_use_path_style           = true
  skip_credentials_validation = true
  skip_metadata_api_check     = true
  skip_region_validation      = true
  skip_requesting_account_id  = true

  endpoints {
    s3 = var.s3_endpoint_url
  }
}
