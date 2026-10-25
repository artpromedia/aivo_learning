# [B10] ai-svc: verified tenant attribution, strict budgets, per-learner limits, no dev token

## Gaps closed
- G-025 AI spend controls bypassable; no per-learner limit; dev token fallback (P1)

## Prerequisites
B08 (B08 introduces verified learner context; this prompt reuses it).

## Context
Revised 2026-10-25: AIVO serves only its own models (B08), so "spend" now means self-hosted GPU capacity, not vendor invoices. The controls still matter more, not less: GPU capacity is fixed, and one looping client can starve a district or the whole fleet. Keep the dollar ledger (it already prices tokens; point its rates at the self-hosted cost model if `services/billing-svc/src/lib/service-cost/collect.ts` defines one, else keep current rates and say so), and treat the per-learner limits below as the primary protection. Also add a per-tenant concurrent-request cap (default 20 in flight) so one district cannot occupy all GPU slots; model-serving-svc's admission control remains the fleet-wide bound.

ai-svc enforces a per-tenant daily spend ledger (`services/ai-svc/src/ai_svc/services/budget_caps.py`, default $80 hard, $40 warn at `:42-43`, DB-backed fleet ledger). Strict mode `AIVO_LLM_REQUIRE_TENANT_BUDGET` is off by default, so a call with no tenant is neither checked nor charged (`:158-163`). On `/generate` and `/tutor/chat` the tenant comes from the request body `brain_context.tenant_id` (`routes/generate.py:193,364`) under a single shared `INTERNAL_AI_TOKEN`. Outside `NODE_ENV=production` the token defaults to the public literal `dev-tutor-svc-internal` (`generate.py:63-69`, `homework.py:141-143`). There is no per-learner or per-session limit, so one stuck client can exhaust a district's daily cap and 429 every learner in it for the rest of the UTC day (`llm_gateway.py:408-410`). `brain_generate.py:460-465` shows the right pattern: it verifies an `X-Tenant-Id` header against the body with `hmac.compare_digest` and checks learner ∈ tenant.

## Files to read first
1. `services/ai-svc/src/ai_svc/services/budget_caps.py`
2. `services/ai-svc/src/ai_svc/services/llm_gateway.py:71-96,408-410,582-583`
3. `services/ai-svc/src/ai_svc/routes/generate.py`, `homework.py`, `brain_generate.py:460-465`
4. `services/tutor-svc/src` (how tutor-svc calls ai-svc; the tenant and learner it knows)
5. `services/ai-svc/src/ai_svc/main.py` (boot checks)

## Required changes
1. Tenant attribution: every learner-bound and tenant-bound route requires headers `X-Tenant-Id` and `X-Aivo-Learner-Id` set by the calling service from its verified JWT context; ai-svc verifies learner ∈ tenant (same query as brain_generate) and ignores body tenant fields. Missing or mismatched → 400 `{ code: "ai.tenant_attribution_required" }`.
2. Strict budgets on by default: invert the default so strict is on unless `AIVO_LLM_REQUIRE_TENANT_BUDGET=0`; refuse that override when `NODE_ENV=production` or `AIVO_ENV=staging`.
3. Remove the `dev-tutor-svc-internal` fallback. Boot fails if `INTERNAL_AI_TOKEN` is unset in any environment except when `AIVO_ENV=local` is set explicitly.
4. Per-learner limits: add a Redis (or the existing ledger table) sliding window per `(tenant, learner)`: default 30 requests per 5 minutes and $2.00 per learner per day, env-configurable. Exceeding → `429 { code: "ai.learner_rate_limited", retryAfterSeconds }` with `Retry-After`. Learner limits trip before the tenant cap.
5. Tenant cap breach: emit an ops alert through alerts-proxy at 80% and 100% (reuse the existing ops alert outbox), so a district outage is visible before support tickets.
6. Add `aivo_ai_spend_usd_total{tenant}` and `aivo_ai_learner_rate_limited_total` Prometheus metrics.

API contract changes (paste into F03):
```
429 { "code": "ai.learner_rate_limited", "retryAfterSeconds": <int> }  + Retry-After header
429 { "code": "ai.quota_exhausted" }  (existing tenant cap, unchanged)
400 { "code": "ai.tenant_attribution_required" }  (service-to-service only; never reaches the browser if callers are fixed)
```
Update tutor-svc, homework callers and any other ai-svc caller to send the two headers (`grep -rn "AI_SVC_URL\|ai-svc" services apps --include=*.ts --include=*.py`).

## Constraints
- Do not change success shapes.
- Do not change budget ledger schema except additively (migration reversible with down file).
- No new dependencies.

## Tests to write
`services/ai-svc/tests/test_tenant_attribution.py`: missing header → 400; header tenant ≠ learner's tenant → 400; body tenant ignored.
`services/ai-svc/tests/test_budget_strict_default.py`: no env → strict; override in production → boot error.
`services/ai-svc/tests/test_learner_rate_limit.py`: 31st request in window → 429 with Retry-After; another learner in same tenant unaffected.
`services/ai-svc/tests/test_internal_token_required.py`: unset token outside local → boot error.
tutor-svc test asserting the headers are sent.

## Verification commands
```
cd services/ai-svc && python -m pytest -q
pnpm --filter @aivo/tutor-svc test
pnpm e2e:golden-journey
```

## Definition of done
- All verification commands pass.
- A scripted loop of 100 chat calls for one learner is cut off at the learner limit while a second learner in the same tenant keeps working.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B10`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. List every ai-svc caller you updated.
