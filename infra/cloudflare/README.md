# Cloudflare edge: Platform Admin (operator runbook)

IaC for Cloudflare settings on `admin.aivolearning.com`. Cloudflare is the
DNS/CDN proxy for the host and Cloudflare Access gates it at the edge. Behind
Access, the Platform Admin app verifies the Access JWT, then enforces its own
sign-in (email + password + MFA through identity-svc), the host allowlist, an
isolated audience-pinned session, RBAC, step-up and same-origin checks. Policy
spec: `docs/security/platform-admin-access-policy.md`.

> **The hostname and zone already exist.** This Terraform attaches a cache rule
> to the EXISTING zone/host. It does NOT create the DNS record and MUST NOT
> replace the zone. Always `plan` first and review the diff before `apply`.

## Files
- `platform-admin-edge.tf`: cache-bypass ruleset for the admin host.
- `variables.tf`: account and zone IDs.
- `tests/platform-admin-edge.tftest.hcl`: mock-provider test of the ruleset.

## Cloudflare Access is dashboard-managed
The Access application for `admin.aivolearning.com` and its policies are
managed in the Cloudflare Zero Trust dashboard, team `aivolearning`
(`aivolearning.cloudflareaccess.com`). This root does not declare any Access
resource, so an apply can neither create a second application nor overwrite
the dashboard settings. Change the application, its login methods, its
policies and its session settings in the dashboard only. Never add
`cloudflare_zero_trust_access_*` (or `cloudflare_access_*`) resources here;
Infra Plan fails if any appear.

### Stale Access resources from earlier revisions
Earlier revisions of this root declared an Access application, an Access
group, allow and deny policies and an origin service token. That code is gone.

This root has no remote backend: there is no `backend` or `cloud` block, so
`terraform init` uses local state in the working directory. That has three
consequences:

- **CI applies start from empty state.** The Infra Apply workflow runs on a
  fresh runner, so its plan never contains resources created by earlier
  revisions, and no CI apply destroys them. Removing the Access code from this
  root therefore deleted nothing in Cloudflare.
- **Anything an earlier CI apply created may still be live.** If an earlier
  revision was applied through CI, the Access application, group, policies or
  service token it created are tracked by no state and stay in Cloudflare
  until someone deletes them. A second Terraform-created Access application for
  `admin.aivolearning.com` could exist next to the dashboard one.
- **Only a local `terraform.tfstate` can still track them.** If an operator ran
  `apply.sh` on their own machine against an earlier revision, the
  `terraform.tfstate` left in their `infra/cloudflare` checkout, if it still
  exists, is the only state that can. A plan from that checkout would show
  those resources as `destroy`.

What to do:

1. In the Zero Trust dashboard (team `aivolearning`), open Access controls >
   Applications and Access controls > Service credentials > Service tokens.
   Look for any application on `admin.aivolearning.com`, Access group or
   service token that is not one you created in the dashboard (for example the
   dashboard application and the `platform-login-gate` token below). Delete
   the extras in the dashboard, together with any Access group or reusable
   policy (Access controls > Policies) that only a deleted extra used.
2. If you still have a local `terraform.tfstate` from an earlier `apply.sh`
   run, run `terraform state list | grep -i access` there. Either delete those
   resources in the dashboard (step 1) and `terraform state rm` each address,
   or let an apply of the plan destroy them after checking that no planned
   destroy has the `id` of the dashboard application. That apply needs an API
   token with Access edit scope; Zone edit scope is enough otherwise.

The dashboard application was created in the dashboard, not by Terraform, so
no state tracks it and no apply can touch it unless someone imports it.

Infra Apply still guards the plan for this root: it refuses any plan that
creates or changes an Access resource, lists every Access resource a plan
would destroy (address, id, domain) in the job summary, and refuses those
destroys unless the run was started with `allow_stale_access_destroy` set to
true. With the current ephemeral CI state the destroy branch cannot fire; it
is a safety net for the case where a backend is added to this root later.
`apply.sh` prints the same warning and relies on the operator reviewing the
plan.

Ephemeral state has one more effect, which predates the Access removal: every
CI apply plans `cloudflare_ruleset.platform_admin_cache_bypass` as a create.
Once the ruleset exists in the zone, that create is expected to fail
(Cloudflare keeps one zone entry-point ruleset per phase), so an Infra Apply of this root that fails with a
ruleset-already-exists error is expected until a backend is added or the
ruleset is imported into the state being used.

The repository secrets `CLOUDFLARE_ACCESS_IDP_ID`,
`CLOUDFLARE_PLATFORM_ADMIN_IDP_GROUP_ID` and `CLOUDFLARE_PLATFORM_ADMIN_EMAILS`
are no longer read by any workflow and can be deleted. Staff email addresses
belong in the dashboard Allow policy, never in this repository.

