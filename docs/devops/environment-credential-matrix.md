# AIVO — Environment & Credential Matrix

> Provisioning-ready inventory of every secret and configuration variable the AIVO
> platform consumes across **development / staging / production**. No real secret
> values appear here — only names, types, owners, and where to provision each.
>
> - Machine-readable: [`environment-credential-matrix.json`](./environment-credential-matrix.json)
> - Validate an env: `pnpm env:check:dev|staging|production`
> - Provisioning checklists: [GitHub](./github-secrets-provisioning.md) ·
>   [Kubernetes](./kubernetes-secrets-provisioning.md) · [Cloudflare](./cloudflare-provisioning.md)
> - Runtime fail-fast: [`env-validation-runbook.md`](./env-validation-runbook.md)
> - This file complements the existing CI-only
>   [`environment-secret-matrix.md`](./environment-secret-matrix.md); it widens the
>   scope to every service, app, datastore, and provider.

## How to read this

- **Secret vs config** — secrets are protected (Vault → ESO → K8s Secret, or GitHub
  secret). Config is non-sensitive (ConfigMap or GitHub Variable). Public
  `NEXT_PUBLIC_*`/`EXPO_PUBLIC_*` are **non-secret, build-time** values.
- **Build-time vs runtime** — build-time values are **baked into the image/bundle**
  (web/mobile public URLs); they must be set on the build that produces the per-env
  artifact. Runtime values are read at boot from Secrets/ConfigMaps.
- **Provisioning location** — one of: GitHub repo secret, GitHub Environment secret
  (staging/production), GitHub Variable, K8s Secret (Vault path), ConfigMap,
  Cloudflare/Terraform, provider dashboard, or local-only dev file.
- **Status** — `present` · `missing` · `unsafe_default` · `requires_decision` ·
  `optional` · `shared_with_production` · `documented_only` · `used_but_undocumented`.

## Platform shape (so the matrix is grounded)

- **34 deployable components** (`ci/components.json`): **30 backend services**
  (26 Node + 4 Python) via Helm, **3 web apps** (web-learner=`apps/web`,
  web-help-center=`apps/help-center`, web-platform-admin=`apps/platform-admin`) via
  kustomize, **1 mobile** (Expo/EAS).
- The role "apps" (parent/teacher/therapist/caregiver/learner) are **surfaces of
  `apps/web`** at `app.aivolearning.com`. The district/school-admin app
  (`district.aivolearning.com`) is **not yet built** (ghost route).
- **Backing services:** PostgreSQL 16 (dedicated host `10.0.0.1`), Redis 7, NATS,
  ClamAV, **Vault** (HA, secret backend) + **External Secrets Operator**, pgBackRest
  backups → object storage.
- **Secret flow (deployed):** `Vault (KV v2)` → `External Secrets Operator` →
  `K8s Secret` → pod `envFrom`/`secretKeyRef`. **CI:** GitHub repo/Environment
  secrets. Confirmed Vault paths today: `secret/identity/*`, `secret/billing/*`,
  `secret/comms/*`.

---

## 1. Summary by category

