# Kubernetes Secrets — Provisioning (Vault → ESO, end to end)

> **Flow:** `terraform` provisions the data plane and machine credentials →
> `Vault (kv-v2 secret/)` holds every runtime value →
> `External Secrets Operator` (ClusterSecretStore `k8s-secret-store`)
> materializes namespace Secrets → pods consume them via `envFrom` /
> `secretKeyRef` → the **Stakater reloader** restarts consumers on rotation.
> `kubectl create secret` is **break-glass only** (ESO overwrites drift on the
> next refresh). The authoritative KV layout is
> [`infra/vault/README.md`](../../infra/vault/README.md); the IaC and
> bootstrap order are in
> [`infra/terraform/README.md`](../../infra/terraform/README.md).

## Namespaces

| Namespace | Contents | Created by |
|---|---|---|
| `aivo-prod` / `aivo-staging` | services, web apps, per-env data plane (CNPG Postgres, Redis, NATS) | terraform `envs/{production,staging}` |
| `vault` | HashiCorp Vault (HA raft) | terraform `envs/shared` |
| `external-secrets` | ESO + Stakater reloader | terraform `envs/shared` |
| `minio` | MinIO object storage + KES (SSE-KMS) | terraform `envs/shared` |
| `cnpg-system` | CloudNativePG operator | terraform `envs/shared` |
| `ingress-nginx` | ingress controller | pre-existing |
| `platform-ops` | out-of-band alerts-proxy liveness monitor | `infra/k8s/ops-alerts-external-monitor.yaml` |

## End-to-end provisioning (in order)

1. **Terraform** — `infra/terraform/envs/shared` then `envs/staging` /
   `envs/production` (details + Vault init/unseal step in the terraform
   README). This creates Vault, ESO + `k8s-secret-store`, MinIO+KES, the
   per-env Postgres/Redis/NATS, all buckets/KMS keys, and WRITES the
   machine-generated credentials to Vault (`platform`, `storage/*` docs).
2. **Seed operator-supplied values** — `bash scripts/ops/vault-seed-paths.sh
   <staging|production>`: generates every locally-mintable secret
   (`openssl rand …`; unsafe_default rows) and reads third-party keys from
   `AIVO_SECRET_<FIELD>` env vars or a silent prompt. Never echoes values;
   refuses placeholders; skips terraform-owned docs.
3. **Apply the per-namespace ExternalSecrets** —
   `kubectl apply -k infra/k8s/external-secrets/<env>` (shared Secret objects:
   `aivo-common-env`, `*-svc-secrets`, `aivo-redis`, `aivo-nats`,
   `web-platform-admin-secrets`, `aivo-data-governance-export-storage`).
   `ops-alerts-direct-paging` (platform-ops) is an ExternalSecret inside
   `infra/k8s/ops-alerts-external-monitor.yaml`.
4. **Helm deploys** — `externalSecrets.enabled: true` in BOTH
   `infra/helm/aivo-service/values-{staging,production}.yaml`: every service
   release renders its own ExternalSecret (`<release>-external`) covering the
   full runtime credential set, consumed non-optionally via `envFrom` (pods
   refuse to start when credentials are absent — fail closed).
5. **Validate** — `ENVIRONMENT=<env> bash scripts/ci/secret-preflight.sh`
   (semantic + LIVE probes; also the CI gate via secret-preflight.yml), then
   `node scripts/ops/validate-credential.mjs --env <env> --all` to flip
   matrix rows to `present` with recorded evidence. Only that script may mark
   a row present.

## K8s Secret objects (per env namespace)

All ESO-materialized from the Vault documents in `infra/vault/README.md`:

