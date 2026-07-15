# Kubernetes Secrets — Provisioning Checklist

> How runtime secrets reach pods. **Flow:** `Vault (KV v2)` → `External Secrets
> Operator (ESO)` → `K8s Secret` → pod `envFrom`/`secretKeyRef`. Provision the value
> **once in Vault**; ESO syncs it into the namespace. Do **not** `kubectl create
> secret` by hand in production except for bootstrap (Vault unseal, GHCR pull).
> Template: [`kubernetes-secrets-template.yaml`](./kubernetes-secrets-template.yaml).

## Namespaces

| Namespace | Contents |
|---|---|
| `aivo-prod` | production services, web apps, ingress secrets |
| `aivo-staging` | staging services (move to the dedicated 5th-server cluster — see staging recommendation) |
| `vault` | HashiCorp Vault (HA) |
| `external-secrets` | External Secrets Operator |
| `ingress-nginx` | ingress controller |
| `aivo-system` | pgBackRest backup/restore-verify CronJob |
| `platform-ops` | out-of-band alerts-proxy liveness monitor |

## K8s Secret objects (per env namespace)

| Secret name | Keys | Source (Vault path) | Consumed by |
|---|---|---|---|
| `aivo-common-env` | `DATABASE_URL`, `INTERNAL_SERVICE_TOKEN`, `ASSESSMENT_SVC_URL` | `secret/identity/internal-service-token`, DB | all services (`envFrom`) |
| `aivo-redis` | `url` | `secret/platform/redis-url` | integration/reports/worker |
| `aivo-nats` | `url` | `secret/platform/nats-url` | comms/tutor/family/learning/recommendation/engagement/ai |
| `identity-svc-secrets` | `AUTH_SECRET`, `COOKIE_SECRET`, `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `INTERNAL_AI_TOKEN`, `MFA_ENCRYPTION_KEY`, `AVATAR_S3_*`, `GOOGLE_CLIENT_*`, `GEOCODIO_API_KEY` | `secret/identity/*` | identity-svc |
| `billing-svc-secrets` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PUBLISHABLE_KEY`, `AIVO_INTERNAL_SECRET` | `secret/billing/*` | billing-svc |
| `comms-svc-secrets` | `POSTMARK_API_TOKEN`, `POSTMARK_WEBHOOK_SECRET`, `MAILGUN_WEBHOOK_SIGNING_KEY`, `TWILIO_*`, `APNS_*`, `FCM_SERVICE_ACCOUNT_JSON`, `AIVO_SNS_WEBHOOK_SECRET` | `secret/comms/*` | comms-svc |
| `integration-svc-secrets` | LTI key+`LTI_SESSION_SECRET`, Clever/ClassLink/Google OAuth | `secret/integration/*` | integration-svc |
| `tenant-svc-secrets` | `SCIM_TOKEN`(s) | `secret/tenant/*` | tenant-svc |
| `admin-svc-secrets` | `EVIDENCE_S3_BUCKET`+keys, `AUDIT_LOG_SIGNING_KEY`, `MFA_ENCRYPTION_KEY` | `secret/admin/*` | admin-svc |
| `ai-common-secrets` | `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY`, `SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID` | `secret/ai/*` | ai/brain/tutor/speech-eval |
| `web-platform-admin-secrets` | `CF_ACCESS_AUD`, `PLATFORM_SESSION_KEY`, `JWT_PUBLIC_KEY`, `SENTRY_DSN` | `secret/platform-admin/*` | web-platform-admin |
| `cloudflare-origin-tls` | `tls.crt`, `tls.key` | Cloudflare Origin CA | ingress (all hosts) |
| `ghcr-pull-secret` | `.dockerconfigjson` | GHCR read token | all deployments (imagePullSecret) |
| `backup-dr-secrets` (`aivo-system`) | `STAGING_DB_*`, `BACKUP_BUCKET`, `KMS_KEY_ID`, `AWS_*` | `secret/backup/*` | backup CronJob |
| `ops-alerts-direct-paging` (`platform-ops`) | `PAGERDUTY_DIRECT_ROUTING_KEY`, `OPSGENIE_DIRECT_API_KEY` | `secret/ops/*` | liveness CronJob |

## Provisioning steps

1. **Bootstrap (manual, once per cluster):**
   - `ghcr-pull-secret` in each app namespace (docker-registry secret, GHCR read token).
   - `cloudflare-origin-tls` from the Cloudflare Origin CA cert.
   - Vault unseal/init; ESO install + a `ClusterSecretStore` pointing at Vault.
2. **Put values in Vault** (KV v2), e.g.:
   `vault kv put secret/billing/stripe-secret-key value=sk_live_REDACTED`
   (one logical key per path, `value` field — matches the existing Vault policies).
3. **Declare `ExternalSecret`s** that map Vault paths → the K8s Secret names above
   (one per service). ESO creates/refreshes the Secret in-namespace.
4. **Wire services**: `envFrom: [secretRef: aivo-common-env]` plus per-service
   `secretKeyRef`s (Helm `infra/helm/aivo-service` already uses `envFrom`).
5. **Verify (never print values):**
   ```bash
   kubectl -n aivo-prod get secret aivo-common-env -o jsonpath='{.data}' | jq 'keys'
   kubectl -n aivo-prod get externalsecret
   kubectl -n aivo-prod get pods            # CrashLoop => likely missing/invalid secret
   pnpm secrets:check:k8s                    # name/shape check (no values)
   ```

## Per-namespace required ConfigMaps

| ConfigMap | Keys |
|---|---|
| `aivo-enterprise-flags` | feature flags (`AIVO_FEATURE_*`, `DISTRICT_ENTERPRISE_MODE`, `SIS_SYNC`, `LTI_13`, …) |
| `web-platform-admin-config` | `NODE_ENV`, `PLATFORM_ADMIN_ALLOWED_HOSTS`, `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_ENFORCE`, `PLATFORM_SESSION_AUDIENCE/ISSUER`, `*_SVC_URL`, `SENTRY_ENVIRONMENT` |
| `hetzner-production-config` | `NODE_ENV`, `LOG_LEVEL`, `LOG_FORMAT`, `ENABLE_METRICS`, `ENABLE_TRACING` |

## Staging isolation requirements (must all hold before any staging use)

- Separate `DATABASE_URL`, `aivo-redis`, `aivo-nats` (staging values, staging hosts).
- Separate buckets (`aivo-staging-*`), separate Vault path/policies.
- `NetworkPolicy` **enabled** in staging (today `staging.yaml` has it **off**).
- `ResourceQuota` + `LimitRange` so staging load can't starve neighbors.
- Stripe TEST keys, Postmark sandbox, SMS `mock`, APNs sandbox host.
