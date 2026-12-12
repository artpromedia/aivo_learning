# Cloudflare & Routing — Provisioning Checklist

> DNS, origin TLS, cache rules and host routing for `aivolearning.com`. The zone and
> hostnames **already exist**. Terraform in `infra/cloudflare/` attaches the
> Platform Admin cache-bypass ruleset to the existing zone and **must not recreate
> it**. Cloudflare Access is not used: it was removed from Platform Admin on
> 2026-12-12 by owner decision, and Okta workforce SSO in the app is the only
> sign-in gate. Template:
> [`cloudflare-secrets-template.md`](./cloudflare-secrets-template.md).

## Credentials & IDs

| Name | Type | Where | Purpose |
|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | secret | GitHub repo (plan) + production Env (apply) | Zone edit (plus Access edit for the one apply that destroys the retired Access resources) |
| `CLOUDFLARE_ACCOUNT_ID` | variable | GitHub Variable / TF var | account target |
| `cloudflare_zone_id` | config | TF var | existing `aivolearning.com` zone (do not recreate) |
| `cloudflare-origin-tls` | secret | K8s Secret per namespace | origin cert for Full-strict TLS |

## Required hostnames → backend

| Host | Backend | Live? | Notes |
|---|---|---|---|
| `aivolearning.com`, `www.` | web-marketing | **ghost** | no app in repo yet |
| `app.aivolearning.com` | web-learner (apps/web; parent/teacher/therapist/caregiver/learner surfaces) | ✅ | primary app |
| `parent.` `teacher.` `therapist.` | role surfaces of `app.` | n/a | **not separate hosts** in code; ghost if advertised |
| `district.aivolearning.com` | district & school admin app (web-admin) | **ghost** | app **not built yet** |
| `admin.aivolearning.com` | web-platform-admin | ✅ | **Okta SSO + host allowlist + CF-IP ingress allowlist + NetworkPolicy** |
| `help.aivolearning.com` | web-help-center | ✅ | |
| `status.aivolearning.com` | 301 → help.aivolearning.com/status | ✅ | `infra/k8s/overlays/hetzner/status-ingress.yaml`; DNS: proxied CNAME `status` → `help.aivolearning.com` |
| `api.aivolearning.com` | backend `/api/v1/*` | ✅ | rate-limited, CORS-scoped |
| `ws.aivolearning.com` | realtime (messaging/notify) | ✅ | websocket |

> **Post platform-admin separation (verify):** `admin.aivolearning.com → platform-admin`
> (internal control plane, Okta SSO sign-in) and `district.aivolearning.com → district/school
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
3. **Cache rule (platform-admin):** `infra/cloudflare/apply.sh plan` (review:
   nothing under the existing zone destroyed; destroying retired
   `cloudflare_zero_trust_access_*` resources is expected) → `infra/cloudflare/apply.sh apply`.
   Okta settings for the app are configured in the platform-admin overlay
   (`PLATFORM_SSO_*`, `WORKFORCE_PHISHING_RESISTANT_ACR`), not in Cloudflare.
4. **WAF / rate limits:** ModSecurity+OWASP CRS on web ingress; API rate limit
   (50 rps/IP).
5. **Verify:**
   - `curl -I https://admin.aivolearning.com/platform` → redirected to the app's
     `/login` (Okta SSO), never served without a platform session.
   - `curl` to the **origin IP** without the CF client cert → refused (AOP works).
   - `bash scripts/smoke/smoke-host-routing.sh --env production` → live hosts 200 +
     HSTS; ghost routes do **not** answer as live.

## Worker / R2 / Turnstile

No Cloudflare Workers are required by the current repo. R2 (if used for object
storage) shares the `CLOUDFLARE_API_TOKEN`/account; provision per-env buckets
(`aivo-{dev,staging,prod}-*`). Turnstile keys are not referenced — add only if bot
protection is introduced (would be public site-key + secret-key per env).
