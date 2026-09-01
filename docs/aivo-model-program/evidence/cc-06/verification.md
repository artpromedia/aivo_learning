# CC-06 — Remove the Web Brain Direct Anthropic/Adapter Path — verification

- **Base SHA (audited origin/main head):** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Branch:** `claude/implement-prompts-2uba3c` (orchestrator commits; no commit made by this mission;
  HEAD at the review-fix pass was `b605d84` = base + CC-01/CC-04 commits, no CC-06 content)
- **Program UTC start:** 2026-09-01T19:55:22Z · **first mission end:** 20:45:00Z ·
  **review-fix pass:** 21:10Z–21:30Z (exact digest generation time in `artifact-digests.json`)
- **Toolchain:** node v22.22.2, pnpm 10.26.1, python 3.11, ruff 0.15.8, mypy 1.19.1
- **Environment truth:** no GPU, no RunPod/registry credentials, no cluster, no deployed ai-svc.
  `litellm`/`boto3` are not installed (pre-existing; see test-results.md). Every result below is a
  real local execution or an explicit `BLOCKED_REAL_ENV`. No endpoint, Pod ID, learner payload,
  secret, or vendor model id appears in this bundle.
- **Overall: PASS (repository-local)** — every acceptance criterion in the prompt is proven by a
  command that ran here. One reviewer-raised P1 sits in a file outside CC-06's area
  (`services/iep/service.ts`) and is a **HOLD** with the exact snippet, a preserved regression test
  that detects it, and an in-area mitigation (the omission is now loud). Real-environment items are
  `BLOCKED_REAL_ENV` with the exact operator commands in §5.

## 0. Review-fix pass (independent review verdict FIX_REQUIRED → resolved as follows)

