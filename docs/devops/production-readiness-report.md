# AIVO — Production-Readiness Report (Environment, Secrets & Infrastructure)

> **July-2026 update:** the environment/secrets architecture described here
> has been superseded in part: External Secrets Operator is now ENABLED in
> staging and production helm values, provisioning is automated by
> `infra/terraform` (+ `scripts/ops/vault-seed-paths.sh`), and secret-preflight
> performs blocking semantic + live-authentication checks over the full
> credential matrix (`scripts/ci/secret-preflight-live.mjs`) rather than
> presence/shape only. Vault paths follow the env-prefixed layout in
> `infra/vault/README.md` (e.g. `secret/aivo-prod/billing`), superseding
> older `secret/billing/*` references below. Current overall status:
> [production-readiness-report.md](../production-readiness/production-readiness-report.md).


> Final operator-facing report. Goal: an operator can provision and run AIVO across
> dev/staging/prod from these documents **without reading the source**. Companion
> docs: [credential matrix](./environment-credential-matrix.md) ·
> [server inventory](./server-inventory.md) ·
> [staging recommendation](./staging-infrastructure-recommendation.md) ·
> [GitHub](./github-secrets-provisioning.md) /
> [K8s](./kubernetes-secrets-provisioning.md) /
> [Cloudflare](./cloudflare-provisioning.md) provisioning ·
> [env-validation runbook](./env-validation-runbook.md).

## Executive summary

- **Platform:** 34 deployable components — 30 backend services (26 Node + 4 Python)
  via Helm, 3 web apps (web-learner, web-help-center, web-platform-admin) via
  kustomize, and 1 Expo mobile app. Role "apps" (parent/teacher/therapist/caregiver/
  learner) are **surfaces of `apps/web`**, and so are the district and school admin
  consoles (`/admin/district`, `/admin/school`). Only the DEDICATED
  `district.aivolearning.com` host has no standalone app behind it (tracked in
  `ci/components.json` hostRoutingGaps — the smoke gate asserts it is NOT live).
- **Infra:** 4 Hetzner servers on a vSwitch (VLAN 4000, `10.0.0.0/24`): **1 dedicated
  PostgreSQL host (10.0.0.1) + 3 k3s nodes** (1 single control-plane+app, 1 app, 1
  ML-pinned). Cloudflare-fronted with Access on the admin control plane. Vault + ESO
  for secrets; pgBackRest backups.
- **CI/CD:** mature build-once / promote-by-digest pipeline with staging
  certification, fail-closed deploy/migration gates, Trivy/CodeQL/gitleaks, SBOM +
  cosign keyless signing.
- **Staging decision:** **provision a 5th, dedicated staging server.** The 4 servers
  are all production; there is no control-plane/DB HA, and staging is currently an
  under-isolated in-cluster namespace. Full isolation (DB, Redis, NATS, storage,
  secrets, ingress, network) cannot be guaranteed today.
- **Top blockers:** a handful of `unsafe_default` secrets that can ship, two
  required-but-unprovisioned items (`EVIDENCE_S3_BUCKET`, `CF_ACCESS_AUD`), and
  staging isolation. None are architectural — all are provisioning/validation work.

## Readiness scorecard

| Area | State | Gap |
|---|---|---|
| CI/CD pipeline | ✅ strong | add secret-preflight gate; extend deploy markers to all deploys |
| Image supply chain | ✅ | digest-pinned, Trivy-blocked, SBOM+cosign |
| Secret backend (Vault+ESO) | ✅ design present | populate values; split staging path |
| Credential inventory | ✅ (this matrix) | reconcile token naming; remove ghosts |
| Per-service fail-fast | ⚠️ partial | only curriculum-svc; roll out schema to all |
| Unsafe defaults | ⚠️ | cookie/LTI/internal/transcript/MFA defaults |
| Staging isolation | ❌ | provision 5th server; separate backing services |
| DB / control-plane HA | ❌ | single DB, single control-plane |
| Object storage by env | ⚠️ | `EVIDENCE_S3_BUCKET` missing; bucket-per-env discipline |
| Observability | ✅ mostly | provision Sentry + out-of-band paging keys |
| Backups + restore-verify | ✅ | confirm bucket/KMS creds populated |

