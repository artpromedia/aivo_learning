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
  Platform-Admins IdP group object ID **or** an explicit admin email allowlist
  with One-Time PIN enabled in Cloudflare Zero Trust.
- `jq` for the operator wrapper's fail-closed JSON preflight.

## One-Time PIN (Option A)
External SSO inputs default to empty. Without both IdP and group IDs, Access
uses the account's enabled login methods (One-Time PIN must be enabled) and
allows only `platform_admin_emails` plus optional `break_glass_emails`.
Empty or invalid allowlists fail closed. Email addresses are trimmed and
deduplicated case-insensitively. No DNS record is created or changed.

Set repository Actions secrets `CLOUDFLARE_API_TOKEN`,
`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ZONE_ID`, and
`CLOUDFLARE_PLATFORM_ADMIN_EMAILS` (a JSON array of approved addresses).
Both Infra Plan and the approval-gated Infra Apply map these to Terraform.
For a local operator plan:

```sh
export TF_VAR_cloudflare_account_id="$CLOUDFLARE_ACCOUNT_ID"
export TF_VAR_cloudflare_zone_id="$CLOUDFLARE_ZONE_ID"
export CLOUDFLARE_PLATFORM_ADMIN_EMAILS='["approved-admin@example.com"]'
bash infra/cloudflare/apply.sh plan
```

One-Time PIN is **not MFA**. Application MFA/step-up and RBAC remain required.
Once both external SSO secrets (`CLOUDFLARE_ACCESS_IDP_ID` and
`CLOUDFLARE_PLATFORM_ADMIN_IDP_GROUP_ID`) are set, Access restricts login to that
IdP and requires `auth_method = "mfa"`, including for email-listed users.
The existing device-posture, geo, and default-deny rules remain unchanged.

Validate with `terraform fmt -check -recursive`, `terraform validate`, and
`terraform test` (Terraform >= 1.7 for mock-provider tests). Infra Plan runs the
authentication tests without Cloudflare credentials before its live plan.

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
terraform output platform_admin_access_aud   # the Access application AUD tag
```

## Deliver CF_ACCESS_AUD, then enable enforcement (the F-3 gap)
The AUD from `terraform output` is delivered to the pod via Vault → External
Secrets Operator — the same path as every other platform-admin secret. The
`web-platform-admin-secrets` ExternalSecret already maps
`CF_ACCESS_AUD` from `aivo-prod/platform-admin`
(`infra/k8s/external-secrets/production/externalsecrets.yaml`), so you only
write the value into Vault:
```sh
AUD=$(terraform output -raw platform_admin_access_aud)
vault kv patch aivo-prod/platform-admin CF_ACCESS_AUD="$AUD"
# ESO syncs it into the web-platform-admin-secrets Secret within refreshInterval.
```
Only AFTER the AUD is present in the pod, flip enforcement in the production
overlay (`infra/k8s/web/platform-admin/overlays/production`) so the ConfigMap
sets `CF_ACCESS_ENFORCE: "true"`, then roll the deployment. This is now
fail-safe: `/api/ready` (readinessProbe) reports 503 while `CF_ACCESS_ENFORCE=
true` but `CF_ACCESS_AUD` is missing (see `missingRequiredSecrets` in
`apps/platform-admin/src/lib/env.ts`), so a mis-ordered flip keeps the pod OUT
of the Service instead of 404-ing every request at the edge middleware.

Validate: authorized user (in the Access group, with SSO MFA or One-Time PIN) reaches the app;
unauthorized/expired-token/wrong-audience requests are rejected at the edge.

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