| reviewer defect | severity | resolution | proof |
|---|---|---|---|
| `iep/service.ts:generatePwn` calls `generate()` without `tenantId` → governed path fails closed to the PWN template, silently | P1 | **HOLD** — file outside CC-06's area. Exact snippet for the orchestrator (`tenantId: actor.tenantId, learnerId, purpose: "iep_notice"`; `purpose: "iep_draft"` in drafter.ts). The requested regression test is written, was executed ONCE on the current tree (fails: 0 ai-svc calls — the regression detected) and is preserved at `holds/iep-governed-callers.test.ts.txt` with `holds/README.md`. In-area mitigation: `brain/llm.ts` now emits a structured `llm.governed_path_unavailable` warning (`reason: missing_tenant_context`, purpose, request id) on every tenant-less call — never silent | holds/README.md; `governed-generation.test.ts` "no tenant context … a structured warning, never silent" |
| "Every generation has a central routing receipt" not enforced fail-closed at the contract boundary (route could 200 with `receipt_id: null`; client accepted it as served) | P2 | **FIXED** both sides: `brain_generate.py` refuses a receipt-less gateway result with the 503 `dependency-unavailable` envelope (`reason_hash` = keyed hash of `missing_receipt`; no audit emitted, no text) and `BrainAttribution.receipt_id` is a required non-empty string; `aiSvcClient.ts` treats a 200 whose attribution lacks a receipt id as `unavailable` (`malformed_response` / `receipt`), `CentralAttribution.receiptId` is `string`, `parseAttribution` rejects null/empty/absent | `test_served_result_without_a_receipt_is_refused_not_served`; `ai-svc-client.test.ts` "a 200 whose attribution carries no central receipt id is unavailable (receipt)"; `governed-generation.test.ts` "a served answer with no central receipt id is never trusted" |
| Gate `SCAN_ROOTS` only `apps/`, `services/` — `packages/`, `ml/` approved by omission (`ml/runtime/adapter.py`, `ml/src/aivo_ml/evals/harness.py` invisible) | P2 | **FIXED**: `SCAN_ROOTS = apps, services, packages, ml`; `ml/` manifests (`ml/requirements*.txt`, `ml/pyproject.toml`) scanned; the two ml modules carry explicit allowlist entries with reasons (runtime-side adapter inside the serving container; eval-host loopback harness); `scripts/`/`infra/` documented as out of scope with the reason (CI tooling / IaC, not application code). Self-test gained planted cases under `packages/` and `ml/` (SDK import, dynamic import, runtime URL, manifests, allowlisted-file-other-rule-still-caught, test/build exclusions); meta-test gained a scratch-repo test for the widened scope | `node scripts/check-no-hosted-sdk-imports.mjs` → PASS total=0 over 4445 files; `--self-test` PASS; `node --test …` 6/6 |
| `model_version_hash` (sha256 over a vendor model id from `MODEL_PRIORITY`) and `fallback_reason_hash` (sha256 over `vendor-model:outcome[:error-class]`) trivially reversible by dictionary | P2 | **FIXED**: all attribution hashes are HMAC-SHA256 under a server-side key (`RECEIPT_HASH_KEY`, else derived from `INTERNAL_AI_TOKEN`, else the dev token outside production; **no key → the field is omitted (None), never emitted unkeyed**), prefixed `hmac-sha256:`; a HOSTED answer carries **no** `model_version_hash` at all (null) — even a keyed digest of a vendor id is a value the web must not hold; the 503 `reason_hash` is keyed too. The web client requires a version hash for self-hosted and rejects one on hosted-fallback | `test_hosted_fallback_is_a_central_decision_reflected_in_the_receipt` (keyed ≠ plain sha256; hosted hash None), `test_version_hash_binds_artifact_identity_without_exposing_it` (re-key changes the hash), `test_hash_key_resolution_order`, `test_no_hash_key_in_production_fails_closed_to_omission`, `test_hosted_answer_carries_no_version_hash` |
| `iep/snapshot.ts:iepModelConfig` records `ANTHROPIC_MODEL ?? "claude-opus-4-8"` into the IEP snapshot | P2 | **HOLD** (outside area) — snippet in orchestratorActions (record the governed family label / attribution, never a vendor id) | callers.json `residualProviderReferencesOutsideScope` |
| `brain-agent-governance.test.ts` / `turn-chat-context.test.ts` `generate()` fixtures returned a contract-invalid attribution (`hosted-fallback` with `modelFamily: "mock-model"`) | P2 | **FIXED**: fixtures are contract-valid (`model: "hosted"`, `modelFamily: "hosted"`, `modelVersionHash: null` — exactly what `parseAttribution` accepts); governance test now asserts `outcome.routing` on the decision trace (route, family, receipt id, request id, fallback class, null version hash) and that `mock-model` appears nowhere in the outcome | `brain-agent-governance.test.ts` (13), `turn-chat-context.test.ts` (2) |
| `verification.md` used severity `P3` (outside the P0/P1/P2 vocabulary); `tsc` red on the shared tree from another mission's file | P2 | **FIXED**: F7/F8 relabelled P2 (F6 relabelled P1 per the reviewer). `npx tsc --noEmit -p tsconfig.json` on the shared tree at 21:10Z → exit 0 (the other mission resolved `src/lib/api/index.ts`; no CC-06 content there) | §3 |

## 1. What was found (root causes at base SHA)