## P0 — Required before the platform can boot (any environment)

| Item | Where | Owner | Validate | Breaks if missing |
|---|---|---|---|---|
| `DATABASE_URL` (per env, separate DB) | K8s `aivo-common-env` (Vault); CI `*_DATABASE_URL` | DBA | `pnpm env:check:<env>`; migrate preflight | services don't start / no data |
| `AUTH_SECRET`, `COOKIE_SECRET`, JWT keypair | Vault `secret/identity/*` | Identity | service boot + login | all auth fails |
| `INTERNAL_SERVICE_TOKEN` (standardized) | `aivo-common-env` (Vault) | Identity | inter-service calls | mesh calls rejected |
| App/service URLs (in-cluster DNS) | ConfigMap | Platform | smoke health | wrong routing |
| `STAGING_/PRODUCTION_KUBE_CONFIG` | GitHub Env secrets | Platform | secret-preflight (base64) | cannot deploy |
| `ghcr-pull-secret` | each namespace | Platform | pods pull images | ImagePullBackOff |
| `cloudflare-origin-tls` + DNS + Full-strict TLS | K8s + Cloudflare | Platform | `smoke-host-routing` | TLS/ingress down |
| `CF_ACCESS_AUD` (platform-admin) | dashboard Access application AUD → Vault `aivo-prod/platform-admin` → K8s `web-platform-admin-secrets` | Platform | `/api/ready` 200 with `CF_ACCESS_ENFORCE=true` | production platform-admin pods never become Ready |
| Required provider keys for enabled features | Vault | feature owners | env:check | degraded/feature-off |

## P1 — Required before production launch

| Item | Where | Owner | Validate | Breaks if missing |
|---|---|---|---|---|
| Stripe **live** creds (prod) / **test** (staging) | Vault `secret/billing/*` | Billing | preflight prefix check | payments broken / wrong-mode charges |
| Email production creds + verified domain (SPF/DKIM/DMARC) | Vault `secret/comms/*` | Comms | send test to sink | no transactional email |
| `EVIDENCE_S3_BUCKET` (WORM) + keys | `admin-svc-secrets` | Security | admin-svc boots | SOC2 evidence fails closed |
| `AUDIT_LOG_SIGNING_KEY` | Vault | Security | audit chain verify | audit integrity unprovable |
| `MFA_ENCRYPTION_KEY` (make required) | Vault | Security | identity boot | TOTP secrets in plaintext |
| Backups: `BACKUP_BUCKET`+`AWS_*`+`KMS_KEY_ID` | `backup-dr-secrets` | DBA | restore-verify CronJob green | no DR |
| Sentry DSNs (per surface+env) | K8s / build | Platform | events arrive | no error tracking |
| Out-of-band paging (`PAGERDUTY_/OPSGENIE_*`) | `ops-alerts-direct-paging` | Platform | test page | blind when cluster paging down |
| Cloudflare Access (dashboard-managed application) + AOP | Cloudflare dashboard | Platform | private-window check; origin refuses non-CF | origin-bypass risk |
| Production smoke creds / host routing | CI | Platform | `smoke-all`,`smoke-host-routing` | undetected bad deploy |
| Support/sales email routing | ConfigMap + provider | Comms | inbound test | lost customer mail |
| **5th staging server provisioned & isolated** | Hetzner + k3s | Platform | `infra:staging-readiness` | no safe pre-prod gate |

## P2 — Required before full feature completion / enterprise