| Category | What it covers | Primary provisioning home | Highest-risk items |
|---|---|---|---|
| **Core** | NODE_ENV, URLs, CORS, log level, public frontend URLs | ConfigMap / GitHub Variable | `CORS_ORIGINS` (fail-closed), build-time `NEXT_PUBLIC_*` |
| **Database** | Postgres DSNs, migration/test DBs, curriculum DB | K8s `aivo-common-env` (Vault); CI `*_DATABASE_URL` | Staging must not share prod DB |
| **Cache/Queues** | Redis, NATS | K8s `aivo-redis` / `aivo-nats` (Vault) | Staging sharing prod Redis/NATS |
| **Object storage** | Avatar S3/R2, SOC2 evidence (WORM), backups | K8s Secrets (Vault); buckets per env | `EVIDENCE_S3_BUCKET` (missing), staging→prod bucket |
| **Identity/auth** | AUTH/COOKIE secrets, JWT keys, OIDC/OAuth, SSO/SCIM/LTI, WebAuthn/MFA | Vault `secret/identity/*`; `identity-svc-secrets` | dev-default cookie/LTI secrets, `MFA_ENCRYPTION_KEY` |
| **AI providers** | Anthropic, OpenAI, Azure speech, LoRA | Vault `ai-common-secrets` | `OPENAI_API_BASE_URL` injection, transcript master key |
| **Billing** | Stripe (test/live), prices, alt providers | Vault `secret/billing/*` | test/live key vs env mismatch |
| **Comms** | Postmark/Mailgun email, Twilio SMS, APNs/FCM push | Vault `secret/comms/*` | live delivery from staging |
| **Cloudflare** | API token, account/zone, Access AUD, origin TLS, deploy-smoke service token | GitHub secret/var + Terraform (cache ruleset only) + Vault/K8s | `CF_ACCESS_AUD` (missing) |
| **Kubernetes** | kubeconfigs, GHCR pull secret | GitHub Environment secrets; K8s Secret | prod kubeconfig isolation |
| **Observability** | Sentry, PagerDuty/Opsgenie, Slack | K8s Secrets + GitHub secrets | out-of-band paging keys |
| **Security/compliance** | audit signing, backup/KMS, transcript & MFA encryption | Vault | audit log integrity, backup encryption |
| **Mobile** | EXPO_TOKEN, EAS project, APNs/FCM, store creds | GitHub Environment secrets; EAS | store submission creds |
| **CI/CD** | GITHUB_TOKEN, gitleaks, Crowdin, TF token | GitHub repo/Environment secrets | apply tokens gated to prod env |

The full per-variable table (with file paths, formats, owners, rotation, K8s/Vault
names, status, provisioning action, and risk-if-missing) is in
[`environment-credential-matrix.json`](./environment-credential-matrix.json). Run
`pnpm env:inventory` to print it grouped.

---

## 2. Database & migrations

| Variable | Env | Secret | Provision | Notes |
|---|---|---|---|---|
| `DATABASE_URL` | dev/staging/prod | ✔ | K8s `aivo-common-env` (Vault); CI `STAGING_/PRODUCTION_DATABASE_URL` (Environment secret) | **Separate database per env.** Prod on `10.0.0.1`. Dev falls back to PGlite. |
| `CURRICULUM_DATABASE_URL` | staging/prod | ✔ | `curriculum-svc-secrets` | Optional; file-backed fallback. |
| `OPS_ALERTS_OUTBOX_PG_TABLE` | prod | ✖ | ConfigMap | Alert outbox table name. |

- **Migration creds:** `migrations.yml` uses the env-scoped `*_DATABASE_URL`,
  takes a Postgres advisory lock (`4242042042`), enforces forward-only in prod, and
  requires a recent backup marker. Provide a **migration-capable role** (DDL) and a
  separate **`app_runtime` RLS role** (no `BYPASSRLS`) for services.
- **Test DB:** E2E uses an in-process PGlite / `aivo_e2e` Postgres (docker-compose.e2e).
- **Staging needs its own database** — see staging recommendation. Do **not** point
  staging at the prod DB or at the restore-verify "staging DB" that holds prod data.

## 3. Cache, queues & realtime

| Variable | Used by | Provision | Notes |
|---|---|---|---|
| `REDIS_URL` | integration-svc (SIS), reports-svc (jobs), worker | K8s `aivo-redis` (Vault) | In-memory fallback if unset (loses durability). |
| `NATS_URL` | comms, tutor, family, learning, recommendation, engagement, ai (speech-buddy) | K8s `aivo-nats` (Vault) | Events silently disabled if unset. |
| WebSocket/realtime | `ws.aivolearning.com` ingress → messaging/notify | ingress | Sticky upstream, 3600s timeouts. |

> **Risk:** there is no evidence staging has its own Redis/NATS. Co-located staging
> on prod queues would cross-deliver events/jobs — isolate before any staging use.

## 4. Object storage (separate by environment)

Use distinct buckets/prefixes — `aivo-dev-*`, `aivo-staging-*`, `aivo-prod-*`:

