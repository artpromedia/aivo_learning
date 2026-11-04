# infra/vault — policies & KV layout (authoritative)

The single source of truth for **where every AIVO runtime credential lives in
Vault**. Every ExternalSecret `remoteRef` in
`infra/helm/aivo-service/values-{staging,production}.yaml`, the per-service
`infra/helm/aivo-service/values-{staging,production}-<service>.yaml` files and
`infra/k8s/external-secrets/{staging,production}` resolves against this
layout; the seeding script `scripts/ops/vault-seed-paths.sh` scaffolds it; the
terraform roots in `infra/terraform` write the machine-generated documents.

**Scoping (SEC-2, red team 2026-11-04).** A Helm service reads only the fields
its code uses: the shared values file lists what every service reads
(`externalSecrets.sharedData`), each service's own values file lists the rest,
and `scripts/ci/check-secret-scoping.mjs` fails CI when a service would receive
a field it never references, when a referenced field is not delivered, when
`JWT_PRIVATE_KEY` reaches anything but identity-svc, or when a `remoteRef`
names a field this table does not document. Helm pods no longer mount the
whole-document `aivo-common-env` Secret.

## Mounts

| Mount | Type | Purpose | Created by |
|---|---|---|---|
| `secret/` | kv-v2 | all runtime credentials | terraform `modules/vault-core` |
| `kes/` | kv-v2 | MinIO KES SSE-KMS data keys (KES AppRole only) | terraform `modules/vault-core` |
| `transit/` | transit | `aivo-<env>-envelope` platform envelope keys | terraform `modules/vault-core` |

## KV v2 layout

Path scheme: `secret/<env-prefix>/<area>` with `<env-prefix>` ∈
{`aivo-staging`, `aivo-prod`} and **fields named exactly like the env vars
they feed** (ESO extracts by property). ExternalSecret `remoteRef.key` values
are relative to the mount, e.g. `aivo-prod/billing`.

| Document (`secret/<env>/…`) | Fields | Matrix rows | Written by |
|---|---|---|---|
| `platform` | `DATABASE_URL`, `REDIS_URL`, `NATS_URL` | DB-001, CACHE-001, CACHE-002 | **terraform** (envs/&lt;env&gt;) — seeding script skips it |
| `internal-auth` | `INTERNAL_SERVICE_TOKEN`, `INTERNAL_SERVICE_KEY`, `INTERNAL_AI_TOKEN`, `AIVO_INTERNAL_SECRET` | ID-004..007 | vault-seed-paths.sh (generated: `openssl rand -hex 32`; KEY==TOKEN, see ID-005) |
| `identity` | `AUTH_SECRET`, `COOKIE_SECRET`, `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `MFA_ENCRYPTION_KEY`, `SCIM_TOKEN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GEOCODIO_API_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_KEY`, `CLERK_WEBHOOK_SIGNING_SECRET` | ID-001..003, ID-009, ID-012, ID-016, ID-013, ID-018, ID-019, ID-022 | vault-seed-paths.sh (AUTH/COOKIE/MFA generated; JWT pair generated both-or-neither; Google/SCIM/Geocodio operator-supplied; Clerk trio operator-supplied per environment — optional while AUTH_PROVIDER=legacy, load-bearing in Clerk mode) |
| `ai` | `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `AZURE_SPEECH_KEY`, `AZURE_OPENAI_API_KEY`, `SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY`, `SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID` | AI-001, AI-002, AI-004, AISEC-001, STORE-010 | vault-seed-paths.sh (MASTER_KEY generated `openssl rand -base64 32`; KMS key id = terraform output `kms_key_names.speech-transcript`; provider keys operator-supplied) |
| `billing` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PUBLISHABLE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_WEBHOOK_SECRET` | BILL-001/002/003/006 | vault-seed-paths.sh (operator-supplied; staging MUST be `sk_test_`, prod `sk_live_` — enforced) |
| `comms` | `POSTMARK_API_TOKEN`, `POSTMARK_WEBHOOK_SECRET`, `MAILGUN_WEBHOOK_SIGNING_KEY`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `APNS_PRIVATE_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID`, `FCM_SERVICE_ACCOUNT_JSON`, `AIVO_SNS_WEBHOOK_SECRET` | COMM-001..006, COMM-008 | vault-seed-paths.sh (webhook secrets generated; provider creds operator-supplied) |
| `integration` | `LTI_SESSION_SECRET`, `CLEVER_CLIENT_ID`, `CLEVER_CLIENT_SECRET`, `CLASSLINK_CLIENT_ID`, `CLASSLINK_CLIENT_SECRET` | ID-014/015, INT-021 | vault-seed-paths.sh (LTI generated; provider OAuth operator-supplied) |
| `security` | `AUDIT_LOG_SIGNING_KEY` | SEC-001 | vault-seed-paths.sh (generated: `openssl rand -hex 32`, HMAC-SHA256 signing) |
| `observability` | `SENTRY_DSN`, `PAGERDUTY_DIRECT_ROUTING_KEY`, `OPSGENIE_DIRECT_API_KEY` | OBS-001/002/003 | vault-seed-paths.sh (operator-supplied) |
| `platform-admin` | `CF_ACCESS_AUD`, `PLATFORM_SESSION_KEY` | CF-004 | vault-seed-paths.sh (AUD from `terraform -chdir=infra/cloudflare output platform_admin_access_aud`; session key generated) |
| `storage/avatar` | `AVATAR_S3_ACCESS_KEY_ID`, `AVATAR_S3_SECRET_ACCESS_KEY` | STORE-002/003 | **terraform** (modules/object-storage) |
| `storage/dgov` | `DGOV_EXPORT_S3_ACCESS_KEY_ID`, `DGOV_EXPORT_S3_SECRET_ACCESS_KEY` | DGOV-002 | **terraform** |
| `storage/app-shared` | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | STORE-009/005 (creds), AI-020 evidence upload | **terraform** |
| `storage/backup` | `ACCESS_KEY_ID`, `ACCESS_SECRET_KEY` | STORE-006/007 | **terraform** |
| `service-keys/<service>` | `SERVICE_SIGNING_KEY`, `SERVICE_SIGNING_KEY_PENDING`, `SERVICE_PUBLIC_KEY` | SEC-2 | vault-seed-paths.sh (one Ed25519 pair per service in `SERVICE_KEY_SERVICES`, never regenerated while present). Two phases: seeding writes the public half, the private half as `SERVICE_SIGNING_KEY_PENDING` and an EMPTY `SERVICE_SIGNING_KEY` (the service's ExternalSecret resolves, the service does not sign yet); `--activate-service-keys` moves the pending key into `SERVICE_SIGNING_KEY` only after every receiver runs with `SERVICE_PUBLIC_KEYS_JSON` (a receiver refuses a signed token it cannot verify). `SERVICE_SIGNING_KEY` reaches only that service; `SERVICE_PUBLIC_KEY` is public — docs/security/secret-rotation-2026-11.md §4 |

Fields a service's own ExternalSecret names but the operator may not have
supplied are seeded as EMPTY strings (`operator-or-empty`) so the sync never
stalls: `SENDGRID_API_KEY`, `SENDGRID_WEBHOOK_PUBLIC_KEY`, `SCHOOLOGY_*`, and
(SEC-2) `GEOCODIO_API_KEY` (identity-svc) and `GEMINI_API_KEY` (ai-svc). The
identity document also carries fields seeded outside the table above:
`SURFACE_COOKIE_SECRET`, `CLERK_ISSUER`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`,
`CLERK_METHOD_CAPABILITIES` (vault-seed-paths.sh and
`.github/workflows/seed-clerk-vault.yml`); internal-auth carries the
staging-only `FIXTURE_AUTH_TOKEN`; integration carries `LTI_PRIVATE_KEY`,
`LTI_TARGET_ORIGIN_ALLOWLIST` and `SCHOOLOGY_CLIENT_ID/SECRET`; comms carries
`SENDGRID_API_KEY` and `SENDGRID_WEBHOOK_PUBLIC_KEY`.

