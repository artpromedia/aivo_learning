terraform {
  required_version = ">= 1.7.0"

  required_providers {
    # MinIO is S3-compatible: buckets, versioning, lifecycle, object-lock and
    # default SSE-KMS are all managed through the AWS provider pointed at the
    # in-cluster MinIO endpoint (see the provider config in envs/*). MinIO's
    # ADMIN surface (IAM users/policies/service-accounts, KES keys) is not an
    # S3 API, so those are applied by the idempotent hardening Job below with
    # terraform-minted key material.
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.33"
    }
    vault = {
      source  = "hashicorp/vault"
      version = "~> 4.4"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}