| id | finding | severity | evidence | resolution |
|---|---|---|---|---|
| F1 | `apps/web` Brain constructed the hosted-provider SDK itself (`await import("@anthropic-ai/sdk"); new Anthropic()`), selecting the provider/model via `ANTHROPIC_API_KEY`/`ANTHROPIC_MODEL` — a third inference path outside ai-svc routing, the model-serving gateway, and receipt/budget governance (`P0-WEB-BRAIN-THIRD-INFERENCE-PATH`) | P0 | `apps/web/src/server/brain/llm.ts:199-200` (base) | `llm.ts` rewritten: the ONLY model path is `brain/aiSvcClient.ts` → ai-svc `POST /api/ai/brain/generate`; no SDK, provider URL, or provider key in the web app |
| F2 | The same file carried a per-student adapter tier calling an OpenAI-compatible runtime (`${servingUrl}/v1/chat/completions`), reachable under `AIVO_PER_STUDENT_LORA=legacy-opt-in` | P0 | `llm.ts:100-112`, `personalization.ts:371-384` (base) | tier and `GenerateInput.adapter` deleted; `resolveAdapter`/`ResolvedAdapter`/`evaluateAdapterForServing` (serving probe hitting `/v1/completions`) deleted; `syncAdapterStatus` no longer probes; opt-in can no longer make an adapter serve |
| F3 | Hosted fallback was a LOCAL provider cascade in the app (adapter → hosted SDK → canned), with no routing receipt and no central budget authority | P0 | `llm.ts:154-238` (base) | fallback is now a CENTRAL decision inside ai-svc (`llm_gateway` self-hosted-first via `self_hosted_route`); every answer carries a central receipt — enforced fail-closed at BOTH the route and the client (§0); the central 429 refusal is surfaced as `BudgetExceeded` and never retried |
| F4 | ai-svc exposed no route carrying the web Brain's contract (purpose, surface, tenant authorization, request id, schema version, timeout, minimized governed context) | P1 | `services/ai-svc/src/ai_svc/routes/generate.py` (no such route) | new `routes/brain_generate.py` + `main.py` include; `routing_receipts.py` extended with a bounded in-process receipt registry, keyed attribution hashes and a provider-neutral attribution builder |
| F5 | No repository gate prevented a hosted SDK / runtime URL from re-entering application code | P1 | (absence) | `scripts/check-no-hosted-sdk-imports.mjs` (+ mutation-proof `--self-test`, node:test suite) — PASS on the tree over apps/, services/, packages/, ml/; explicit allowlist with reasons |
| F6 | `services/iep/service.ts:generatePwn` calls `generate` without `tenantId` — under the governed path (tenant authorization required) it fails closed to the deterministic PWN template, and did so silently | P1 (out of CC-06 area) | `apps/web/src/server/services/iep/service.ts:604-608` | HOLD with the exact snippet + preserved regression test (`holds/`); in-area mitigation: structured warning on every tenant-less call |
| F7 | `apps/web/scripts/i18n/translate.ts` (build-time UI-copy MT) imports `@anthropic-ai/sdk`; keeps the dependency in `apps/web/package.json` | P2 (tooling, not a generation path) | `apps/web/scripts/i18n/translate.ts:1` | explicitly allowlisted with reason; dependency NOT removed (mission condition "only if fully unused" not met); reported |
| F8 | `services/iep/snapshot.ts:iepModelConfig` records `ANTHROPIC_MODEL ?? "claude-opus-4-8"` as a config record (no call) — misattributes the model in a legally relevant record now that no IEP generation uses it | P2 (out of area) | `apps/web/src/server/services/iep/snapshot.ts:25` | reported in orchestratorActions (HOLD) |
| F9 | Attribution hashes were plain sha256 over small known sets (reversible by dictionary); a receipt-less gateway result could be served with `receipt_id: null` | P2 (found by review) | `routing_receipts.py` / `brain_generate.py` / `aiSvcClient.ts` (first pass) | keyed hashes + hosted null version hash + fail-closed receipt requirement on both sides (§0) |

## 2. Acceptance criteria (verbatim) → status → proof

