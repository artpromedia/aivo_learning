# Cloudflare & Routing — Provisioning Checklist

> DNS, Access, origin TLS, and host routing for `aivolearning.com`. The zone and
> hostnames **already exist**. Terraform in `infra/cloudflare/` attaches only the
> Platform Admin cache-bypass ruleset to the existing zone and **must not recreate
> it**. The Cloudflare Access application for `admin.aivolearning.com` is managed in
> the Zero Trust dashboard (team `aivolearning`), not in Terraform. Template:
> [`cloudflare-secrets-template.md`](./cloudflare-secrets-template.md).

## Credentials & IDs

| Name | Type | Where | Purpose |
|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | secret | GitHub repo (plan) + production Env (apply) | Zone edit (Access edit only for a one-off apply that removes stale Access resources from state, see `infra/cloudflare/README.md`) |
| `CLOUDFLARE_ACCOUNT_ID` | variable | GitHub Variable / TF var | account target |
| `cloudflare_zone_id` | config | TF var | existing `aivolearning.com` zone (do not recreate) |
| `CF_ACCESS_AUD` | secret | AUD tag copied from the dashboard Access application → Vault `aivo-prod/platform-admin` → K8s `web-platform-admin-secrets`; also the production GitHub secret `CF_ACCESS_AUD` | origin verifies Access JWT |
| `CF_ACCESS_TEAM_DOMAIN` | config | platform-admin overlays: `aivolearning.cloudflareaccess.com` | JWKS and issuer for the Access JWT |
| `PLATFORM_GATE_CF_ACCESS_CLIENT_ID` / `_SECRET` | secret | production GitHub Environment | service token for the deploy smoke (Service Auth policy on the admin application) |
| `cloudflare-origin-tls` | secret | K8s Secret per namespace | origin cert for Full-strict TLS |

## Required hostnames → backend

| Host | Backend | Live? | Notes |
|---|---|---|---|
| `aivolearning.com`, `www.` | web-marketing | **ghost** | no app in repo yet |
| `app.aivolearning.com` | web-learner (apps/web; parent/teacher/therapist/caregiver/learner surfaces) | ✅ | primary app |
| `parent.` `teacher.` `therapist.` | role surfaces of `app.` | n/a | **not separate hosts** in code; ghost if advertised |
| `district.aivolearning.com` | district & school admin app (web-admin) | **ghost** | app **not built yet** |
| `admin.aivolearning.com` | web-platform-admin | ✅ | **Cloudflare Access (dashboard-managed) + host allowlist + NetworkPolicy** |
| `help.aivolearning.com` | web-help-center | ✅ | |
| `status.aivolearning.com` | 301 → help.aivolearning.com/status | ✅ | `infra/k8s/overlays/hetzner/status-ingress.yaml`; DNS: proxied CNAME `status` → `help.aivolearning.com` |
| `api.aivolearning.com` | backend `/api/v1/*` | ✅ | rate-limited, CORS-scoped |
| `ws.aivolearning.com` | realtime (messaging/notify) | ✅ | websocket |

> **Post platform-admin separation (verify):** `admin.aivolearning.com → platform-admin`
> (internal control plane, Access-gated) and `district.aivolearning.com → district/school
> admin app` (customer-facing) are **distinct** apps with **distinct** session audiences.
> Today only platform-admin is built; the district app is a ghost route — do not point DNS
> at a live backend until it ships (the host-routing smoke gate enforces this).

## Steps

1. **DNS:** confirm A/AAAA/CNAME records for the live hosts point at the ingress
   origin IP (proxied/orange-cloud). Add `staging-*` records when the 5th-server
   staging cluster exists.
2. **TLS:** SSL mode **Full (strict)**; issue an **Origin CA cert** → store as
   `cloudflare-origin-tls` K8s Secret; enable **Authenticated Origin Pulls** so the
   origin refuses traffic that didn't transit Cloudflare.
3. **Access (platform-admin):** the owner created the Access application in the
   Zero Trust dashboard (team `aivolearning`, One-time PIN, Allow policy listing
   staff emails). Copy its AUD tag into Vault `aivo-prod/platform-admin`
   (`CF_ACCESS_AUD`) and the production GitHub secret `CF_ACCESS_AUD`. Add a
   service token and a Service Auth policy for the deploy smoke. Steps:
   `docs/runbooks/platform-admin-deployment.md`.
4. **Cache rule (platform-admin):** `infra/cloudflare/apply.sh plan` (review:
   nothing under the existing zone destroyed; see `infra/cloudflare/README.md` if
   the plan destroys stale Access resources, and check the Zero Trust dashboard
   for Access leftovers from earlier Terraform applies) → `apply.sh apply`.
5. **WAF / rate limits:** ModSecurity+OWASP CRS on web ingress; API rate limit
   (50 rps/IP).
6. **Verify:**
   - `curl -I https://admin.aivolearning.com` → redirected to the
     `aivolearning.cloudflareaccess.com` login.
   - `curl` to the **origin IP** without the CF client cert → refused (AOP works).
   - `bash scripts/smoke/smoke-host-routing.sh --env production` → live hosts 200 +
     HSTS; ghost routes do **not** answer as live.
   - `pnpm secrets:check:k8s` → `CF_ACCESS_AUD` present in `web-platform-admin-secrets`.

## Worker / R2 / Turnstile

No Cloudflare Workers are required by the current repo. R2 (if used for object
storage) shares the `CLOUDFLARE_API_TOKEN`/account; provision per-env buckets
(`aivo-{dev,staging,prod}-*`). Turnstile keys are not referenced — add only if bot
protection is introduced (would be public site-key + secret-key per env).
