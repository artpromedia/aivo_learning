# Cloudflare Secrets Template (REDACTED)

> Copy-paste shapes for Cloudflare/Terraform credentials. Replace `REDACTED` in your
> shell only. See [`cloudflare-provisioning.md`](./cloudflare-provisioning.md).

## Terraform apply (platform-admin Access)

```bash
cd infra/cloudflare
export CLOUDFLARE_API_TOKEN=REDACTED            # Access + Zone edit scope

terraform init
terraform plan \
  -var cloudflare_account_id=REDACTED \
  -var cloudflare_zone_id=REDACTED \
  -var idp_id=REDACTED \
  -var platform_admin_idp_group_id=REDACTED
# Review: NOTHING under the existing zone/DNS may be destroyed or recreated.

terraform apply \
  -var cloudflare_account_id=REDACTED \
  -var cloudflare_zone_id=REDACTED \
  -var idp_id=REDACTED \
  -var platform_admin_idp_group_id=REDACTED

# Feed the Access AUD to the platform-admin pod (K8s Secret), never committed:
terraform output -raw platform_admin_access_aud   # -> CF_ACCESS_AUD
```

## Optional hardening vars

```hcl
# terraform.tfvars (do not commit real values)
break_glass_emails       = ["REDACTED@aivolearning.com"]   # keep minimal; audited
require_device_posture   = false
device_posture_rule_ids  = []
allowed_country_codes    = []                               # e.g. ["US","CA"]
```

## Origin TLS (Cloudflare Origin CA → K8s)

```bash
# Issue an Origin CA cert in the dashboard (SSL/TLS -> Origin Server), then:
kubectl -n aivo-prod create secret tls cloudflare-origin-tls \
  --cert=origin.pem --key=origin.key
# Enable Authenticated Origin Pulls for each live host (dashboard or API) and
# configure ingress-nginx to require the Cloudflare origin-pull client cert.
```

## GitHub wiring (so CI can plan/apply)

```bash
REPO=artpromedia/aivo-learning-enterprise-ready
gh secret   set CLOUDFLARE_API_TOKEN  --repo "$REPO"                 --body REDACTED   # plan
gh variable set CLOUDFLARE_ACCOUNT_ID --repo "$REPO"                 --body REDACTED
gh secret   set CLOUDFLARE_API_TOKEN  --repo "$REPO" --env production --body REDACTED  # apply
gh secret   set TF_API_TOKEN          --repo "$REPO" --env production --body REDACTED
```

> **Never** commit `*.tfstate` or secrets. Store Terraform state in the team remote
> backend. Commit only a sanitized `terraform show` summary if you keep applied-state
> evidence (per `infra/cloudflare/README.md`).