| Variable | Purpose | Bucket (prod) | Provision |
|---|---|---|---|
| `AVATAR_S3_BUCKET` + keys/endpoint/region | identity-svc avatar uploads | `aivo-prod-avatars` | `identity-svc-secrets` (Vault) |
| `EVIDENCE_S3_BUCKET` | admin-svc SOC2 evidence (WORM/Object-Lock) | `aivo-prod-compliance-evidence` | `admin-svc-secrets` — **MISSING, P1** |
| `BACKUP_BUCKET` + `AWS_*` + `KMS_KEY_ID` | pgBackRest backups (encrypted) | `aivo-prod-pg-backups` | `backup-dr-secrets` (ns `aivo-system`) |

> **Never** allow staging uploads into `aivo-prod-*`. Scope each access key to its
> own bucket. admin-svc **fails closed** in prod without `EVIDENCE_S3_BUCKET`.

## 5. Identity & authentication

| Variable(s) | Purpose | Provision | Status |
|---|---|---|---|
| `AUTH_SECRET`, `COOKIE_SECRET` | session/cookie signing | Vault `secret/identity/auth-secret`,`cookie-secret` | `AUTH_SECRET` fail-closed; **`COOKIE_SECRET` has a known dev default — override everywhere** |
| `JWT_PRIVATE_KEY`/`JWT_PUBLIC_KEY` (`JWT_KEY_DIR`) | RS256 issue/verify | Vault `secret/identity/jwt-*` | Distinct keypair per env; public key shared to verifiers |
| `INTERNAL_SERVICE_TOKEN` / `INTERNAL_SERVICE_KEY` / `INTERNAL_AI_TOKEN` / `AIVO_INTERNAL_SECRET` | service-to-service auth | `aivo-common-env` (Vault) | **Naming inconsistent across services — standardize; dev defaults exist** |
| `OIDC_ISSUER`, `GOOGLE_CLIENT_ID`(+secret) | OIDC / Google sign-in | `identity-svc-secrets/config` | Per-env callback URLs |
| `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGINS`, `WEBAUTHN_RP_NAME`, `TOTP_ISSUER` | passkeys + MFA labels | ConfigMap | **Per-env RP ID/origins** (phishing-resistant) |
| `MFA_ENCRYPTION_KEY` | encrypt TOTP secrets | Vault | **Warns if missing — make required in prod** |
| `LTI_SESSION_SECRET` + LTI RS256 key | LTI 1.3 launches | `integration-svc-secrets` | **Known dev default — override** |
| `LTI_PRIVATE_KEY` (RS256 PKCS8 PEM), `LTI_TARGET_ORIGIN_ALLOWLIST` (origin list) | IX04: deep-link response JWTs + AGS client assertions; launch target allowlist | Vault `aivo-<env>/integration` (key generated by `vault-seed-paths.sh`; allowlist operator-supplied) → `integration-svc-secrets` / `aivo-common-env` extract — **not** the chart's fleet-wide remoteRef list | Required in production (boot-env.ts fails closed) |
| `SCHOOLOGY_CLIENT_ID` / `SCHOOLOGY_CLIENT_SECRET` (INT-022) | IX04: Schoology OAuth app (assignment creation + grade passback) | Vault `aivo-<env>/integration` (seeded empty until supplied) → same extract path | Optional; empty = Schoology not configured |
| Clever / ClassLink OAuth, `SCIM_TOKEN` | district SSO/rostering/provisioning | `integration-svc/tenant-svc-secrets` | Enterprise (P2); sandbox for staging |

> Different environments must have **different callback URLs, cookie audiences,
> WebAuthn RP IDs, and secrets**. The platform-admin control plane
> (`admin.aivolearning.com`) is deliberately isolated (distinct session audience
> `aivo:platform-admin`, host allowlist, Cloudflare Access) — keep it that way.

## 6. AI & model providers

| Variable | Services | Provision | Notes |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | ai, brain, tutor, i18n; CI i18n-mt | Vault `ai-common-secrets`; CI repo secret | brain degrades deterministically if absent; **low-quota staging key** |
| `OPENAI_API_KEY` | ai (DALL·E), speech-eval (Whisper) | Vault | Spend-capped; separate per env |
| `OPENAI_API_BASE_URL` | ai, speech-eval | ConfigMap | **Allowlist/pin — configurable endpoint is a proxy-injection risk** |
| `AZURE_SPEECH_KEY`/Azure OpenAI | speech-eval, ai routing | Vault | Per `ASR_PROVIDER` |
| `SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY` | ai-svc | Vault | **REQUIRE in prod — weak fallback cipher otherwise (learner PII)** |
| `LORA_TRAINER_KEY`/`LORA_SERVING_KEY`(+URLs), `HF_TOKEN` | apps/web ↔ external GPU host | Vault | Optional; GPU host is **outside** the 4 servers |

