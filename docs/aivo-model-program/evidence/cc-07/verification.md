# CC-07 — Consolidate Brain-Service Generation Behind the Governed Plane — verification

- **Base SHA (audited origin/main head):** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Branch:** `claude/implement-prompts-2uba3c` (orchestrator commits; no commit made by this mission)
- **Program UTC start:** 2026-09-01T19:55:22Z · **Mission UTC end:** 2026-09-01T21:21:33Z
- **Toolchain:** python 3.11, pytest 8.4.2, pytest-asyncio 0.25.0, httpx 0.28.1, ruff 0.15.8, mypy 1.19.1, node v22.22.2
- **Environment truth:** no GPU, no RunPod/registry credentials, no cluster, no deployed ai-svc. `litellm` is
  NOT installed here (pre-existing: at base SHA 9 brain-svc tests failed and 5 test modules could not be
  collected because `llm_gateway.py:5 import litellm` sat on the import chain of `routes/pacing.py`,
  `routes/curriculum.py` and `main.py`). Every result below is a real local execution or an explicit
  `BLOCKED_REAL_ENV` / `HOLD`. No endpoint, Pod ID, learner payload, secret, prompt text or vendor
  model id appears in this bundle.
- **Overall: HOLD** — every code-level acceptance criterion is proven locally; the end-to-end path stays
  HOLD on two items outside CC-07's file area: (a) ai-svc's closed `SURFACES` vocabulary (CC-06 file) must
  admit `brain-svc` (two-token change, exact snippet in orchestratorActions; pinned by a strict xfail), and
  (b) `routes/curriculum.py` / `routes/pacing.py` (not in CC-07's area) must establish a
  `generation_scope` around their engine calls (exact snippet in orchestratorActions) — until then those
  routes fail closed (502, no egress, no write), which is the required posture, not a regression of safety.

## 1. What was found (root causes at base SHA)

| id | finding | severity | evidence | resolution |
|---|---|---|---|---|
| F1 | brain-svc ran its OWN hosted-provider gateway: a litellm cascade over vendor models (twin `MODEL_PRIORITY`), outside ai-svc self-hosted-first routing, routing receipts and the per-tenant budget; no tenant/consent/readiness context reached the call | P1 (`P1-BRAIN-SVC-HOSTED-GATEWAY`) | `services/llm_gateway.py:5,16-23,76` (base) | `llm_gateway.py` rewritten as a thin fail-closed adapter over new `services/ai_svc_client.py`; litellm import, model chain, timeout env and provider env gone; `generate_completion` keeps its signature so CC-12's `curriculum_engine.py` is rerouted without edits |
| F2 | Admin playground called litellm directly with a CALLER-CHOSEN vendor model (`MODEL_MAP`), no budget, no receipt, no audit | P1 | `routes/playground.py:10,25-38,103,113` (base) | rewritten: admin-only + kill switch, vendor ids refused (400), `governed-default`/AIVO family only, isolated operator budget tenant, no learner context, receipt returned, audited per call |
| F3 | Learner-bound analysis routes generated with only a relationship check — no tenant resolution, no consent evidence, no Brain readiness (unapproved/declined Brains could drive generation), only the learner name redacted | P1 | `routes/analysis.py:57,118,149,216` (base) | `GenerationScope` built BEFORE any byte: `resolve_learner_generation_grant` (relationship + learner tenant, cross-tenant admin refused), `resolve_consent_evidence`, `readiness_from_brain_row` (approved/amended only), recursive `minimize_context` PII scrub; structured refusal envelopes |
| F4 | No central model/version/routing receipt on any brain-svc generated artefact | P1 | `routes/analysis.py:135-140` returned a raw vendor model id and token count | every served answer returns `receipt` (receipt id, receipt hash, prompt version, model-version hash, fallback class) and `model` is the AIVO family or opaque `hosted` label; `BRAIN_GENERATION_SERVED` audit carries the receipt reference, never the prompt |
| F5 | brain-svc declared the hosted SDK dependency (`litellm>=1.83.7`) | P2 | `requirements.txt:10` (base) | removed; `check-no-hosted-sdk-imports.mjs` PASS with no brain-svc exemption needed (allowlist entries now removable — orchestratorActions) |
| F6 | Environment truth: the litellm import chain made 9 tests fail + 5 modules uncollectable in an environment without the SDK | P3 | baseline run below | no provider SDK on any import chain; 637 passed / 0 failed |
| F7 | ai-svc's governed route (CC-06) admits surface `web-brain` only | P1 (cross-mission) | `services/ai-svc/src/ai_svc/routes/brain_generate.py` `SURFACES = ("web-brain",)` | HOLD — exact two-token snippet in orchestratorActions; strict xfail `test_brain_svc_surface_is_admitted_by_ai_svc` flips to a failure when applied |
| F8 | `routes/curriculum.py` and `routes/pacing.py` reach generation through CC-12's engine without a governance scope | P1 (outside CC-07 area) | `routes/curriculum.py:76,161,217`, `routes/pacing.py:772` | fail closed today (adapter refuses `scope-missing`; routes answer 502 and never reach `UPDATE brain_states` — proven); exact `with generation_scope(...)` snippet in orchestratorActions |

## 2. Acceptance criteria (verbatim) → status → proof

| criterion | status | proof |
|---|---|---|
| No unauthorized provider path remains in `brain-svc`. | **PASS** (repo-local) | `grep -rn litellm services/brain-svc/src` → 0 hits; `node scripts/check-no-hosted-sdk-imports.mjs` → PASS total=0 over 3504 files; `test_llm_gateway.py::test_no_provider_sdk_model_chain_or_provider_env_remains`; `test_llm_gateway_parity.py::test_brain_svc_carries_no_model_chain_while_ai_svc_still_does`; `test_playground_governed.py::test_no_provider_sdk_in_the_playground_source` + 9 former UI vendor ids refused with no request; `test_generation_determinism.py` (18 modules import no provider SDK/generation client) |
| Provider failure cannot mutate Brain incorrectly. | **PASS** (repo-local) | `test_generation_failure_isolation.py` (37): for 9 failure classes × 2 analysis routes + curriculum pull-standards (with and without scope): zero INSERT/UPDATE/DELETE, zero commits, zero outbox enqueues, zero SERVED audits, exactly one request (no client retry); job worker requeues the SAME job id with retry_count+1 then dead-letters as `failed` after `MAX_RETRIES` with an explanatory event and never inserts a Brain row; existing Brain refused without a second row or generation; outbox ON CONFLICT idempotency and retry/dead-letter pinned |
| Central model/version/routing receipt is present. | **PASS** (repo-local) / HOLD end-to-end | `test_ai_svc_client.py::test_served_answer_carries_a_neutral_receipt_and_hashes_only`, `test_analysis_governed.py::test_summary_sends_a_minimized_context_and_returns_the_receipt`, `test_playground_governed.py::test_governed_default_call_is_budget_isolated_and_learner_free` — receipt id, route, family|hosted, model-version hash, fallback class, prompt version and brain-svc `receipt_hash` (sha256 of canonical attribution) on every served artefact and in the audit; answer-shape violations (vendor id, request-id mismatch, vocabulary drift) are never accepted. End-to-end against a deployed ai-svc: BLOCKED_REAL_ENV (§5) |
| Deterministic computations remain deterministic. | **PASS** | `test_generation_determinism.py` (24): static — 18 profile/psychometric modules import no generation client, provider SDK, `random`/`secrets`; runtime — clone synthesis, master-brain diff/apply/classify, adaptation profile, regression assessment, recommendation dedup, inbox folds, pacing/consolidation helpers yield byte-identical output across re-seeded repeated calls with the governed client patched to explode |

Required-work mapping: classification → `call-classification.json` (29 entries: 5 generation sites, 0 embedding, 0 moderation, 11 external-service sites, 11 deterministic module groups); routing through the central client → `ai_svc_client.py` + `llm_gateway.py`; purpose/consent/readiness/tenant/minimized-context gates → `GenerationScope.validate` + `access_control.resolve_*`/`minimize_context` (`test_ai_svc_client.py::test_each_gate_refuses_with_no_outbound_call`, `test_analysis_governed.py`); provider SDK/env removal → F1/F2/F5; idempotency/outbox/human review/duplicate-revision → `test_generation_failure_isolation.py` (job worker path unchanged; `review_required` parking untouched; `clone_brain` duplicate refusal); timeout/retry/failure tests → same file + `test_ai_svc_client.py::test_each_failure_is_one_request_and_nothing_served`.

## 3. Commands run (exact) and counts

| command | passed | failed | skipped | notes |
|---|---|---|---|---|
| `cd services/brain-svc && python -m pytest -q -p no:cacheprovider --continue-on-collection-errors` (BASELINE, before any edit) | 431 | 9 | 15 | + 5 collection errors — every failure/error is `ModuleNotFoundError: litellm` via `llm_gateway.py:5` |
| `cd services/brain-svc && python -m pytest -q -p no:cacheprovider` (FINAL) | 637 | 0 | 19 | + 1 xfailed (strict; F7) — the 9 baseline failures and 5 collection errors are gone; 19 skips are the pre-existing real-DB tests |
| `cd services/brain-svc && python -m pytest -q tests/test_ai_svc_client.py` | 49 | 0 | 0 | |
| `cd services/brain-svc && python -m pytest -q tests/test_llm_gateway.py` | 10 | 0 | 0 | rewritten honestly (old subject — the vendor model chain — no longer exists) |
| `cd services/brain-svc && python -m pytest -q tests/test_llm_gateway_parity.py` | 6 | 0 | 0 | + 1 xfailed strict (ai-svc SURFACES) |
| `cd services/brain-svc && python -m pytest -q tests/test_generation_failure_isolation.py` | 37 | 0 | 0 | |
| `cd services/brain-svc && python -m pytest -q tests/test_generation_determinism.py` | 24 | 0 | 0 | |
| `cd services/brain-svc && python -m pytest -q tests/test_playground_governed.py` | 32 | 0 | 0 | |
| `cd services/brain-svc && python -m pytest -q tests/test_analysis_governed.py` | 12 | 0 | 0 | |
| `ruff check services/brain-svc` | — | 0 | — | All checks passed (whole service) |
| `ruff format --check` on the 13 created/rewritten Python files | — | 0 | — | 13 files already formatted. `access_control.py` and `main.py` (edited in place, additions only) already failed `ruff format --check` at base SHA on PRE-EXISTING lines; my appended regions are formatter-clean; not reformatted to keep the diff surgical |
| `cd services/brain-svc && python -m mypy` | — | 0 | — | Success: no issues found in 51 source files (baseline 50) |
| `node scripts/check-no-hosted-sdk-imports.mjs --self-test` / `node scripts/check-no-hosted-sdk-imports.mjs` | — | 0 | — | SELF-TEST PASS; PASS total=0 (3504 files) |
| `node scripts/check-main-brain-invariants.mjs` | pass | 0 | — | |
| `node scripts/ci/check-model-program-truth.mjs` | pass | 0 | — | self-test passed; PASS total=0 |
| `node scripts/check-curriculum-target-no-bypass.mjs`, `check-lessonrun-audit.mjs`, `check-feature-flag-audit.mjs` | pass | 0 | — | |
| `node scripts/check-iep-canonical-plane.mjs` | pass | 0 | — | 0 P0; 8 pre-existing `apps/web` legacy burn-down P2 lines (unrelated to brain-svc) |

## 4. Migrations / config / operator actions

- **Migrations:** none (no schema change; receipts ride on responses + audit-svc events).
- **brain-svc env (additive):** `AI_SVC_URL` (dev default `http://localhost:3004`; **required in production/staging** — unset ⇒ every generation refuses `client-unconfigured`, loud at boot), `INTERNAL_AI_TOKEN` (the shared ai-svc internal token already delivered to the fleet via the `internal-auth` secret in `values-staging.yaml:269` / `values-production.yaml:333`; **required in production/staging**), optional `AIVO_AI_SVC_TIMEOUT_MS` (clamped 1 000–120 000, default 20 000), optional `AIVO_PLAYGROUND_BUDGET_TENANT` (default `operator-playground`; cap it independently via ai-svc `AI_SVC_TENANT_CAP_OVERRIDES`), optional `AIVO_BRAIN_PLAYGROUND_ENABLED=false` (kill switch), optional `AIVO_BRAIN_GENERATION_REQUIRED=1` (turn the boot check into a hard refusal to start).
- **Removed from brain-svc's contract:** `AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS` and any provider key (`ANTHROPIC_API_KEY`/`OPENAI_API_KEY`/`GEMINI_API_KEY`/`GOOGLE_API_KEY`) — brain-svc never reads them; they can be dropped from its deployment.
- **Helm/k8s:** brain-svc's deployment values must carry `AI_SVC_URL` (in-cluster ai-svc service URL) — outside CC-07's files; listed in orchestratorActions.
- **admin-svc / platform-admin playground consumers:** `POST /api/admin-svc/ai/playground` passthrough proxy unchanged; the request's `model` must now be `governed-default` or an `aivo-…` family (vendor ids → 400 with a clear message); the response adds `route`, `requestId`, `budgetTenant`, `receipt`, `usage.costCents` and `model` is a family/`hosted` label. No repository UI consumer of this endpoint was found (`grep -rn "ai/playground" apps packages services` → only the api-client type + admin-svc proxy).

## 5. Remaining HOLD / BLOCKED_REAL_ENV

| item | status | what an operator/orchestrator must do |
|---|---|---|
| ai-svc `SURFACES` must admit `brain-svc` | **HOLD** | apply the orchestratorActions snippet to `services/ai-svc/src/ai_svc/routes/brain_generate.py` (CC-06 file), then remove the `xfail` marker from `test_brain_svc_surface_is_admitted_by_ai_svc` (it will XPASS-fail until removed) |
| `routes/curriculum.py` / `routes/pacing.py` generation scope | **HOLD** | apply the orchestratorActions snippet (wrap the engine calls in `with generation_scope(...)`); until then pull-standards / scope-sequence / topic-sequence / pacing scope generation answer 502 with no egress and no write |
| End-to-end served generation against a deployed ai-svc → model-serving-svc | **BLOCKED_REAL_ENV** | with brain-svc + ai-svc deployed and `AI_SVC_URL`/`INTERNAL_AI_TOKEN` set: `curl -s -X POST "$BRAIN_SVC_URL/api/brain/analysis/<learner_id>/ai-summary" -H "Authorization: Bearer <parent JWT>"` → expect `receipt.receiptId` non-null and `model` ∈ {`aivo-…`, `hosted`}; then `SELECT receipt_id, served_model, route, prompt_version FROM ai_routing_receipts WHERE prompt_version LIKE 'brain-svc/%' ORDER BY created_at DESC LIMIT 5` on ai-svc's database |
| Central budget refusal observed live | **BLOCKED_REAL_ENV** | set `AI_SVC_TENANT_CAP_OVERRIDES='{"operator-playground":{"cap_usd":0.01}}'` on ai-svc, call the playground via admin-svc, expect HTTP 429 `quota-exhausted` |
| Hosted-SDK allowlist entries for brain-svc | HOLD (cosmetic) | remove the three `pendingRemoval: "CC-07"` brain-svc entries from `scripts/check-no-hosted-sdk-imports.mjs` (snippet in orchestratorActions); the gate passes either way |

## 6. Rollback

Revert the CC-07 commit (files listed in `artifact-digests.json`). No migration to reverse. Reverting restores the litellm gateway, the direct-vendor playground and the `litellm` requirement — i.e. it re-opens `P1-BRAIN-SVC-HOSTED-GATEWAY`; do not roll back only `requirements.txt` (the old gateway needs the SDK) or only `llm_gateway.py` (the routes import the new client). Runtime lever without a code rollback: `AIVO_BRAIN_PLAYGROUND_ENABLED=false` disables the operator surface; unsetting `AI_SVC_URL` makes every generation refuse (fail closed) while Brain profile/state routes keep serving.
