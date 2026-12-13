# Cloudflare Secrets Template (REDACTED)

> Copy-paste shapes for Cloudflare/Terraform credentials. Replace `REDACTED` in your
> shell only. See [`cloudflare-provisioning.md`](./cloudflare-provisioning.md).

## Terraform apply (platform-admin cache-bypass ruleset)

The Cloudflare Access application for `admin.aivolearning.com` is managed in
the Zero Trust dashboard (team `aivolearning`), not by Terraform. This root
only manages the cache-bypass ruleset. See `infra/cloudflare/README.md`.

```bash
cd infra/cloudflare
export CLOUDFLARE_API_TOKEN=REDACTED            # Zone edit scope

terraform init
terraform plan \
  -var cloudflare_account_id=REDACTED \
  -var cloudflare_zone_id=REDACTED
# Review: NOTHING under the existing zone/DNS may be destroyed or recreated,
# and nothing may be created under cloudflare_zero_trust_access_*.

terraform apply \
  -var cloudflare_account_id=REDACTED \
  -var cloudflare_zone_id=REDACTED
```

## Cloudflare Access values (dashboard, never committed)

```bash
REPO=artpromedia/aivo-learning-enterprise-ready
# AUD tag: Zero Trust dashboard > Access controls > Applications >
# admin.aivolearning.com > Overview > Application Audience (AUD) Tag.
# Each command below reads the value from stdin (paste, then Ctrl-D), so it
# never lands in shell history.
vault kv patch secret/aivo-prod/platform-admin CF_ACCESS_AUD=-   # ESO -> web-platform-admin-secrets
gh secret set CF_ACCESS_AUD --repo "$REPO" --env production       # secret preflight

# Service token for the deploy-time platform login gate (Access controls >
# Service credentials > Service tokens), included in a Service Auth policy on
# the admin application:
gh secret set PLATFORM_GATE_CF_ACCESS_CLIENT_ID     --repo "$REPO" --env production
gh secret set PLATFORM_GATE_CF_ACCESS_CLIENT_SECRET --repo "$REPO" --env production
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