Separate staging vs prod usage for **cost, data, and privacy** — staging uses
low-quota keys and must not send learner data to production model accounts.

## 7. Billing & payments

| Variable | Env rule | Provision |
|---|---|---|
| `STRIPE_SECRET_KEY` | **staging = `sk_test_…`, prod = `sk_live_…`** | Vault `secret/billing/stripe-secret-key` |
| `STRIPE_WEBHOOK_SECRET` | per-env endpoint | Vault `secret/billing/stripe-webhook-secret` |
| `STRIPE_PUBLISHABLE_KEY` | test/live per env | Vault `secret/billing/stripe-publishable-key` |
| `STRIPE_PRICE_FAMILY` (+ other price/product IDs) | must exist in matching Stripe mode | ConfigMap/Secret |
| `BILLING_TEST_MODE` | `true` in staging, `false` in prod | ConfigMap |
| `RAZORPAY_*` / `MPESA_*` | regional, if enabled | Vault — **confirm owning service** |

> The service infers test/live from the key prefix; a live key in staging would
> charge real customers. **Add a boot assertion** that the prefix matches `NODE_ENV`
> (reference in `docs/devops/examples/env.node.ts`). `secret-preflight.sh` also
> checks the prefix in CI. **Staging must use Stripe test mode; production live.**

## 8. Email, SMS, push & communications

| Variable(s) | Channel | Provision | Staging rule |
|---|---|---|---|
| `POSTMARK_API_TOKEN`, `POSTMARK_WEBHOOK_SECRET` | transactional email | Vault `secret/comms/*` | **Sandbox server / sink** — no real delivery |
| `SENDGRID_API_KEY` (COMM-009) | second email sender — failover partner to Postmark, or primary via `EMAIL_PROVIDER_PRIMARY` | Vault `secret/comms/*` (field pre-seeded empty so the ESO remoteRef resolves) | key with `mail.send` scope; domain must be authenticated in SendGrid |
| `MAILGUN_WEBHOOK_SIGNING_KEY` | alt email | Vault | Optional |
| `FROM_EMAIL`/`FROM_NAME`/`SALES_EMAIL`/support routing | sender identity | ConfigMap | Verify SPF/DKIM/DMARC; staging sink address |
| `TWILIO_ACCOUNT_SID`/`AUTH_TOKEN`/`FROM_NUMBER`, `SMS_PROVIDER` | SMS | Vault | `mock` in staging; no real SMS |
| `APNS_PRIVATE_KEY`/`KEY_ID`/`TEAM_ID`/`BUNDLE_ID`/`HOST` | iOS push | Vault | **sandbox host** in staging |
| `FCM_SERVICE_ACCOUNT_JSON` | Android push | Vault | Separate Firebase project/test channel |
| `AIVO_SNS_WEBHOOK_SECRET` | SNS inbound | Vault | Optional |

> Staging should use an **email sink / restricted recipients** and **never** real
> push channels or live billing emails.

## 9. Frontend (build-time vs runtime)

**Build-time, public, baked into the bundle → GitHub Environment _Variables_ (not
secrets), set on the per-env build:**

`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_MAIN_SITE_URL`,
`NEXT_PUBLIC_APP_SIGNIN_URL`, `NEXT_PUBLIC_STATUS_URL`, `NEXT_PUBLIC_ANALYTICS_ID`,
`NEXT_PUBLIC_MOCK_SCENARIO`, `NEXT_PUBLIC_PLATFORM_FIXTURES`, `EXPO_PUBLIC_API_URL`,
`EXPO_PUBLIC_ALLOW_FIXTURE_FALLBACK`.

