# District admin dashboard outage — diagnosis, repair, rollback

**Scope:** `/admin?period=…` (district console) reporting degraded sources —
the incident signature was **“Partial 1 of 12 sources”** with every
admin-svc-backed widget unavailable while the only healthy source was the
web-local IEP read model.

**Owning service:** `admin-svc` (district/school overview + reports).
**Web reader:** `apps/web/src/lib/admin-dashboard/sources/{server,district}.ts`.

---

## 1. What the 2026-08 outage was (root cause)

1. `admin-svc` deploys through the `aivo-service` Helm chart. The shared
   `values-production.yaml` mounted only `aivo-common-env` + `aivo-svc-urls`;
   **no manifest mounted `aivo-enterprise-flags` into admin-svc**, so
   `AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE` was absent from those pods.
2. The flag's resolution then contradicted itself by call site: unset meant
   **OFF in production** for admin-svc's route gate while the web ConfigMap
   (`aivo-web-flags`) said `true` — web rendered the console, backend turned
   the capability off.
3. admin-svc gated the district routes at **registration time**: off meant
   the routes never existed → every call was a plain **404**.
4. The web transport classified that 404 as a generic retryable outage
   (`unavailable http_404`), so 11 sources spun on an unfixable condition;
   only the web-local `districtIep` source survived → “Partial 1 of 12”.
5. `/health` was a static 200 (no dependency, no capability check), so the
   rollout gate, liveness, readiness, and smoke all stayed green.

## 2. The permanent repair (what now prevents it)

| Layer | Change |
| --- | --- |
| Flag semantics | `AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE` is a **kill switch**: absent = enabled (districts are GA), explicit `false` = disabled, **invalid value = fail closed** with a configuration error surfaced at readiness. One resolver (`resolveDistrictEnterpriseMode`) backs `districtEnterpriseModeEnabled` and `resolveEnterpriseFlags`, so web/admin-svc/tenant-svc cannot fork. |
| Routes | District/school overview + reports routes register **unconditionally**. A pulled kill switch answers a typed `503 {code:"feature_disabled", capability:"district_enterprise", retryable:false, requestId}` — never a 404. Unknown routes remain 404. |
| Helm | `values-{production,staging}-admin-svc.yaml` mount `aivo-common-env`, `aivo-svc-urls`, **`aivo-enterprise-flags`**, all `optional: false`, and point the readinessProbe at `/ready`. (Helm lists replace — the per-service files repeat every entry.) |
| Deploy order | `scripts/deploy/deploy-from-manifest.sh` applies `infra/k8s/base/enterprise/feature-flags-configmap.yaml` to the namespace **before** any Helm upgrade. |
| Readiness | `GET /ready` on admin-svc: DATABASE_URL set, bounded `SELECT 1`, district-overview relations present, migration floor `0120_pilot_programs_and_district_mastery` applied, capability resolution valid + consistent, district routes registered, enterprise map genuinely mounted (prod/staging), build sha present. 503 = rollout stalls with the old ReplicaSet serving. `/health` stays dependency-free liveness. |
| Web transport | Full failure taxonomy (`@aivo/admin-contracts` `AdminTransportFailureClass`): 404 → `capability_missing` (not_configured, non-retryable), typed 503 → `feature_disabled` (non-retryable), 401/403 non-retryable, ≤1 bounded retry with jitter for transient classes only, request id + traceparent + support reference on every read, per-class counters + spans. |
| Contract | `district-overview.v1` zod schema shared provider↔consumer; Fastify response schema on the route; `x-aivo-contract` response header; web validates before projection → `contract_mismatch` class, never a generic outage. |
| CI gates | `pnpm ci:admin-svc-render` (rendered Deployment must mount the flags map non-optionally + probe `/ready` + effective flag valid/enabled), `pnpm ci:flag-parity` (web/backend map values cannot drift; shared flags present in both), plus admin-svc integration tests for 401/403/503/404 semantics, readiness failure modes, and the provider contract. |
| Smoke | In-cluster `smoke-all.sh` requires `admin-svc GET /ready` = 200 (fail closed) after every deploy. |

## 3. Diagnosis — run these in order

All commands assume `kubectl` targeting the affected cluster and
`NS=aivo-prod` (or `aivo-staging`).

```bash
NS=aivo-prod

# 1. Is admin-svc ready, and WHICH check is failing?
kubectl -n $NS get deploy admin-svc -o wide
POD=$(kubectl -n $NS get pods -l app.kubernetes.io/name=admin-svc -o name | head -1)
kubectl -n $NS exec $POD -- wget -qO- http://localhost:3000/ready | jq .checks
# not_ready + district_capability.error  -> flag misconfigured (see §4a)
# not_ready + enterprise_config         -> ConfigMap not mounted (see §4b)
# not_ready + database/migrations       -> DB problem (see §4c)

# 2. Does the pod actually have the flag?
kubectl -n $NS exec $POD -- printenv AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE
# absent in prod/staging = the enterprise map is not mounted -> §4b

# 3. Is the district route present and typed correctly? (from any cluster pod)
kubectl -n $NS exec $POD -- wget -qO- --server-response \
  http://admin-svc.$NS.svc.cluster.local:3000/admin/districts/x/overview 2>&1 | head -5
# 401 = registered + enabled (auth wall)        -> backend healthy, look at web
# 503 {"code":"feature_disabled"}               -> kill switch pulled / invalid value
# 404                                           -> pre-repair image still running -> §4d

# 4. What did the web classify? One transport failure has ONE identity:
# take the supportReference (AIVO-XXXXXXXX) from the degraded card, then
kubectl -n $NS logs deploy/web-learner | grep -i "<first-8-of-request-id>"
# reasonCode tells you the class: capability_missing / feature_disabled /
# contract_mismatch / timeout / upstream_5xx ...
```

