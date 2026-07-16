terraform {
  backend "remote" {
    hostname     = "app.terraform.io"
    organization = "artpromedia"

    workspaces {
      name = "aivo-secrets-production"
    }
  }
}