| Item | Where | Owner | Notes |
|---|---|---|---|
| SMS (Twilio live) | Vault `secret/comms/*` | Comms | staging stays `mock` |
| Push (APNs/FCM prod) | Vault `secret/comms/*` | Mobile/Comms | staging sandbox/test project |
| AI provider fallbacks (Azure/OpenAI), spend caps, `OPENAI_API_BASE_URL` allowlist | Vault/ConfigMap | AI Platform | cost + privacy separation |
| Object-storage lifecycle, data-export storage, DSAR export creds | Vault + buckets | Security/DBA | retention/compliance |
| Help Center search backend | service config | Frontend | DB-backed catalog |
| Mobile store credentials (Apple/Google Play) | EAS | Mobile | submission |
| BrowserStack / device cloud | CI secret | Mobile/QA | device testing |
| Enterprise SSO/SCIM/LTI + Clever/ClassLink | `integration-/tenant-svc-secrets` | Identity | per-district; sandbox for staging |
| Dedicated district host (`district.aivolearning.com`) | product decision: standalone app vs. redirect to `apps/web` `/admin/district` (which is built and live) | Frontend | host intentionally not live; smoke gate enforces |
| 2–3 node staging / managed staging DB (HA-mirroring) | infra | Platform | before load/failover testing |

## Deployment-integrity & hygiene findings

1. **Ghost routes:** the hetzner ingress advertises hosts with no backing app
   (marketing/teacher/parent/district/author/creator/docs). Keep DNS off those until
   the apps ship; the host-routing smoke gate already fails closed on them.
2. **Two service-naming worlds:** the legacy hetzner kustomization (auth-svc,
   session-svc, 50-service ML fleet) does not match the real `services/*` +
   `ci/components.json`. Treat `ci/components.json` as the source of truth; prune the
   aspirational overlay to avoid mis-sized capacity assumptions.
3. **Token-name inconsistency:** `INTERNAL_SERVICE_TOKEN` vs `_KEY` vs
   `AIVO_INTERNAL_SECRET`. Standardize.
4. **Unsafe defaults:** cookie/LTI/internal/transcript/MFA dev defaults — enforce
   fail-fast (env-validation runbook).

## Validation commands (existence/format only)

```bash
pnpm env:inventory
pnpm env:check:dev | env:check:staging | env:check:production
pnpm secrets:check:github     # CI-shape preflight
pnpm secrets:check:k8s        # secret keys present in namespace
pnpm infra:server-inventory
pnpm infra:staging-readiness
pnpm smoke:staging | smoke:production
# CI: Actions -> "Secret Preflight" -> staging, then production
```

## Definition of done — status

| Criterion | Status |
|---|---|
| Every env var discovered | ✅ matrix + JSON + `pnpm env:inventory` |
| Every credential has owner + provisioning location | ✅ matrix |
| Build-time vs runtime separated | ✅ §9 matrix |
| Secret vs non-secret separated | ✅ matrix |
| Dev/staging/prod requirements separated | ✅ `.env.*.example` + matrix |
| No prod boot with unsafe defaults | ⚙️ pattern shipped; **roll out per service** |
| CI/CD secret preflight | ✅ workflow + script added |
| `.env.example` complete & safe | ✅ root + per-app |
| GitHub/K8s/Cloudflare secrets mapped | ✅ provisioning + templates |
| Stripe test/live separated | ✅ rule + CI check; add boot assertion |
| Email test/prod separated | ✅ documented |
| AI keys mapped by service+env | ✅ matrix §6 |
| Object storage separated by env | ✅ §4 (`EVIDENCE_S3_BUCKET` to provision) |
| DB + migration creds separated | ✅ §2 |
| Observability mapped | ✅ §13 |
| Backup creds mapped | ✅ §13 |
| 4-server vSwitch inventoried | ✅ server-inventory |
| Staging isolation risk documented | ✅ staging recommendation |
| Clear yes/no on 5th server | ✅ **YES — provision it** |
| 5th-server sizing/role/placement/migration | ✅ staging recommendation |
| P0 items identified | ✅ above |
| Operator can provision without source | ✅ this doc set |
