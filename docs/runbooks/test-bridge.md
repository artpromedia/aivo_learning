---
status: current
owner: ai-ml-and-infra
last_verified: 2026-11-27
---

# Interim Anthropic Test Bridge Runbook (Decision D7 / Prompt T0)

## Purpose

Until AIVO's owned Qwen and Omni-Edu serving roles go live, the interim Anthropic test bridge lets staging and explicitly allow-listed test/pilot tenants exercise every model-backed journey end to end (tutoring, Homework Helper including photo OCR, lesson generation, leveling variants, and the red-team review agent) using the official `anthropic` Python SDK Messages API (`services/ai-svc/src/ai_svc/services/anthropic_test_bridge.py`).

Production defaults are **unchanged**: `AIVO_TEST_BRIDGE_ENABLED` defaults to `false`, and `AIVO_LESSON_SCRIPT_MODE` in `values-production-learning-svc.yaml` remains `authored_only`.

---

## Configuration Reference

All secrets and tenant lists live in Vault (never in Helm values files):

| Variable | Service(s) | Default | Description |
|---|---|---|---|
| `AIVO_TEST_BRIDGE_ENABLED` | `ai-svc`, `learning-svc`, `assessment-svc`, `platform-admin` | `false` | Master switch for the interim test bridge. |
| `AIVO_TEST_BRIDGE_TENANTS` | `ai-svc`, `learning-svc`, `assessment-svc` | `""` (empty = deny all) | Comma-separated allow-list of synthetic/test/pilot tenant IDs injected from Vault. |
| `AIVO_TEST_BRIDGE_CUTOVER_TENANTS` | `ai-svc`, `learning-svc`, `assessment-svc` | `""` | Tenants cut over back to owned serving (overrides `AIVO_TEST_BRIDGE_TENANTS`). |
| `AIVO_TEST_BRIDGE_KILL_SWITCH` | `ai-svc`, `learning-svc`, `assessment-svc` | `false` | Emergency kill switch; degrades bridge traffic cleanly to deterministic fallback / reserve / authored with a structured alert log. |
| `AIVO_TEST_BRIDGE_DAILY_CAP_CENTS` | `ai-svc` | `5000` (\$50/day) | Per-tenant daily spend cap in USD cents; exceeding it emits `test_bridge_cost_cap_exceeded` alert and degrades to fallback. |
| `AIVO_TEST_BRIDGE_MODEL` | `ai-svc` | `claude-opus-5-5` | Default model ID for all 6 roles. |
| `AIVO_TEST_BRIDGE_MODEL_<ROLE>` | `ai-svc` | inherits `AIVO_TEST_BRIDGE_MODEL` | Per-role override for `TUTOR`, `HOMEWORK`, `LESSON_GENERATION`, `LEVELING`, `REVIEWER`, `VISION_OCR`. |
| `AIVO_TEST_BRIDGE_EFFORT_<ROLE>` | `ai-svc` | `low` (tutor/homework/vision_ocr), `medium` (lesson_generation/leveling/reviewer) | Explicit `output_config.effort` per role (adaptive thinking; no temperature/top_p/top_k sent). |
| `AIVO_LESSON_SCRIPT_MODE` | `learning-svc` | `authored_only` | Set to `llm_test_bridge` in staging to generate for bridge tenants (falling back to the learner's reserve of generated lessons, then to the typed 503 `lesson_generation_unavailable`) while serving authored lessons to non-bridge tenants. |
| `AIVO_TEST_BRIDGE_AUTHORED_FALLBACK` | `learning-svc` | `false` | Phase A (owner direction 2026-12-03). `false`: a bridge tenant whose generated lesson cannot be served (generation failed with no reserve lesson ready, or the served-lesson gate refused it) gets the typed 503, never an authored template, as under `llm_required`; the reserve is filled and kept for bridge tenants. `true`: the earlier bridge behaviour (reserve, then authored). Staging `false`; production `true` until staging evidence, then its own PR. |
| `ANTHROPIC_API_KEY` | `ai-svc` | required when enabled | Sourced from `ai-common-secrets` in Vault. |

---

## Operations

### 1. Enable the Test Bridge for a Tenant

1. Confirm the tenant is synthetic or an approved pilot tenant and every synthetic learner has third-party AI consent recorded (the bridge enforces `learner_ref` and `has_third_party_ai_permission` with zero bypasses).
2. Add the tenant ID to `AIVO_TEST_BRIDGE_TENANTS` in Vault (staging: `secret/data/aivo/staging/ai-common-secrets`).
3. Ensure `AIVO_TEST_BRIDGE_ENABLED=true` and `AIVO_LESSON_SCRIPT_MODE=llm_test_bridge` in staging values (`infra/helm/aivo-service/values-staging-ai-svc.yaml` and `values-staging-learning-svc.yaml`).
4. Roll `ai-svc`, `learning-svc`, and `assessment-svc` so pods pick up the synced ExternalSecret.
5. Verify health and run the smoke check:
   ```bash
   AI_SVC_URL=https://ai-svc.staging.internal \
   INTERNAL_AI_TOKEN="$INTERNAL_AI_TOKEN" \
   TEST_BRIDGE_TENANT_ID=a1b00000-0001-4000-8000-000000000001 \
   TEST_BRIDGE_LEARNER_ID=a1b00003-0001-4000-8000-000000000001 \
   node scripts/smoke/test-bridge.mjs
   ```

### 2. Cut a Tenant Over to Owned Models

1. Confirm owned model bindings (`aivo-tutor`, `aivo-educore`, `aivo-reasoner`, `aivo-vision`) are active for the tenant.
2. Add the tenant ID to `AIVO_TEST_BRIDGE_CUTOVER_TENANTS` in Vault (no need to wait for removing it from `AIVO_TEST_BRIDGE_TENANTS`; cutover takes immediate precedence).
3. Roll `ai-svc`, `learning-svc`, and `assessment-svc`.
4. Verify via `GET /api/ai/routing/status` (`testBridge.cutoverTenantCount`) and confirm zero `test_bridge_completion` logs for that tenant.
5. To roll back a single tenant to the bridge, remove its ID from `AIVO_TEST_BRIDGE_CUTOVER_TENANTS`.

### 3. Turn the Bridge Off Globally

- **Immediate incident stop (no Helm diff required):** set `AIVO_TEST_BRIDGE_KILL_SWITCH=true` in Vault and restart `ai-svc`/`learning-svc`. Bridge calls degrade cleanly to deterministic fallback / reserve / authored and emit `test_bridge_kill_switch_active` alert logs.
- **Clean disable:** set `AIVO_TEST_BRIDGE_ENABLED=false` (and restore `AIVO_LESSON_SCRIPT_MODE=authored_only` or certified `llm_required`). Every tenant returns to its pre-bridge behavior.

---

## Understanding Bridge Labels

Every response, generated lesson, leveling variant, reserve item, OCR reading, and red-team review verdict produced through the bridge carries:

- `provider: "anthropic"`
- `model: "<model-id>"` (e.g. `claude-opus-5-5`)
- `served_by: "test_bridge"`

Admin and QA views (`/platform/model-readiness` in `apps/platform-admin`) render a **"Test model"** badge whenever `served_by === "test_bridge"` or `AIVO_TEST_BRIDGE_ENABLED=true`. Bridge outputs must **never** be described publicly as owned AIVO models or counted toward production owned-model certification.

---

## Dashboards & Alerts

- Grafana dashboard: `infra/grafana/test-bridge-ops.json` (traffic, 24h spend, refusals by `stop_details.category`, SDK errors, daily cap / kill-switch degradations).
- Live operator snapshot: `GET /api/ai/routing/status` (`testBridge` key).
- Alert `LessonReserveDepthLow` (`infra/prometheus/staging-platform-works-alerts.yaml`): fires when any learner/tutor pair in a subject has fewer ready reserve lessons than `RESERVE_MIN_LESSONS` for 30 minutes. learning-svc exports the gauge as `lesson_reserve_depth{subject,measure}`, with no service prefix and no tenant or learner label. Every 15-minute reserve sweep refreshes it.

### Reserve depth and the Phase A production evidence

With `AIVO_TEST_BRIDGE_AUTHORED_FALLBACK` off, a bridge learner whose fresh generation fails is served from their reserve of generated lessons, or gets the typed 503 when the reserve is empty.

Sizing (owner direction 2026-12-03): each learner keeps up to 5 generated lessons (`RESERVE_TARGET_LESSONS`) ready per enrolled subject, and a pair below 3 (`RESERVE_MIN_LESSONS`) is alerted. Any trigger refills a pair that is below 5:

- a lesson served fresh or from the reserve (`fresh_serve` / `claim`);
- a lesson completed (`completion`, once per completed session);
- the hub's first fill;
- the enrollment and discovery-release fill route;
- the nightly pass. It covers every active pair, then every other subject the learner is entitled to, at most `AIVO_LESSON_RESERVE_NIGHTLY_PAIR_LIMIT` pairs per run (default 500; "0" turns the pass off; `lesson_reserve.nightly_bounded` is logged when it stops early). Staging sets 10: each pair generates up to five lessons at about 11 to 25 cents each, and the bridge's $50 per tenant per day cap also has to cover tutoring and the E2E runs. Production leaves it unset, and its fills generate nothing while the authored fallback is on (`not_llm_required`).

A subject with no authored lesson at the learner's grade (the "empty authored cell" path) is filled and served from the reserve the same way. Ready rows expire seven days after their plan day. The serve-time and completion refills run only where `AIVO_LESSON_RESERVE_REFILL` is on (the default outside tests).

The gauge's measures:

| measure | meaning |
|---|---|
| `ready_lessons` (`ready_days` is a legacy alias) | ready lessons summed over every learner/tutor pair in the subject |
| `pairs_below_floor` | learner/tutor pairs below `RESERVE_MIN_LESSONS` |
| `min_ready_lessons` | the lowest ready depth of any single learner/tutor pair in the subject |

The production PR for Phase A needs every active staging learner's reserve at 3 or more lessons for at least 48 hours. In staging Prometheus:

```promql
min_over_time(min(lesson_reserve_depth{measure="min_ready_lessons"})[48h:15m]) >= 3
```

An empty result means the condition failed at some point in the window. The gauge only counts learner/tutor pairs that have had at least one reserve row. A learner who never had a reserve fill is not in it, so also check `lesson_reserve_empty_total` (fresh failures with nothing in reserve) over the same window.

### Prometheus scraping in staging

The staging kube-prometheus-stack (namespace `monitoring`) only scrapes ServiceMonitors labelled `release: monitoring`. `values-staging.yaml` now sets that label for every staging release (`serviceMonitor.labels`), so every aivo-staging service is a target after the next deploy.

learning-svc's `/metrics` still answers 401 to Prometheus: it needs a user JWT or the inter-service token, and the inter-service token must not be handed to the monitoring stack. learning-svc now also accepts a dedicated scrape token on `GET /metrics` only (`AIVO_METRICS_SCRAPE_TOKEN`, at least 32 characters, sent as `Authorization: Bearer`). Turning it on needs a new secret, which is the owner's step:

1. Generate a random token of at least 32 characters and store it in Vault under a new staging path, for example `aivo-staging/observability`, key `AIVO_METRICS_SCRAPE_TOKEN`.
2. Project it into namespace `aivo-staging` as a Secret named `aivo-metrics-scrape` with that key, through an ExternalSecret like the others in `infra/k8s/external-secrets/`.
3. In `infra/helm/aivo-service/values-staging-learning-svc.yaml`, add `- secretRef: {name: aivo-metrics-scrape, optional: false}` to `envFrom`, and set `serviceMonitor.bearerTokenSecret: {name: aivo-metrics-scrape, key: AIVO_METRICS_SCRAPE_TOKEN}`. The chart then renders the ServiceMonitor's `authorization`.
4. After the deploy, check `up{namespace="aivo-staging",job=~".*learning.*"} == 1` and that `lesson_reserve_depth` has data.

Until then, learning-svc shows as a target that is down, and the metrics above have no data. Production's Prometheus selector has not been checked, so production values are unchanged.