| Secret name | Source (ExternalSecret) | Consumed by |
|---|---|---|
| `<release>-external` | helm chart `externalSecrets` block (values-<env>.yaml) | that service (primary path) |
| `aivo-common-env` | `infra/k8s/external-secrets/<env>` — extracts platform, internal-auth, identity, ai, comms, integration, security, observability | kustomize-deployed services + web-learner (`envFrom`) |
| `aivo-redis` / `aivo-nats` | same dir — `url` from `platform` doc | integration/reports/realtime consumers |
| `identity-svc-secrets`, `billing-svc-secrets`, `comms-svc-secrets`, `integration-svc-secrets`, `ai-common-secrets`, `tenant-svc-secrets`, `admin-svc-secrets`, `audit-svc-secrets`, `aivo-data-governance-export-storage`, `web-platform-admin-secrets` | same dir — per-service area extracts. `web-platform-admin-secrets` delivers the four REQUIRED platform-admin keys (`PLATFORM_SESSION_KEY`, `COOKIE_SECRET`, `JWT_PRIVATE_KEY`, `INTERNAL_SERVICE_KEY` — the last from `aivo-<env>/internal-auth`, red-team round 4: identity-svc's internal-key-gated platform MFA doors) plus optional `JWT_PUBLIC_KEY`/`SENTRY_DSN`. CI proves delivery statically: `scripts/ci/check-eso-secret-delivery.mjs` fails when any required `secretKeyRef` under `infra/k8s/web` lacks its ExternalSecret row in either env | the matching service / per-service helm values overlays |
| `ops-alerts-direct-paging` (`platform-ops`) | `infra/k8s/ops-alerts-external-monitor.yaml` | liveness CronJob |

### Bootstrap-only exceptions (justified; NOT ESO-sourced)

| Secret | Why manual/terraform-direct |
|---|---|
| `ghcr-pull-secret` / `ghcr-canary` | image pulls must work before any controller runs |
| `cloudflare-origin-tls` | ingress TLS chicken-and-egg; cert custody at Cloudflare |
| `vault-tls` + unseal shares | Vault cannot hold its own bootstrap material |
| `pg-backup-s3`, `minio-root-credentials`, `kes-config` | created BY terraform for infra controllers that start before/alongside ESO |

Everything else that was previously listed as a hand-provisioned Secret is now
ESO-sourced; the old static `ops-alerts-direct-paging` manifest with
`REPLACE_ME` placeholders is gone.

## Rotation

1. `vault kv patch secret/aivo-<env>/<area> <FIELD>=-` (value via stdin).
2. ESO refreshes within `refreshInterval` (5m prod / 1h staging).
3. Stakater reloader restarts consumers (`secret.reloader.stakater.com/reload`
   annotation is rendered by the chart when externalSecrets is enabled).
4. Terraform-owned credentials (DB/Redis/NATS/MinIO keys): taint the
   `random_password` and re-apply (see infra/terraform/README.md).

## Verify (never print values)

```bash
kubectl get clustersecretstore k8s-secret-store           # Ready=True
kubectl -n aivo-prod get externalsecret                   # SecretSynced=True
kubectl -n aivo-prod get secret aivo-common-env -o jsonpath='{.data}' | jq 'keys'
pnpm secrets:check:k8s                                    # name/shape check
ENVIRONMENT=production bash scripts/ci/secret-preflight.sh  # semantic + LIVE
```

## Per-namespace required ConfigMaps

| ConfigMap | Keys |
|---|---|
| `aivo-enterprise-flags` | feature flags (`AIVO_FEATURE_*`, `DISTRICT_ENTERPRISE_MODE`, `SIS_SYNC`, `LTI_13`, …) |
| `aivo-svc-urls` | in-cluster `*_SVC_URL` service discovery |
| `web-platform-admin-config` | `NODE_ENV`, `PLATFORM_ADMIN_ALLOWED_HOSTS`, `AIVO_AUTH_ENTRY_V2`, `PLATFORM_SSO_ISSUER`, `PLATFORM_SSO_CLIENT_ID`, `PLATFORM_SSO_AUTHORIZE_URL`, `PLATFORM_SSO_TOKEN_URL`, `PLATFORM_SSO_JWKS_URL`, `WORKFORCE_PHISHING_RESISTANT_ACR` (Okta workforce SSO; `PLATFORM_SSO_CLIENT_SECRET` is a Secret key, not ConfigMap), `PLATFORM_SESSION_AUDIENCE/ISSUER`, `*_SVC_URL`, `SENTRY_ENVIRONMENT` |
| `hetzner-production-config` | `NODE_ENV`, `LOG_LEVEL`, `LOG_FORMAT`, `ENABLE_METRICS`, `ENABLE_TRACING` |
| `aivo-web-flags` | web-learner rollout switches (`AUTH_PROVIDER`, `NEXT_PUBLIC_AUTH_PROVIDER`, `CLERK_*`, `WEB_TEST_MODE`, `AIVO_DEPLOY_ENV`) — kustomize `infra/k8s/web/base/feature-flags-configmap.yaml` + per-overlay patches |
| `aivo-app-links-env` (optional envFrom) | PUBLIC runtime values materialized by `reusable-deploy.yml` from GitHub Variables — `NEXT_PUBLIC_APPLE_TEAM_ID`, `ANDROID_SIGNING_FINGERPRINTS` (app-links routes), `AIVO_APP_STORE_URL`, `AIVO_PLAY_STORE_URL` (store actions; unset = absent, fail closed). Never hand-applied, never Vault. |

Non-secret per-env config (CORS_ORIGINS, WEBAUTHN_*, FROM_EMAIL routing,
Stripe price IDs, Apple StoreKit ids, bucket names/endpoints, OAuth callback
URLs) lives as plain `env:` values in the helm values files — decisions
recorded per row in the credential matrix.

## Staging isolation (all hold with the terraform data plane)

- Separate CNPG database cluster, Redis, NATS (staging hosts/credentials).
- Separate buckets (`aivo-staging-*`), separate Vault paths (`aivo-staging/*`)
  and per-env SSE-KMS keys.
- Stripe TEST keys / Postmark sandbox / SMS mock / APNs sandbox — enforced by
  `vault-seed-paths.sh` shape guards and the live preflight (mode checks).
- `NetworkPolicy` enabled in the chart's staging values.
- Note: staging namespaces still share the single k3s cluster — the dedicated
  staging-cluster recommendation
  (staging-infrastructure-recommendation.md) stands.