| criterion | status | proof |
|---|---|---|
| No direct model-provider SDK/runtime URL remains in the web Brain path. | **PASS** | `node scripts/check-no-hosted-sdk-imports.mjs` → `PASS: total=0` over 4445 files (apps/, services/, packages/, ml/); `apps/web/src/server/brain/__tests__/no-hosted-sdk-source-invariant.test.ts` (24 tests) — every brain module + `personalization.ts` free of SDK imports, provider URLs/keys, `/v1/*completions`, adapter serving env; `git grep -n "@anthropic-ai/sdk" apps/web/src` → no hits |
| Every generation has a central routing receipt. | **PASS** | ai-svc: `test_brain_generate_route.py` (26) — self-hosted and hosted-fallback answers carry `attribution.receipt_id` + route/family/keyed hashes/fallback class; a receipt-less gateway result is REFUSED (503, `test_served_result_without_a_receipt_is_refused_not_served`); web: `ai-svc-client.test.ts` (25) — a 200 without a receipt id is `unavailable`, never served; `governed-generation.test.ts` (21) — "every outcome kind carries route / requestId / schemaVersion / modelFamily", empty completion keeps the receipt id, receipt-less answer lands on the floor with `receiptId: null` and reason `malformed_response`; `orchestrator-routing-receipt.test.ts` (7) — the decision trace `outcome.routing` carries the receipt for every turn that asked a model, and an explicit `not-attempted` stamp otherwise |
| No learner-specific adapter resolves. | **PASS** | `personalization.test.ts` — with `""`, `"on"` AND `"legacy-opt-in"`, a ready + eval-passed adapter row with serving env set never reaches a tutor turn (no network call); `orchestrator-routing-receipt.test.ts` — under the opt-in with ai-svc configured the ONLY host contacted is `AI_SVC_URL` and the request carries no adapter id; `lora-lifecycle.test.ts` — module exports no `resolveAdapter`/`evaluateAdapterForServing`; source carries no serving-runtime URL |
| AIVO model IDs never reach a hosted provider. | **PASS** | web never names a vendor model and only ever contacts `AI_SVC_URL` (`governed-generation.test.ts` "with an AIVO family preference the request goes ONLY to AI_SVC_URL"); ai-svc refuses any non-AIVO `model_family` (422, `test_hosted_model_family_is_not_a_caller_decision`) and forwards an AIVO id only as `preferred_model` into `llm_gateway`, whose existing `is_aivo_model` skip keeps AIVO ids out of the vendor SDK (pre-existing, `test_default_first_routing.py` — not runnable here: `litellm` absent); the attribution exposes only `aivo-…` or the opaque `hosted` label, hashes are keyed and a hosted answer carries no version hash (`parseAttribution` rejects a vendor id and a hosted version hash: `ai-svc-client.test.ts`) |

Required-work items: caller inventory → `callers.json`; typed client (context, purpose, tenant
authorization, request id, surface/model family, timeout, schema version, cancellation) →
`aiSvcClient.ts` + `ai-svc-client.test.ts`; SDK/adapter removal → F1/F2; per-student LoRA
retirement completion → `PER_STUDENT_LORA_MIGRATION.md §5`; receipts mapped into the result
contract without provider internals → `GenerationAttribution` (llm.ts), `LlmTrace.route/receiptId`
(llmTrace.ts), `RoutingStamp` (orchestrator.ts); central hosted fallback → `brain_generate.py` +
`route_summary` (routing_receipts.py); static audit → F5; E2E for self-hosted success, hosted
fallback, total failure, budget refusal, timeout, cancellation, tenant isolation, attribution →
`governed-generation.test.ts` (21) + `ai-svc-client.test.ts` (25) + `orchestrator-routing-receipt.test.ts` (7) +
`test_brain_generate_route.py` (26).

## 3. Commands run (exact) and counts — review-fix pass, final tree