## Deliver CF_ACCESS_AUD and the team domain
The app verifies `Cf-Access-Jwt-Assertion` against the team JWKS
(`https://aivolearning.cloudflareaccess.com/cdn-cgi/access/certs`) and the
application audience.

1. Copy the AUD tag from the dashboard: Access controls > Applications >
   `admin.aivolearning.com` > Overview > Application Audience (AUD) Tag.
2. Write it to Vault BEFORE the production ExternalSecret that lists it is
   applied (an ExternalSecret with one missing property fails the whole
   sync and blocks every other key in `web-platform-admin-secrets`):
   ```sh
   vault kv patch secret/aivo-prod/platform-admin CF_ACCESS_AUD=-   # reads stdin
   ```
3. Store the same value as the production GitHub Environment secret
   `CF_ACCESS_AUD` (Secret Preflight full scope checks presence and shape).

The production overlay (`infra/k8s/web/platform-admin/overlays/production`)
sets `CF_ACCESS_TEAM_DOMAIN: "aivolearning.cloudflareaccess.com"` and
`CF_ACCESS_ENFORCE: "true"`. `/api/ready` returns 503 while enforcement is on
and `CF_ACCESS_AUD` or `CF_ACCESS_TEAM_DOMAIN` is missing, so a rollout
without them stalls with the
previous pods still serving instead of 404ing every request. Staging has no
Access application and keeps enforcement off.

The platform-admin NetworkPolicy keeps TCP 443 egress open so the pod can
fetch the JWKS (`infra/k8s/overlays/hetzner/platform-admin-networkpolicy.yaml`).

## Service token for the production deploy smoke
`deploy-production.yml` probes `https://admin.aivolearning.com` in two jobs:
the `smoke-backend` host-routing check (`scripts/smoke/smoke-host-routing.sh`
through `reusable-smoke.yml`; the host is listed in `ci/components.json`
`hostRoutingAccessGated`) and `scripts/smoke/platform-login-gate.mjs`. With
Access in front, a runner without credentials is redirected to the Access
login and never reaches the app. Both therefore present a Cloudflare service
token, which Access accepts only
if a Service Auth policy on the admin application includes it. One-time
setup in the dashboard:

1. Zero Trust > Access controls > Service credentials > Service tokens >
   Create service token. Name it for its purpose (for example
   `platform-login-gate`) and choose a duration. Copy the Client ID and
   Client Secret when shown; the secret is shown once.
2. Access controls > Applications > `admin.aivolearning.com` > Policies >
   Add a policy. Action: Service Auth. Include: Service Token, the token from
   step 1. Save. Keep the existing Allow policy for staff unchanged.
3. Store the values as production GitHub Environment secrets
   `PLATFORM_GATE_CF_ACCESS_CLIENT_ID` and
   `PLATFORM_GATE_CF_ACCESS_CLIENT_SECRET` (`gh secret set <name> --env
   production` reads the value from stdin).

If either secret is missing, the host-routing check and the
`platform-login-gate` job each fail with an error that names it. If the token
is set but Access still redirects (token wrong, expired, revoked or not in a
Service Auth policy), both fail with "stopped at the Cloudflare Access login"
instead of an opaque status code. If the admin host answers 401 or 403 with
the token presented and no redirect, the host-routing check fails with that
status and "refused in front of the app": the app's health route is exempt
from the app's own Access check, so the refusal was given before the app.
Check first that the secrets hold the bare Client ID and Client Secret, not
the header lines the dashboard shows. `platform-login-gate` checks the token
before the fixture waiver (`PLATFORM_LOGIN_GATE_WAIVER`), so the waiver covers
missing operator fixtures only, never the token. Both scripts hand the token
to curl or fetch without printing it; the shell scripts pass it to curl as a
config on stdin, never on the command line. When the token expires, create a new
one, update the policy and both secrets.

`scripts/verify-platform-origin-protection.sh` accepts the same token as
`CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET` for its deployment-marker
check.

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
(Do not commit `*.tfstate` or secrets. This root has no remote backend yet, so
an operator's local `terraform.tfstate` is the only record of what an
`apply.sh` run created; keep it out of the repository.)

## Rollback
- Cache rule: set `enabled = false` on the rule or revert the commit, then
  `terraform apply`.
- Access: change or disable the application or its policies in the Zero Trust
  dashboard. To take the app-side check out of the path, set
  `CF_ACCESS_ENFORCE: "false"` in the production overlay and roll the
  deployment. See `docs/runbooks/platform-admin-rollback.md`.
- Never `terraform destroy` the zone.
