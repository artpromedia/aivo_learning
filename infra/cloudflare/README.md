# Cloudflare edge: Platform Admin (operator runbook)

IaC for Cloudflare settings on `admin.aivolearning.com`. Cloudflare is the
DNS/CDN proxy for the host. It does not gate sign-in. Okta workforce SSO (OIDC
with PKCE and the phishing-resistant ACR) in the Platform Admin app is the only
sign-in gate; the app also enforces the host allowlist, an isolated
audience-pinned session, RBAC, MFA/step-up and same-origin checks. Policy spec:
`docs/security/platform-admin-access-policy.md`.

> **The hostname and zone already exist.** This Terraform attaches a cache rule
> to the EXISTING zone/host. It does NOT create the DNS record and MUST NOT
> replace the zone. Always `plan` first and review the diff before `apply`.

## Files
- `platform-admin-edge.tf`: cache-bypass ruleset for the admin host.
- `variables.tf`: account and zone IDs.
- `tests/platform-admin-edge.tftest.hcl`: mock-provider test of the ruleset.

## Cloudflare Access removal
Platform Admin no longer uses Cloudflare Access. Earlier revisions of this root
managed an Access application, an Access group, allow and deny policies and an
origin service token. That code is gone. The next apply of this root (the
manual, approval-gated Infra Apply workflow, or `apply.sh apply`) destroys any
of those resources still tracked in state. That destroy is the intended
removal. Review the plan: it should destroy only `cloudflare_zero_trust_access_*`
resources and must not touch the zone, DNS records or the cache ruleset. The
API token needs Access edit scope for that one apply; Zone edit scope is enough
afterwards.

The repository secrets `CLOUDFLARE_ACCESS_IDP_ID`,
`CLOUDFLARE_PLATFORM_ADMIN_IDP_GROUP_ID` and `CLOUDFLARE_PLATFORM_ADMIN_EMAILS`
are no longer read and can be deleted after that apply.

## Prerequisites
- Terraform >= 1.5 (>= 1.7 for the mock-provider test), `cloudflare` provider ~> 4.40.
- `CLOUDFLARE_API_TOKEN` with Zone edit scope (export in the shell).
- Account ID and zone ID for `aivolearning.com`.

Set repository Actions secrets `CLOUDFLARE_API_TOKEN`,
`CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_ZONE_ID`. Infra Plan and the
approval-gated Infra Apply map these to Terraform. For a local operator plan:

```sh
export TF_VAR_cloudflare_account_id="$CLOUDFLARE_ACCOUNT_ID"
export TF_VAR_cloudflare_zone_id="$CLOUDFLARE_ZONE_ID"
bash infra/cloudflare/apply.sh plan
```

Validate with `terraform fmt -check -recursive`, `terraform validate`, and
`terraform test`. Infra Plan runs the ruleset test without Cloudflare
credentials before its live plan.

## Enable Authenticated Origin Pulls (origin-bypass, §6)
Not all provider versions expose AOP per-host cleanly; do it in the dashboard or
via API, then record it here:
- Cloudflare dashboard → SSL/TLS → Origin Server → **Authenticated Origin Pulls**
  → enable for `admin.aivolearning.com` (host-level), and configure ingress-nginx
  to require the Cloudflare origin-pull client certificate.
- Verify: a `curl` to the origin IP without the CF client cert is refused
  (`scripts/verify-platform-origin-protection.sh`).

## Exported state (documented infrastructure state)
After apply, commit the sanitized plan/outputs summary alongside this README so
the live configuration is reproducible:
```sh
terraform plan -out tfplan && terraform show -no-color tfplan > APPLIED-state.txt
```
(Do not commit `*.tfstate` or secrets; store state in the team remote backend.)

## Rollback
- Cache rule: set `enabled = false` on the rule or revert the commit, then
  `terraform apply`.
- Never `terraform destroy` the zone. See `docs/runbooks/platform-admin-rollback.md`.
