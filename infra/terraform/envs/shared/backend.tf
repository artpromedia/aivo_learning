# Remote state: Terraform Cloud (same backend family as infra/cloudflare —
# CI authenticates with TF_TOKEN_app_terraform_io from the TF_API_TOKEN
# secret; see .github/workflows/infra-deploy.yml). One workspace per root:
#   envs/shared     -> aivo-secrets-shared
#   envs/staging    -> aivo-secrets-staging
#   envs/production -> aivo-secrets-production
# PR plans run `terraform init -backend=false` (infra-plan.yml) and never
# touch this state.
terraform {
  backend "remote" {
    hostname     = "app.terraform.io"
    organization = "artpromedia"

    workspaces {
      name = "aivo-secrets-shared"
    }
  }
}