### Reading the web reason codes

| `reasonCode` on the card | Meaning | Retry helps? |
| --- | --- | --- |
| `capability_missing` | admin-svc answered 404 — route absent (old image, wrong URL) | No |
| `feature_disabled` | typed kill switch — deliberate | No |
| `service_url_unset` | `ADMIN_SVC_URL` missing from `aivo-svc-urls` | No |
| `http_401` / `http_403` | identity/permission refused | No |
| `contract_mismatch` | payload shape violates `district-overview.v1` | No |
| `timeout` / `connection_refused` / `dns_failure` / `network_error` | transport | Yes |
| `upstream_429` / `upstream_5xx` | upstream pressure/failure (502/503/504 retried once) | Yes |

## 4. Repair paths

### a. Invalid flag value (readiness says `district_capability` failed)

```bash
kubectl -n $NS get configmap aivo-enterprise-flags \
  -o jsonpath='{.data.AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE}'
```
Fix the value in `infra/k8s/base/enterprise/feature-flags-configmap.yaml`
(valid: `"true"`/`"false"`), `kubectl apply -f` it, then
`kubectl -n $NS rollout restart deploy/admin-svc`. CI (`ci:flag-parity`)
rejects invalid values before they ship; an in-cluster hand-edit is the only
way to reach this state.

### b. Enterprise map not mounted (readiness says `enterprise_config` failed)

```bash
kubectl -n $NS get configmap aivo-enterprise-flags   # exists?
kubectl -n $NS get deploy admin-svc -o jsonpath='{.spec.template.spec.containers[0].envFrom}'
```
If the map is missing: `kubectl apply -n $NS -f infra/k8s/base/enterprise/feature-flags-configmap.yaml`
(the deploy script now always does this first). If the envFrom lacks
`aivo-enterprise-flags`, the running Deployment predates the repair — deploy
a manifest that includes `values-<env>-admin-svc.yaml` (any
`deploy-from-manifest.sh` run does).

### c. Database / migration failures

`checks.database` failing → normal DB triage (connection, pooler, DNS).
`checks.migrations` failing → the pod's DATABASE_URL is missing
`0120_pilot_programs_and_district_mastery` or later:
`DATABASE_URL=<url> pnpm --filter @aivo/db run db:migrate`. Readiness holds
the rollout (old ReplicaSet keeps serving) until the migration lands.

### d. Pre-repair image still running (routes 404)

Roll forward to any image built from this repair (the district routes
register unconditionally). Interim mitigation on an old image ONLY: ensure
the pod env carries `AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE=true` (mount the
map per §4b) and restart.

## 5. Deliberate kill switch (how to actually disable the capability)

Set `AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE: "false"` in **both**
`infra/k8s/base/enterprise/feature-flags-configmap.yaml` and
`infra/k8s/web/base/feature-flags-configmap.yaml` (the parity gate requires
both), apply, restart admin-svc + web. Result: web renders its honest
“District tools aren't enabled” wall; any direct API call gets the typed
503; **readiness stays green** (a deliberate kill must not drain the rest of
the admin surface). Note `ci:admin-svc-render` intentionally fails while the
authoritative map ships `false` — a platform-wide kill of a GA capability is
an incident-level decision and must be visible in CI, not drift.

## 6. Rollback of this repair

The repair is additive; rolling back = deploying the previous image +
values. If the new readinessProbe blocks an emergency rollout for a reason
readiness correctly reports but you must override (true emergency only):

```bash
# Revert probe to the old shallow behavior for ONE deploy:
helm upgrade admin-svc infra/helm/aivo-service -n $NS --reuse-values \
  --set readinessProbe.httpGet.path=/health
```

then fix forward. Do NOT remove the `aivo-enterprise-flags` envFrom — pods
from pre-repair images ignore unknown env vars; it is safe under rollback.

## 7. Verification after any repair

```bash
kubectl -n $NS exec $POD -- wget -qO- http://localhost:3000/ready | jq .status   # "ready"
bash scripts/smoke/smoke-all.sh --manifest release/release-manifest.json --env production
# then in a browser: /admin?period=7d shows live data, no "Partial ... sources" banner
```

CI gates that must be green on any change touching this area:
`pnpm ci:flag-parity`, `pnpm ci:admin-svc-render`, `pnpm ci:web-feature-flags`,
admin-svc test suite (`pnpm --filter @aivo/admin-svc test` with DATABASE_URL),
web sources suite (`pnpm --filter @aivo/web test src/lib/admin-dashboard`).