**Runtime (server-side) for web / platform-admin / help-center:** `DATABASE_URL`,
`SUPPORT_SVC_URL`/`COMMS_SVC_URL`/`AUDIT_SVC_URL` (help-center), and the
platform-admin isolation set: `CF_ACCESS_AUD`, `CF_ACCESS_TEAM_DOMAIN`
(`aivolearning.cloudflareaccess.com`), `CF_ACCESS_ENFORCE` (`"true"` in the
production overlay only; staging has no Access application),
`PLATFORM_STAFF_SSO_REQUIRED` (`"false"`: staff sign in with email + password +
MFA; only `"true"` turns Okta workforce SSO on and then needs `PLATFORM_SSO_*`),
`PLATFORM_SESSION_KEY`, `PLATFORM_ADMIN_ALLOWED_HOSTS`,
`PLATFORM_SESSION_AUDIENCE`/`ISSUER`, `SENTRY_DSN`/`SENTRY_ENVIRONMENT`.

**Runtime, public, server-read (NOT baked, NOT secret) — ConfigMap
`aivo-app-links-env`, materialized by `reusable-deploy.yml` from GitHub
Variables:** `NEXT_PUBLIC_APPLE_TEAM_ID`, `ANDROID_SIGNING_FINGERPRINTS`
(app-links routes) and `AIVO_APP_STORE_URL` / `AIVO_PLAY_STORE_URL` (row
CORE-007 — the App Store / Google Play actions on the homepage, marketing
footer, mobile nav and auth pages). The web image is built once with no
per-environment `NEXT_PUBLIC_*` build args, so values that differ per
environment must travel this runtime path. Unset store URLs render nothing
(fail closed); `scripts/smoke/smoke-store-listings.sh` probes configured ones.

> Because public values are baked at build, **env-specific public config differs per
> image** — set it in the build that produces the per-env artifact (or read at
> runtime where possible). See `apps/*/.env.example` for the canonical per-app lists.

## 10. Mobile (Expo/EAS)

| Item | Value / Provision |
|---|---|
| `EXPO_TOKEN` | GitHub Environment secret (`mobile-internal` / `mobile-production`) |
| `EAS_PROJECT_ID` | `fb7fb48b-4d54-42f5-af77-eeaff23cb2e1`, owner `aivo-ai-learning-tech-inc` (in `app.json`; canonical: `packages/mobile-store-contract`) |
| Bundle / package | iOS `com.aivolearning.aivo` · Android `com.aivo.mobile` (Apple-side config — StoreKit `APPLE_BUNDLE_ID`, APNs `APNS_BUNDLE_ID` — must use the iOS id) |
| `EXPO_PUBLIC_API_URL` | GitHub Variable per profile (preview→staging, production→prod) |
| Profiles / channels | `development`, `preview`(staging/QA), `production` (separate OTA channels) |
| Push | APNs (sandbox vs prod host) + FCM (separate projects) via comms-svc |
| Store creds | Apple/Google Play submission creds — **P2**, EAS-managed |
| Sentry | mobile `SENTRY_DSN` (separate project) |

## 11. Cloudflare & networking

| Variable | Where | Notes |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | GitHub repo secret (plan) + production Environment secret (apply) | Zone scope (cache ruleset); Access scope only to destroy stale Access resources a plan shows in state |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub Variable | same across envs |
| `cloudflare_zone_id` | Terraform var | existing zone — never recreate |
| `CF_ACCESS_AUD` | Vault `aivo-prod/platform-admin` → ESO → K8s `web-platform-admin-secrets`; production GitHub Environment secret (secret preflight) | AUD tag of the dashboard-managed Access application (Zero Trust team `aivolearning`); write Vault before the ExternalSecret that lists it is applied. **MISSING, P0/P1** |
| `PLATFORM_GATE_CF_ACCESS_CLIENT_ID` / `PLATFORM_GATE_CF_ACCESS_CLIENT_SECRET` | production GitHub Environment secrets | Cloudflare Access service token for the deploy-time platform login gate; must be included in a Service Auth policy on the admin application (`infra/cloudflare/README.md`). Missing values fail the production deploy's `platform-login-gate` job by name |
| `cloudflare-origin-tls` (cert+key) | K8s Secret per ns | enable Authenticated Origin Pulls |

