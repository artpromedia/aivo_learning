# infra/vault — policies & KV layout (authoritative)

The single source of truth for **where every AIVO runtime credential lives in
Vault**. Every ExternalSecret `remoteRef` in
`infra/helm/aivo-service/values-{staging,production}.yaml` and
`infra/k8s/external-secrets/overlays/*` resolves against this layout; the
seeding script `scripts/ops/vault-seed-paths.sh` scaffolds it; the terraform
roots in `infra/terraform` write the machine-generated documents.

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
| `ai` | `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `AZURE_SPEECH_KEY`, `AZURE_OPENAI_API_KEY`, `SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY`, `SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID`, plus `AIVO_TEST_BRIDGE_TENANTS` and optional `AIVO_TEST_BRIDGE_CUTOVER_TENANTS` for staging | AI-001, AI-002, AI-004, AISEC-001, STORE-010 | vault-seed-paths.sh (MASTER_KEY generated `openssl rand -base64 32`; KMS key id = terraform output `kms_key_names.speech-transcript`; provider keys and tenant lists operator-supplied) |
| `test-bridge` (staging only) | `AIVO_TEST_BRIDGE_TENANTS`, optional `AIVO_TEST_BRIDGE_CUTOVER_TENANTS`, `AIVO_REDTEAM_VERDICT_SECRET` | — | vault-seed-paths.sh (tenant lists copied from staging `ai`; verdict key generated from 32 random bytes) |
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

### Staging test-bridge document

`secret/aivo-staging/test-bridge` is required for the staging ExternalSecret
`aivo-test-bridge-secrets` to report `Ready`. With an authorized staging Vault
session and `vault`, `openssl`, and `jq` installed, run the scoped seed from
the repository root.

```bash
bash scripts/ops/vault-seed-paths.sh staging --test-bridge-only
```

The command creates the document only when it is missing. It copies the
configured allowlist and optional cutover list from `secret/aivo-staging/ai`.
At least one allowed tenant must remain active after cutovers. The command
generates the verdict signing key from 32 random bytes. An existing document is
validated with its current tenant lists and signing key preserved. Add `--check`
to validate the existing document without writing to Vault. The command reports
missing paths or invalid fields by name without displaying secret values.

For a fresh staging `ai` document, the full seeder accepts
`AIVO_SECRET_AIVO_TEST_BRIDGE_TENANTS` and optionally
`AIVO_SECRET_AIVO_TEST_BRIDGE_CUTOVER_TENANTS` from the operator's environment.
See the [staging runbook](../../docs/runbooks/staging-platform-works.md#vault-test-bridge-sync) for ExternalSecret verification and deploy retry.