Non-secret configuration (CORS_ORIGINS, WEBAUTHN_*, FROM_EMAIL routing,
Stripe price IDs, Apple StoreKit identifiers, bucket names/endpoints/regions,
OAuth callback URLs) intentionally does **not** live in Vault — it is plain
`env:` values in `infra/helm/aivo-service/values-{staging,production}.yaml`.

## Policies in this directory

One `.hcl` per consumer, applied by terraform (`modules/vault-core`
`vault_policy.service`, `for_each fileset(infra/vault, "*.hcl")`) or manually
via `scripts/deploy/vault-bootstrap.sh`. All are read-only over the consumer's
areas across both env prefixes; ESO's own `aivo-eso-read` policy and the
`aivo-kes` AppRole policy are defined in terraform, not here.

| Policy file | Areas readable |
|---|---|
| identity-svc.hcl | identity, internal-auth, storage/avatar |
| billing-svc.hcl | billing, internal-auth |
| comms-svc.hcl | comms, internal-auth |
| ai-svc.hcl | ai, internal-auth, storage/app-shared |
| integration-svc.hcl | integration, identity, internal-auth |
| tenant-svc.hcl | identity (SCIM_TOKEN), internal-auth |
| admin-svc.hcl | security, identity (MFA key), internal-auth, storage/app-shared |
| audit-svc.hcl | security, internal-auth |
| data-governance-svc.hcl | storage/dgov, internal-auth |
| reports-svc.hcl | platform, internal-auth, storage/app-shared |
| platform-admin.hcl | platform-admin |
| ops-alerts.hcl | observability |
| backup.hcl | storage/backup |

## Seeding & rotation

* Scaffold + seed: `bash scripts/ops/vault-seed-paths.sh <staging|production>`
  — creates every operator-owned document above, generating what is safely
  generatable and reading the rest from `AIVO_SECRET_<FIELD>` environment
  variables or a silent prompt. It never echoes a value and refuses
  placeholders (`changeme`, `dev-…`, `REPLACE_ME`, …).
* Rotate a field: `vault kv patch secret/aivo-prod/<area> <FIELD>=<new>` —
  ESO refreshes the materialized Secret within its `refreshInterval` and the
  Stakater reloader restarts consumers.
* Terraform-owned documents rotate by tainting the corresponding
  `random_password` and re-applying (see infra/terraform/README.md).