Required hosts and their routing are in
[`cloudflare-provisioning.md`](./cloudflare-provisioning.md) and
[`server-inventory.md`](./server-inventory.md) §4. Confirmed split:
`admin.aivolearning.com → web-platform-admin` (Access-gated; the Access application is managed in the Cloudflare dashboard, not Terraform) vs
`district.aivolearning.com → district/school-admin app` (**not yet built**).

## 12. Kubernetes & deployment

| Secret | Namespace | Provision |
|---|---|---|
| `STAGING_KUBE_CONFIG` / `PRODUCTION_KUBE_CONFIG` | n/a (cluster creds) | GitHub Environment secrets (prod = reviewer-gated) |
| `ghcr-pull-secret` | aivo-staging / aivo-prod | imagePullSecret (GHCR read) |
| `aivo-common-env` | aivo-staging / aivo-prod | DATABASE_URL, INTERNAL_SERVICE_TOKEN, ASSESSMENT_SVC_URL (Vault→ESO) |
| `aivo-enterprise-flags` (ConfigMap) | aivo-prod | feature flags |
| `aivo-web-flags` (ConfigMap) | aivo-staging / aivo-prod | web-pod flags incl. `MARKETING_FLAGS` (declared per environment in `infra/k8s/web` overlays; validated by apps/web `marketing-flags-deploy.test.ts`) |
| Per-service `*-secrets` | per ns | identity/billing/comms/etc. (Vault→ESO) |

Namespaces: **`aivo-staging`** and **`aivo-prod`** (+ `vault`, `external-secrets`,
`ingress-nginx`, `aivo-system` backups, `platform-ops` out-of-band monitor). See
[`kubernetes-secrets-provisioning.md`](./kubernetes-secrets-provisioning.md).

## 13. Observability, backup & security

| Variable | Purpose | Provision |
|---|---|---|
| `SENTRY_DSN`/`SENTRY_ENVIRONMENT` | error tracking (per surface+env) | K8s Secret / build |
| `PAGERDUTY_DIRECT_ROUTING_KEY`, `OPSGENIE_DIRECT_API_KEY` | **out-of-band paging** (ns platform-ops) | `ops-alerts-direct-paging` |
| `SLACK_WEBHOOK_URL` | deploy/security notifications | GitHub secret (optional) |
| `BACKUP_BUCKET`+`AWS_*`+`KMS_KEY_ID` | pgBackRest encrypted backups | `backup-dr-secrets` |
| `AUDIT_LOG_SIGNING_KEY` | tamper-evident audit chain | Vault (P1) |
| Prometheus/Grafana/SLO alerts | in-cluster; ServiceMonitor 30s | infra/prometheus, infra/grafana |

Every environment should emit a deployment marker with **Git SHA, image digest,
environment, workflow run, timestamp** (the pipeline already records GitHub
deployment markers; extend to all deploys — see production-readiness report).

---

## 14. Cross-cutting findings (act on these)

1. **`unsafe_default` secrets that can ship:** `COOKIE_SECRET`
   (`aivo-dev-cookie-secret-change-me`), `INTERNAL_SERVICE_TOKEN/KEY/AI_TOKEN`
   (`aivo-internal-dev-*`), `LTI_SESSION_SECRET` (`lti-launch-dev-secret`),
   `SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY` (dev master key + weak fallback cipher),
   `MFA_ENCRYPTION_KEY` (only warns). → Make required + fail-fast in deployed envs
   (`env-validation-runbook.md`).
2. **Inconsistent service-token naming** (`*_TOKEN` vs `*_KEY` vs
   `AIVO_INTERNAL_SECRET`). → Standardize on `INTERNAL_SERVICE_TOKEN`.
3. **No fail-fast in 3 of 4 Python services** (only curriculum-svc validates at
   boot). → Adopt `docs/devops/examples/settings.py`.
4. **Stripe test/live not asserted against env.** → Add prefix assertion (done in CI
   preflight; add at service boot too).
5. **`EVIDENCE_S3_BUCKET` and `CF_ACCESS_AUD` are required-but-unprovisioned.** → P0/P1.
6. **Staging isolation:** no evidence of separate staging DB/Redis/NATS/buckets; CI
   may share infra. → See staging recommendation (provision the 5th server).
