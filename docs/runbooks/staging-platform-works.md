---
status: current
owner: infra
last_verified: 2026-11-27
---

# Staging: "Platform Works" Runbook (INFRA-0 / Phase 1)

## Overview

This runbook documents how to stand up, operate, reset, and observe the AIVO staging environment (`aivo-staging`) from branch `release/completeness` so that all 16 acceptance steps (`S1–S16`) in `docs/redteam-handoff-2026-11-27.md` run end to end through real web and mobile pages on a live model (the interim Anthropic test bridge, Prompt T0).

> **Phase 1 invariant:** Production flag values (`infra/helm/aivo-service/values-production*.yaml`, `infra/k8s/base/enterprise/feature-flags-configmap.yaml`, `infra/k8s/web/base/feature-flags-configmap.yaml`, `infra/k8s/web/overlays/production/kustomization.yaml`, `apps/mobile/eas.json` `production` profile) are **never** modified by this staging profile.

---

## 1. Vault Secrets Prerequisite (`aivo-staging`)

Nothing secret is ever committed in Helm values or Kustomize overlays. Before rolling staging, verify these Vault paths exist so ExternalSecrets (`infra/k8s/external-secrets/staging/externalsecrets.yaml`) sync cleanly:

| Vault Path | Required Keys | Consumed By |
|---|---|---|
| `aivo-staging/ai` | `ANTHROPIC_API_KEY`, `AIVO_TEST_BRIDGE_TENANTS`, `AIVO_TEST_BRIDGE_CUTOVER_TENANTS` (optional) | `ai-svc` via `ai-common-secrets` |
| `aivo-staging/test-bridge` | `AIVO_TEST_BRIDGE_TENANTS`, `AIVO_TEST_BRIDGE_CUTOVER_TENANTS` (optional), `AIVO_REDTEAM_VERDICT_SECRET` | `learning-svc`, `data-governance-svc` via `aivo-test-bridge-secrets` |
| `aivo-staging/billing` | Stripe test-mode keys (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`), Apple/Google sandbox IDs | `billing-svc` via `aivo-common-env` |
| `aivo-staging/comms` | Postmark or SendGrid sandbox API key | `comms-svc` via `aivo-common-env` |
| `aivo-staging/storage/app-shared` | S3/MinIO access credentials for `aivo-staging-*` buckets | `ai-svc`, `learning-svc`, `explainer-render-worker`, `assessment-svc` |
| `aivo-staging/observability` | `SENTRY_DSN` | `web-learner`, `web-platform-admin`, mobile preview builds |

Also verify operator-managed cluster prerequisites for `media-worker`:
- Secret `aivo-media-worker-auth` (`AIVO_MEDIA_RUNTIME_TOKEN`, ≥ 32 random bytes)
- ConfigMap `aivo-media-worker-bundle` (`AIVO_MEDIA_ARTIFACT_DIGEST`)
- PVC `aivo-media-bundle-staging`

Recommended initial `AIVO_TEST_BRIDGE_TENANTS` value in Vault for synthetic personas P1–P5 (deterministic UUIDv4 IDs from `scripts/ops/seed-staging-personas.mjs`):
```text
a1b00000-0001-4000-8000-000000000001,a1b00000-0002-4000-8000-000000000002,a1b00000-0003-4000-8000-000000000002,a1b00000-0005-4000-8000-000000000001
```

### Vault test-bridge sync

If **Sync ExternalSecrets** reports `aivo-staging/aivo-test-bridge-secrets`
as `SecretSyncedError` because `secret/aivo-staging/test-bridge` is missing,
use an authorized staging Vault session with `VAULT_ADDR` and `VAULT_TOKEN`
set and `vault`, `openssl`, and `jq` installed. Run the scoped seed from the
repository root.

```bash
bash scripts/ops/vault-seed-paths.sh staging --test-bridge-only
bash scripts/ops/vault-seed-paths.sh staging --test-bridge-only --check
```

The seed copies the configured staging AI allowlist and optional cutover list.
At least one allowed tenant must remain active after cutovers. The seed
generates a verdict signing key from 32 random bytes for a new document.
If the document already exists, the seed checks its required fields and keeps
its values. `--check` is read-only and reports missing paths or invalid fields
without displaying values.
Resolve any missing source fields or incomplete existing document through the
authorized staging Vault operator. [Vault layout and seeding](../../infra/vault/README.md#staging-test-bridge-document)

From the staging Kubernetes context, wait for External Secrets Operator to
sync. The manifest refresh interval is five minutes.

```bash
kubectl -n aivo-staging wait --for=condition=Ready externalsecret/aivo-test-bridge-secrets --timeout=360s
kubectl -n aivo-staging get secret aivo-test-bridge-secrets -o name
```

After the ExternalSecret is `Ready` and the Kubernetes Secret exists, retry
the failed Deploy — Staging run for the same candidate SHA. Use the run ID
from the Actions URL with `gh run rerun <run-id> --failed`.

### Enabling agent-generated lessons for the Focus fixture tenant

The product direction is 100% agent-generated lessons, so the Focus staging
journey (`learner.alpha` / `nova`) should exercise generated lessons via the
interim Anthropic test bridge rather than falling back to authored lessons.
During web fixture convergence, `staging-fixture-controller` ensures guardian
`third_party_ai` consent is active for `learner.alpha` through the ordinary
parent route (`POST /api/compliance/consent` with `action: "set_ai_processing"`).

To route the fixture family's tenant through `llm_test_bridge`, an authorized
staging Vault operator must include the fixture family's `tenantId` (or `"*"`
to admit every staging tenant, since per-learner `third_party_ai` consent is
still enforced on every call) in `AIVO_TEST_BRIDGE_TENANTS` in **both** Vault
documents, then sync ExternalSecrets and roll `ai-svc` and `learning-svc`:

```bash
# 1. Read the current allow-lists (do not print secret keys):
vault kv get -field=AIVO_TEST_BRIDGE_TENANTS secret/aivo-staging/ai
vault kv get -field=AIVO_TEST_BRIDGE_TENANTS secret/aivo-staging/test-bridge

# 2. Patch both paths to include the fixture tenant UUID (or "*"):
vault kv patch secret/aivo-staging/ai AIVO_TEST_BRIDGE_TENANTS="<existing-csv>,<fixture-tenant-id>"
vault kv patch secret/aivo-staging/test-bridge AIVO_TEST_BRIDGE_TENANTS="<existing-csv>,<fixture-tenant-id>"

# 3. Verify the test-bridge document and roll consumers after ExternalSecret sync:
bash scripts/ops/vault-seed-paths.sh staging --test-bridge-only --check
kubectl -n aivo-staging rollout restart deployment/ai-svc deployment/learning-svc
```

Verify from the `lesson-shell-prepare-setup` attachment in the fixture lane
evidence report that `contentSource` is `"generated"` and `generationMode` is
`"llm_test_bridge"` (with `fallbackReason: null`).

---

## 2. Deploying Staging from `release/completeness`

1. **Build and pin immutable image digests** from `release/completeness` (including `explainer-render-worker` and `media-worker`, registered in `ci/components.json`):
   ```bash
   gh workflow run build-artifacts.yml --ref release/completeness
   ```
2. **Apply database migrations through `0458` (FORCE RLS)** against staging Postgres and verify zero pending migrations:
   ```bash
   DATABASE_URL="$STAGING_DATABASE_URL" pnpm --filter @aivo/db run migrate
   psql "$STAGING_DATABASE_URL" -c "SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname IN ('brain_states', 'lesson_reserve_items');"
   ```
3. **Apply ExternalSecrets, CronJobs, Prometheus rules, and Helm/Kustomize releases**:
   ```bash
   kubectl apply -f infra/k8s/external-secrets/staging/externalsecrets.yaml
   kubectl apply -f infra/k8s/staging/persona-reset-cronjob.yaml
   kubectl apply -f infra/prometheus/staging-platform-works-alerts.yaml
   gh workflow run deploy-staging.yml --ref release/completeness
   ```
4. **Verify all deployments and record deployed image digests**:
   ```bash
   kubectl -n aivo-staging get deployments,pods
   kubectl -n aivo-staging get deployments -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.spec.template.spec.containers[0].image}{"\n"}{end}'
   ```
5. **Verify workers are healthy**:
   - `explainer-render-worker` (`GET /health`, timeout 300s, max attempts 3, DLQ enabled, queue depth cap 200)
   - `media-worker` (TCP readiness probe on port `8091`, authenticated `/healthz` from `model-serving-svc`)
   - `data-governance-svc` (`ACCOUNT_DELETION_WORKER_ENABLED=true`, 120s timeout, 5 attempts, DLQ enabled, 24h SLA)

---

## 3. Seeding and Resetting Synthetic Personas (P1–P5)

Personas P1–P5 (from `docs/redteam-handoff-2026-11-27.md` section 3) are 100% synthetic.

- **Validate manifest offline:**
  ```bash
  node scripts/ops/seed-staging-personas.mjs --self-test
  ```
- **Seed or reset personas on demand:**
  ```bash
  STAGING_BASE_URL=https://staging.aivolearning.com \
  FIXTURE_AUTH_TOKEN="$STAGING_FIXTURE_AUTH_TOKEN" \
  node scripts/ops/seed-staging-personas.mjs --reset
  ```
- **Trigger the cluster reset CronJob on demand:**
  ```bash
  kubectl -n aivo-staging create job --from=cronjob/staging-persona-reset "persona-reset-$(date +%s)"
  ```

---

## 4. Turning the Interim Test Bridge On and Off

Full details live in `docs/runbooks/test-bridge.md`. Quick summary:

- **Enable for a tenant:** add tenant ID to `AIVO_TEST_BRIDGE_TENANTS` in Vault (`aivo-staging/ai` AND `aivo-staging/test-bridge`), then restart `ai-svc` and `learning-svc`.
- **Cut a tenant over to owned serving:** add tenant ID to `AIVO_TEST_BRIDGE_CUTOVER_TENANTS` in Vault (takes immediate precedence over `AIVO_TEST_BRIDGE_TENANTS`).
- **Emergency global kill switch:** set `AIVO_TEST_BRIDGE_KILL_SWITCH=true` in Vault and roll `ai-svc` + `learning-svc` (degrades cleanly to deterministic fallback / reserve / authored with alert log).
- **Verify bridge health (T0 smoke script):**
  ```bash
  AI_SVC_URL=https://ai-svc.staging.internal \
  INTERNAL_AI_TOKEN="$STAGING_INTERNAL_AI_TOKEN" \
  TEST_BRIDGE_TENANT_ID=a1b00000-0001-4000-8000-000000000001 \
  TEST_BRIDGE_LEARNER_ID=a1b00003-0001-4000-8000-000000000001 \
  node scripts/smoke/test-bridge.mjs
  ```

---

## 5. Running CI Acceptance Gates Against Staging

- **WS8 Adaptive Persona Gate & LS5 Studio Matrix:**
  ```bash
  gh workflow run adaptive-persona-release-gate.yml --ref release/completeness \
    -f staging_url=https://staging.aivolearning.com
  ```
- **In-repo gates (run automatically on every push/PR to `release/*`):**
  - `node scripts/ci/check-wiring-gate.mjs --base origin/release/completeness` (Rule 7)
  - `node scripts/check-public-claims.mjs` (PR1 claims gate incl. `.jsx` & flag-backed claims)
  - `node scripts/ci/check-learning-svc-lesson-mode.mjs` (staging `llm_test_bridge`, production `authored_only`)

---

## 6. Reading Dashboards and Alerts

Unified staging dashboard: [`infra/grafana/staging-platform-works-dashboard.json`](../../infra/grafana/staging-platform-works-dashboard.json) (pairs with `infra/grafana/test-bridge-ops.json` and `infra/prometheus/staging-platform-works-alerts.yaml` in namespace `aivo-monitoring`).

| Signal | Dashboard / Source | Alert Rule (`staging-platform-works-alerts.yaml`) |
|---|---|---|
| `ai-svc` boot failures | `infra/grafana/staging-platform-works-dashboard.json` (panel 1) / `service-health.json` | `AiSvcBootFailure` (critical) |
| Test-bridge traffic, spend, refusals, errors per tenant | `infra/grafana/staging-platform-works-dashboard.json` (panels 2–4) & `infra/grafana/test-bridge-ops.json` & `GET /api/ai/routing/status` | `TestBridgeDailyCapExceeded`, `TestBridgeRefusalSpike`, `TestBridgeErrorRateHigh` |
| Lesson reserve depth per learner | `infra/grafana/staging-platform-works-dashboard.json` (panel 5) & `infra/grafana/test-bridge-ops.json` | `LessonReserveDepthLow` (< 3 lessons) |
| Account deletion SLA | `infra/grafana/staging-platform-works-dashboard.json` (panel 6) & `infra/grafana/test-bridge-ops.json` | `AccountDeletionSlaBreach` (critical, > 24h overdue) |
| Explainer render DLQ & legacy authored advisory rate | `infra/grafana/staging-platform-works-dashboard.json` (panels 7–9) | `ExplainerRenderDeadLetterSpike` |
| Web & mobile client errors / native crashes | `infra/grafana/staging-platform-works-dashboard.json` (panel 8) & Sentry (`SENTRY_DSN` via `aivo-staging/observability`; COPPA scrub in `packages/observability/src/sentry-scrub.ts`) | `WebClientErrorRateHigh`, `MobileNativeCrashRateHigh` |