| command | passed | failed | skipped | notes |
|---|---|---|---|---|
| `cd apps/web && npx vitest run src/server/brain src/server/__tests__/llm-trace.test.ts src/server/__tests__/personalization.test.ts src/server/__tests__/lora-lifecycle.test.ts src/server/__tests__/brain-agent-governance.test.ts src/server/__tests__/turn-chat-context.test.ts` | 158 | 0 | 0 | 11 files (156 → 158: two new receipt-fail-closed tests) |
| `cd apps/web && npx vitest run src/server/__tests__/{brain-agentic,brain-clone,brain-language,brain,compliance,contract,e2e,family-language,iep,security,turn}.test.ts src/server/services/brain` | 123 | 0 | 0 | 13 files; broader consumers of the brain path (IEP drafter/PWN callers included) |
| `cd apps/web && npx vitest run src/server/brain/__tests__/iep-governed-callers.pending.test.ts` (created for ONE run, then removed; preserved in `holds/`) | 0 | 1 | 0 | the reviewer's P1 regression DETECTED on the current tree (`expected [] to have a length of 1 but got +0`) — passes once the orchestrator applies the service.ts snippet |
| `cd apps/web && npx tsc --noEmit -p tsconfig.json` (`pnpm --filter @aivo/web typecheck`) | — | 0 errors | — | exit 0 on the shared tree at 21:10Z |
| `pnpm --filter @aivo/web lint` | — | 0 | — | next lint + admin-no-mock (45 files) + api-no-fabricated-success (134 sites) all PASS; exit 0 |
| `cd services/ai-svc && python -m pytest -q -p no:cacheprovider tests/test_brain_generate_route.py` | 26 | 0 | 0 | 22 → 26 |
| `cd services/ai-svc && python -m pytest -q -p no:cacheprovider tests/test_brain_generate_route.py tests/test_self_hosted_route.py tests/test_budget_caps.py` | 54 | 0 | 0 | |
| `cd services/ai-svc && python -m pytest -q -p no:cacheprovider --continue-on-collection-errors` | 812 | 8 | 14 | 6 collection errors; all failures/errors are `litellm` absent (environment; identical set at base and in the reviewer's run; re-confirmed on `tests/test_routing_receipts.py` alone: `ModuleNotFoundError: No module named 'litellm'`, no diff vs base) — **not** converted to PASS |
| `cd services/ai-svc && ruff check <3 touched files>` / `ruff format --check <same>` | — | 0 | — | All checks passed / 3 files already formatted (`# noqa: S105` on the non-secret dev-default constant, reason in-line) |
| `cd services/ai-svc && python -m mypy src/ai_svc/routes/brain_generate.py src/ai_svc/services/routing_receipts.py` | — | 0 | — | Success: no issues found in 2 source files |
| `node scripts/check-no-hosted-sdk-imports.mjs --self-test` | — | 0 | — | SELF-TEST PASS (every finding class proven to fire incl. packages/ and ml/ plants; controls clean) |
| `node scripts/check-no-hosted-sdk-imports.mjs` | — | 0 findings | — | scanned 4445 files under apps, services, packages, ml; PASS total=0 |
| `node --test scripts/__tests__/check-no-hosted-sdk-imports.test.mjs` | 6 | 0 | 0 | real tree, JSON shape, self-test, planted violation, widened-scope plants (packages/, ml/; build + tests excluded), empty repo fails closed |
| `node scripts/check-main-brain-invariants.mjs` | pass | 0 | — | unchanged gate still green |
| `node scripts/check-adaptive-no-bypass.mjs` | pass | 0 | — | unchanged gate still green |
| `node scripts/ci/check-model-program-truth.mjs` | pass | 0 | — | self-test passed; PASS total=0 |

## 4. Migrations / config / operator actions

- **Migrations:** none. No schema change; `learner_adapters` rows are retained as history.
- **New web env (deploy-time, additive):** `AI_SVC_URL` (required for the governed path; unset →
  deterministic floor, attributed `unconfigured`), `AI_SVC_TOKEN` or `INTERNAL_AI_TOKEN` (the
  ai-svc shared internal token; **required in production** — without it the client refuses to send
  unauthenticated requests and the floor answers), optional `AI_SVC_BRAIN_MODEL_FAMILY`
  (`aivo-…` only; anything else is ignored with a warning), optional `AI_SVC_BRAIN_TIMEOUT_MS`
  (clamped 1 000–120 000, default 20 000). `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` are no longer
  read by the Brain path and can be removed from the web deployment.
- **ai-svc:** the new route is behind the existing `INTERNAL_AI_TOKEN` gate. New OPTIONAL env
  `RECEIPT_HASH_KEY` — a dedicated server-side key for the keyed attribution hashes; when unset the
  key is derived from `INTERNAL_AI_TOKEN` (already required in production), so no new mandatory
  configuration. Rotating either key changes future hashes (operators correlate within a key epoch).
- **Helm/compose values** for the web app (`AI_SVC_URL`, token) are outside this mission's files —
  operator/orchestrator action.

## 5. Remaining HOLD / BLOCKED_REAL_ENV

| item | status | operator command / runbook |
|---|---|---|
| `services/iep/service.ts:generatePwn` must pass the actor's tenant (+ `purpose: "iep_notice"`), `drafter.ts` should stamp `purpose: "iep_draft"`; land the preserved regression test | HOLD (outside CC-06 area) | `holds/README.md` — 3 steps; snippet also in the report's orchestratorActions |
| `services/iep/snapshot.ts:iepModelConfig` records a vendor model id | HOLD (outside CC-06 area) | snippet in orchestratorActions (governed family label / attribution) |
| CI wiring of the new gate (root `package.json` script, `run-all-audits.mjs` GATES entry, workflow step) and gap-ledger / truth-file / evidence-index updates | HOLD (orchestrator-owned files) | exact snippets in the mission report's orchestratorActions |
| Live web ↔ ai-svc integration over the real topology (auth token, network policy, latency) | BLOCKED_REAL_ENV | In a staging topology with ai-svc deployed: set `AI_SVC_URL`, `AI_SVC_TOKEN` on the web app; run one tutor turn; confirm the decision trace `outcome.routing.receiptId` matches an `ai_routing_receipts` row (`SELECT receipt_id, served_model, route FROM ai_routing_receipts WHERE receipt_id = '<id>'`) and that `outcome.routing.modelFamily` is `aivo-…` or `hosted`, never a vendor id, and `outcome.routing.modelVersionHash` is null for a hosted answer |
| Self-hosted (`route: "self-hosted"`) answers in production | BLOCKED_REAL_ENV | requires a trained, promoted AIVO deployment (GPU/RunPod — CC-30/CC-36). Until then every governed answer is `hosted-fallback` by central decision, which is the honest receipt |
| Full ai-svc pytest in an environment with `litellm` + `boto3` | BLOCKED_REAL_ENV | `cd services/ai-svc && pip install -r requirements.txt -r requirements-dev.txt && python -m pytest -q` |
| Legacy per-student adapter volumes on any `infra/lora` GPU host | BLOCKED_REAL_ENV | per legacy tenant: unset `AIVO_PER_STUDENT_LORA`; confirm zero traffic to the serving host (the web app can no longer address it); delete the adapter directories (`infra/lora` runbook); run the FERPA `purgeAdapter` verification (DELETE + 404) for each learner |

## 6. Rollback

Revert the CC-06 commit (all files listed in `artifact-digests.json`). No migration to reverse.
Behavioural rollback without a revert: unset `AI_SVC_URL` on the web app → every Brain generation
degrades to the deterministic floor with an honest `deterministic-fallback / unconfigured`
attribution (the app runs and its tests pass with no provider key of any kind). The retired
adapter path is NOT restorable by configuration — that is the invariant. Setting `RECEIPT_HASH_KEY`
back to unset falls back to the `INTERNAL_AI_TOKEN`-derived key (hashes change, nothing breaks).

## 7. Evidence files

`callers.json` (caller/output-contract inventory + `reviewFixPass` hold record), `test-results.md`
(verbatim tails), `no-hosted-sdk-audit.json` (the gate's findings document on the final tree — empty,
widened scope), `holds/README.md` + `holds/iep-governed-callers.test.ts.txt` (the preserved P1
regression test and the 3-step orchestrator runbook), `verification.md` (this file),
`artifact-digests.json` (sha256 over every created/modified file).
