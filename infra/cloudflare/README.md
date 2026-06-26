# Cloudflare Access — Platform Admin (operator runbook)

IaC for the `admin.aivolearning.com` edge identity layer. Policy spec:
`docs/security/platform-admin-access-policy.md`.

> **The hostname and zone already exist.** This Terraform attaches an Access
> application + policies + a cache rule to the EXISTING zone/host. It does NOT
> create the DNS record and MUST NOT replace the zone. Always `plan` first and
> review the diff before `apply`.

## Files
- `platform-admin-access.tf` — Access app, group, allow/deny policies, service
  token, cache-bypass ruleset, outputs.
- `variables.tf` — account/zone/IdP IDs and optional posture/geo inputs.

## Prerequisites
- Terraform ≥ 1.5, `cloudflare` provider ~> 4.40.
- `CLOUDFLARE_API_TOKEN` with Access + Zone edit scope (export in the shell).
- Account ID, zone ID for `aivolearning.com`, the approved IdP ID, and the
  Platform-Admins IdP group object ID.

## First apply
```sh
cd infra/cloudflare
export CLOUDFLARE_API_TOKEN=...
terraform init
terraform plan \
  -var cloudflare_account_id=$ACCOUNT \
  -var cloudflare_zone_id=$ZONE \
  -var idp_id=$IDP \
  -var platform_admin_idp_group_id=$GROUP
# Review: NOTHING under the existing zone/DNS should be destroyed/recreated.
terraform apply <same vars>
terraform output platform_admin_access_aud   # → set as CF_ACCESS_AUD in the K8s Secret
```

## Enable Authenticated Origin Pulls (origin-bypass, §6)
Not all provider versions expose AOP per-host cleanly; do it in the dashboard or
via API, then record it here:
- Cloudflare dashboard → SSL/TLS → Origin Server → **Authenticated Origin Pulls**
  → enable for `admin.aivolearning.com` (host-level), and configure ingress-nginx
  to require the Cloudflare origin-pull client certificate.
- Verify: a `curl` to the origin IP without the CF client cert is refused.

## Exported state (documented infrastructure state)
After apply, commit the sanitized plan/outputs summary alongside this README so
the live policy is reproducible:
```sh
terraform plan -out tfplan && terraform show -no-color tfplan > APPLIED-state.txt
```
(Do not commit `*.tfstate` or secrets; store state in the team remote backend.)

## Rollback
- Tighten/deny: flip the allow policy off or raise `deny_everyone_else` to
  precedence 1, `terraform apply` (immediate).
- Full revert: `terraform destroy` the Access app/policies ONLY — never the zone.
  See `docs/runbooks/platform-admin-rollback.md`.
