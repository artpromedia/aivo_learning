# CC-06 — Remove the Web Brain Direct Anthropic/Adapter Path — verification

- **Base SHA (audited origin/main head):** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Branch:** `claude/implement-prompts-2uba3c` (orchestrator commits). CC-06 pass 1 was committed by the
  orchestrator as `a8fbdfb`; its IEP follow-up (the pass-1 P1 hold) as `a1eb19f` = HEAD at this pass.
  This pass's changes are uncommitted on top of `a1eb19f`.
- **Program UTC start:** 2026-09-01T19:55:22Z · **pass 1 end:** 20:45Z · **review-fix pass 1:** 21:10Z–21:30Z ·
  **review-fix pass 2 (this document):** 21:44Z–22:15Z (digest generation time in `artifact-digests.json`)
- **Toolchain:** node v22.22.2, pnpm 10.26.1, python 3.11, ruff 0.15.8, mypy 1.19.1
- **Environment truth:** no GPU, no RunPod/registry credentials, no cluster, no deployed ai-svc, no
  shared-schema database reachable from ai-svc here. `litellm 1.99.0` / `boto3` were installed into the
  shared interpreter by another mission at ~21:47Z (so the full ai-svc suite now collects). Every result
  below is a real local execution or an explicit `BLOCKED_REAL_ENV`. No endpoint, Pod ID, learner
  payload, secret, or vendor model id appears in this bundle.
- **Overall: PASS (repository-local)** — every acceptance criterion in the prompt is proven by a command
  that ran here; the second reviewer's P1s are FIXED (tenant authorization, in-area) and HELD with the
  exact snippet + an executed detection test (self-hosted system prompt, outside area); all P2s fixed.
  Real-environment items are `BLOCKED_REAL_ENV` with the exact operator commands in §5.

## 0. Review-fix pass 2 (independent review verdict FIX_REQUIRED → resolved as follows)

| reviewer defect | severity | resolution | proof |
|---|---|---|---|
| Tenant authorization tautological: `llm.ts` passed `{ tenantId: input.tenantId }` as the AuthContext for a request built from the same value; ai-svc only compared `X-Tenant-Id` to `body.tenant_id` (both written by the same client); learner ∈ tenant never verified although `auth.resolve_service_learner_scope` exists | P1 | **FIXED (both sides).** (a) `GenerateInput.auth?: AuthContext` is a DISTINCT input: the orchestrator passes the verified actor's tenant (`RunTurnInput.tenantId`, from `turn.ts actor.tenantId`) as `auth` and the learner's Brain Clone row's tenant (`state.tenantId`, authoritative table) as the resource scope; disagreement → `TenantScopeViolation` before any network call. Documented honestly: on the BFF the two coincide by construction, so the pre-flight is a consistency guard; callers with one tenant value may omit `auth` (then `caller-asserted`). (b) `brain_generate.py` verifies **learner ∈ tenant against the authoritative `learners` table** via `resolve_service_learner_scope` (lookup through `get_relationship_lookup`, lazily so a learner-less request needs no DB) BEFORE any gateway call: 403 for another tenant's learner or an unknown learner (identical — no oracle), 503 when the lookup cannot run or none is configured (never "trust the caller"), 400 for a non-UUID learner; `tutor_turn`/`iep_draft`/`iep_notice` REQUIRE a learner; a learner-less `brain_generic` request is honestly `caller-asserted`. (c) `tenant_authorization` (`verified-learner-scope` \| `caller-asserted`) rides on the attribution, the audit and the decision-trace `outcome.routing` (null on the floor) — the trace never claims more than was enforced. (d) A latent defect the new tests surfaced: `auth.py`'s refusals are bare `{code,…}` dicts and the client only read `{error:{…}}`, so a REAL 403 was floored to canned text — the route now normalizes auth refusals into the closed `ApiErrorEnvelope` vocabulary (original code kept as `details.reason`) and `readEnvelope` reads both shapes. verification.md/report reworded: header/body agreement = consistency check; enforced isolation = ai-svc learner ∈ tenant + BFF actor→learner check | ai-svc: `test_learner_from_another_tenant_is_refused_before_any_gateway_call`, `test_unknown_learner_is_refused_identically`, `test_learner_scope_lookup_outage_fails_closed`, `test_learner_bound_request_with_no_lookup_configured_is_refused_not_trusted`, `test_learner_bound_purposes_require_a_learner`, `test_non_uuid_learner_id_is_refused`, `test_learner_less_generic_request_is_honestly_caller_asserted`, `test_auth_refusals_are_normalized_into_the_closed_envelope_vocabulary`; web: `ai-svc-client.test.ts` "the auth context is a DISTINCT input…", "ai-svc's learner ∈ tenant verdict is the ENFORCED isolation… (the path every production caller reaches)", "readEnvelope recognises both shapes…"; `governed-generation.test.ts` "a DISTINCT auth context … refused before any network call — no text, no trace, no spend", "tenantAuthorization is what ai-svc enforced…"; `orchestrator-routing-receipt.test.ts` "tenant scope: the ACTOR's tenant rides as the auth context header, the Brain Clone row's tenant as the body scope…", "a learner ai-svc refuses … aborts the turn — no utterance, no trace row, never canned text" |
| `llm_gateway.generate_completion` self-hosted branch sends `{"prompt": user_prompt}` only — governed context + persona dropped for a self-hosted answer; not recorded as a HOLD | P1 | **HOLD (outside CC-06's area) — now recorded everywhere it matters:** `brain_generate.py` module docstring ("KNOWN LIMITATION"), §5 below, `holds/README.md` with the exact gateway snippet (send the composed system prompt as a `system` message — `ml/runtime/adapter.py` accepts `messages` and routes them to `/v1/chat/completions`) and the gateway test; the test is preserved at `holds/self-hosted-system-prompt.test.py.txt` and was executed ONCE on the current tree: FAILS by design (`{'prompt': 'what is a quarter?'}`, no system message) — the gap detected. **`route: "self-hosted"` must not be promoted before the snippet lands** | `holds/README.md`; test-results.md "HOLD regression test" |
| Duplicated internal-auth gate (`_INTERNAL_TOKEN` / `_require_internal`) instead of `ai_svc.auth.require_internal_service`; `X-Internal-Service` ignored | P2 | **FIXED:** router depends on `require_internal_service` only; the local copy is deleted (test asserts it does not exist); the caller label is recorded in the audit (`details.caller`); production without `INTERNAL_AI_TOKEN` refuses everything (401) | `test_internal_auth_is_the_one_shared_dependency`, `test_production_without_internal_token_refuses_everything`, existing 401 tests |
| Timeout attribution could be dishonest: `wait_for` cancelled the gateway call, but a late provider answer may already have spent budget and emitted a receipt with no trace linkage | P2 | **FIXED:** the gateway call is shielded; on the caller's timeout (504) or disconnect, a done-callback logs `brain_generate_late_result` (request id, outcome, receipt id, route, family, cost, `served_to_caller: false`) and emits `AI_BRAIN_GENERATED_LATE` (resource_id = the receipt id, `servedToCaller: false`) — a receipt row never exists unlinked; a cancelled/failed late task is logged with the redacted reason | `test_late_result_after_a_timeout_is_linked_to_the_request_not_orphaned`, `test_settle_late_result_handles_every_task_outcome` |
| Outside production the hash key derived from the public dev token whenever `NODE_ENV != production` (a staging namespace would emit dictionary-reversible HMACs) | P2 | **FIXED:** dev-token derivation ONLY under `NODE_ENV` ∈ {`development`, `test`}, marked `hmac-sha256-devkey:` and warned once (`routing_receipt_hash_key_is_dev_token`); any other `NODE_ENV` (staging, preview, qa, production) with no key → hash omitted + warning naming `node_env` | `test_dev_token_keys_are_marked_and_only_used_under_development_or_test`, `test_hash_key_resolution_order`, `test_no_hash_key_in_production_fails_closed_to_omission` |
| Full ai-svc pytest counts stale on the shared tree; bundle should pin CC-06-owned counts only | P2 | **FIXED:** §3 pins the CC-06-owned rows (route 40/0/0; route+self-hosted+budget 68/0/0) as the evidence and labels the full-suite row as a shared-tree figure with its UTC (this pass: 1000/0/14, 0 collection errors — because another mission installed `litellm`) | §3; test-results.md |
| (pass 1 hold) `iep/service.ts:generatePwn` tenant-less call | P1 | **RESOLVED by the orchestrator** (`a1eb19f`): snippet applied in `service.ts`, `drafter.ts`, `snapshot.ts`; the regression test landed at `apps/web/src/server/__tests__/iep-governed-callers.test.ts` and PASSES (1/1; fixture made contract-valid with `tenant_authorization` this pass) | focused vitest run |

## 1. What was found (root causes at base SHA; F10–F13 found by review / this pass)

| id | finding | severity | evidence | resolution |
|---|---|---|---|---|
| F1 | `apps/web` Brain constructed the hosted-provider SDK itself (`await import("@anthropic-ai/sdk"); new Anthropic()`), selecting the provider/model via `ANTHROPIC_API_KEY`/`ANTHROPIC_MODEL` — a third inference path outside ai-svc routing, the model-serving gateway, and receipt/budget governance (`P0-WEB-BRAIN-THIRD-INFERENCE-PATH`) | P0 | `apps/web/src/server/brain/llm.ts:199-200` (base) | `llm.ts` rewritten: the ONLY model path is `brain/aiSvcClient.ts` → ai-svc `POST /api/ai/brain/generate`; no SDK, provider URL, or provider key in the web app |
| F2 | The same file carried a per-student adapter tier calling an OpenAI-compatible runtime (`${servingUrl}/v1/chat/completions`), reachable under `AIVO_PER_STUDENT_LORA=legacy-opt-in` | P0 | `llm.ts:100-112`, `personalization.ts:371-384` (base) | tier and `GenerateInput.adapter` deleted; `resolveAdapter`/`ResolvedAdapter`/`evaluateAdapterForServing` deleted; `syncAdapterStatus` no longer probes; opt-in can no longer make an adapter serve |
| F3 | Hosted fallback was a LOCAL provider cascade in the app (adapter → hosted SDK → canned), with no routing receipt and no central budget authority | P0 | `llm.ts:154-238` (base) | fallback is a CENTRAL decision inside ai-svc; every answer carries a central receipt, enforced fail-closed at BOTH the route and the client; the central 429 refusal is surfaced as `BudgetExceeded` and never retried |
| F4 | ai-svc exposed no route carrying the web Brain's contract | P1 | `services/ai-svc/src/ai_svc/routes/generate.py` (no such route) | new `routes/brain_generate.py` + `main.py` include; `routing_receipts.py` extended (bounded receipt registry, keyed attribution hashes, provider-neutral attribution builder) |
| F5 | No repository gate prevented a hosted SDK / runtime URL from re-entering application code | P1 | (absence) | `scripts/check-no-hosted-sdk-imports.mjs` (+ mutation-proof `--self-test`, node:test suite) — PASS over apps/, services/, packages/, ml/ |
| F6 | `services/iep/service.ts:generatePwn` called `generate` without `tenantId` (fails closed to the template, silently) | P1 (out of area) | `service.ts:604-608` (pass 1) | RESOLVED by the orchestrator (`a1eb19f`); in-area mitigation (structured warning) kept |
| F7 | `apps/web/scripts/i18n/translate.ts` (build-time UI-copy MT) imports `@anthropic-ai/sdk`; keeps the dependency in `apps/web/package.json` | P2 (tooling) | `translate.ts:1` | allowlisted with reason; dependency NOT removed (condition "fully unused" not met) |
| F8 | `services/iep/snapshot.ts:iepModelConfig` recorded a vendor model id | P2 (out of area) | `snapshot.ts:25` (pass 1) | RESOLVED by the orchestrator (`a1eb19f`) |
| F9 | Attribution hashes plain sha256 over small known sets; a receipt-less gateway result could be served | P2 (review 1) | pass-1 files | keyed hashes + hosted null version hash + fail-closed receipt requirement on both sides |
| F10 | Tenant authorization tautological (client mirror; header==body only; learner ∈ tenant unverified) | P1 (review 2) | `llm.ts:294` / `brain_generate.py:245` (pass 1) | FIXED — §0 row 1 |
| F11 | `auth.py`'s bare-dict refusals unreadable by the web client → a real learner ∈ tenant 403 degraded to canned text | P1 (found by this pass's tests) | `aiSvcClient.ts readEnvelope` (pass 1) | FIXED — route normalizes into the closed envelope; client reads both shapes; orchestrator test proves the turn aborts with no trace row |
| F12 | `llm_gateway` self-hosted branch drops the composed system prompt | P1 (review 2; out of area) | `services/ai-svc/src/ai_svc/services/llm_gateway.py:274-277` | HOLD — §5, `holds/README.md`, executed detection test |
| F13 | Duplicated auth gate; cancel-on-timeout orphaning a receipt; dev-token key in non-production envs | P2 (review 2) | `brain_generate.py`, `routing_receipts.py` (pass 1) | FIXED — §0 rows 3–5 |

## 2. Acceptance criteria (verbatim) → status → proof

| criterion | status | proof |
|---|---|---|
| No direct model-provider SDK/runtime URL remains in the web Brain path. | **PASS** | `node scripts/check-no-hosted-sdk-imports.mjs` → `PASS: total=0` over 4448 files (apps/, services/, packages/, ml/); `no-hosted-sdk-source-invariant.test.ts` (24) — every brain module + `personalization.ts` free of SDK imports, provider URLs/keys, `/v1/*completions`, adapter serving env; `git grep -n "@anthropic-ai/sdk" apps/web/src` → no hits |
| Every generation has a central routing receipt. | **PASS** | ai-svc `test_brain_generate_route.py` (40): self-hosted and hosted-fallback answers carry `attribution.receipt_id` + route/family/keyed hashes/fallback class/`tenant_authorization`; a receipt-less gateway result is REFUSED (503); a LATE answer's receipt is linked to its request id by log + `AI_BRAIN_GENERATED_LATE` audit; web `ai-svc-client.test.ts` (30) — a 200 without a receipt id is `unavailable`; `governed-generation.test.ts` (24) — every outcome kind carries route / requestId / schemaVersion / modelFamily / tenantAuthorization; `orchestrator-routing-receipt.test.ts` (10) — `outcome.routing` carries the receipt (and `tenantAuthorization`) for every turn that asked a model, explicit `not-attempted` otherwise |
| No learner-specific adapter resolves. | **PASS** | `personalization.test.ts` (19) — with `""`, `"on"` AND `"legacy-opt-in"`, a ready + eval-passed adapter row with serving env set never reaches a tutor turn; `orchestrator-routing-receipt.test.ts` — under the opt-in with ai-svc configured the ONLY host contacted is `AI_SVC_URL` and the request carries no adapter id; `lora-lifecycle.test.ts` (7) — no `resolveAdapter`/`evaluateAdapterForServing` export; no serving-runtime URL in source |
| AIVO model IDs never reach a hosted provider. | **PASS** | web never names a vendor model and only contacts `AI_SVC_URL`; ai-svc refuses any non-AIVO `model_family` (422) and forwards an AIVO id only as `preferred_model` into `llm_gateway`, whose `is_aivo_model` skip keeps AIVO ids out of the vendor SDK — `test_default_first_routing.py` now RUNS here (litellm present) and passes within the full-suite figure; the attribution exposes only `aivo-…` or the opaque `hosted` label, hashes are keyed (never dev-keyed outside development/test), a hosted answer carries no version hash |

Required-work items: caller inventory → `callers.json`; typed client (context, purpose, tenant scope +
distinct auth context, request id, surface/model family, timeout, schema version, cancellation) →
`aiSvcClient.ts`; SDK/adapter removal → F1/F2; per-student LoRA retirement completion →
`PER_STUDENT_LORA_MIGRATION.md §5`; receipts mapped into the result contract without provider internals
→ `GenerationAttribution` (incl. `tenantAuthorization`), `LlmTrace.route/receiptId`, `RoutingStamp`;
central hosted fallback → `brain_generate.py` + `route_summary`; static audit → F5; E2E for self-hosted
success, hosted fallback, total failure, budget refusal, timeout (incl. late-result linkage),
cancellation, **tenant isolation** (= ai-svc learner ∈ tenant verification refusing another tenant's
learner before any gateway call; the web throwing on that refusal from a fully consistent request; the
distinct auth-context pre-flight), attribution → the four suites named above.

**Tenant-isolation statement (honest scope):** the BFF's `X-Tenant-Id`/`tenant_id` agreement is a
consistency check under the internal credential, not an authorization. Tenant isolation is enforced by
(1) the BFF's actor→learner access check in `turn.ts`/`iep/service.ts` (`assertCanReadLearner`, the
learner row selected within the actor's tenant) and (2) ai-svc's learner ∈ tenant verification against
the authoritative `learners` table on every learner-bound generation. The web-side distinct
`auth` comparison is defense in depth. A learner-less `brain_generic` request is tenant-level only and
is labelled `caller-asserted`.

## 3. Commands run (exact) and counts — review-fix pass 2, final tree

| command | passed | failed | skipped | notes |
|---|---|---|---|---|
| `cd apps/web && npx vitest run src/server/brain src/server/__tests__/llm-trace.test.ts src/server/__tests__/personalization.test.ts src/server/__tests__/lora-lifecycle.test.ts src/server/__tests__/brain-agent-governance.test.ts src/server/__tests__/turn-chat-context.test.ts src/server/__tests__/iep-governed-callers.test.ts` | 170 | 0 | 0 | 12 files (158 → 170) |
| `cd apps/web && npx vitest run src/server/__tests__/{brain-agentic,brain-clone,brain-language,brain,compliance,contract,e2e,family-language,iep,security,turn}.test.ts src/server/services/brain` | 123 | 0 | 0 | 13 files; broader consumers |
| `cd apps/web && npx tsc --noEmit -p tsconfig.json` (`pnpm --filter @aivo/web typecheck`) | — | 0 errors | — | exit 0 |
| `pnpm --filter @aivo/web lint` | — | 0 | — | next lint + admin-no-mock (45 files) + api-no-fabricated-success (134 sites); exit 0 |
| `cd services/ai-svc && python -m pytest -q -p no:cacheprovider tests/test_brain_generate_route.py` | 40 | 0 | 0 | 26 → 40 (CC-06 evidence row) |
| `cd services/ai-svc && python -m pytest -q -p no:cacheprovider tests/test_brain_generate_route.py tests/test_self_hosted_route.py tests/test_budget_caps.py` | 68 | 0 | 0 | CC-06 evidence row |
| `cd services/ai-svc && python -m pytest -q -p no:cacheprovider --continue-on-collection-errors` | 1000 | 0 | 14 | **shared-tree figure at 22:08Z, context only** — 0 collection errors because another mission installed `litellm`/`boto3` at ~21:47Z |
| `cd services/ai-svc && python -m pytest -q -p no:cacheprovider tests/hold_self_hosted_system_prompt_check.py` (holds/ copy, run once, removed) | 0 | 1 | 0 | DELIBERATE — the gateway system-prompt gap DETECTED (`{'prompt': …}`, no system message); HOLD |
| `cd services/ai-svc && ruff check <3 files>` / `ruff format --check <same>` | — | 0 | — | All checks passed / 3 files already formatted |
| `cd services/ai-svc && python -m mypy src/ai_svc/routes/brain_generate.py src/ai_svc/services/routing_receipts.py` | — | 0 | — | Success: no issues found in 2 source files |
| `node scripts/check-no-hosted-sdk-imports.mjs --self-test` | — | 0 | — | SELF-TEST PASS |
| `node scripts/check-no-hosted-sdk-imports.mjs` | — | 0 findings | — | 4448 files; PASS total=0 |
| `node --test scripts/__tests__/check-no-hosted-sdk-imports.test.mjs` | 6 | 0 | 0 | |
| `node scripts/check-main-brain-invariants.mjs` / `check-adaptive-no-bypass.mjs` / `ci/check-model-program-truth.mjs` | pass ×3 | 0 | — | unchanged gates still green |

## 4. Migrations / config / operator actions

- **Migrations:** none. No schema change; `learner_adapters` rows are retained as history.
- **Web env (additive, unchanged from pass 1):** `AI_SVC_URL`, `AI_SVC_TOKEN`/`INTERNAL_AI_TOKEN` (required in
  production), optional `AI_SVC_BRAIN_MODEL_FAMILY` (`aivo-…` only), optional `AI_SVC_BRAIN_TIMEOUT_MS`
  (clamped 1 000–120 000). `ANTHROPIC_API_KEY`/`ANTHROPIC_MODEL` are no longer read by the Brain path.
- **ai-svc — NEW operational requirement (this pass):** `DATABASE_URL` (the shared schema holding
  `learners`) is now REQUIRED for every learner-bound brain generation: the route verifies learner ∈
  tenant against `learners.tenant_id` before any gateway call and refuses with 503
  (`dependency-unavailable` / reason `relationship-lookup-unavailable`) when no lookup exists — the web
  then answers from its deterministic floor with an honest `http_5xx` attribution. `DATABASE_URL` was
  already required for durable routing receipts and for the internal baseline-image route, so no new
  secret is introduced. Learner ids must be UUIDs (`learners.id`; the web's are).
- **ai-svc — internal auth:** the route is gated by `ai_svc.auth.require_internal_service` (`INTERNAL_AI_TOKEN`;
  in production an unset token refuses everything). The web sends `X-Internal-Service: web-bff`; the label
  is recorded in the audit.
- **ai-svc — receipt hash key:** `RECEIPT_HASH_KEY` (dedicated) else `INTERNAL_AI_TOKEN`; the public dev
  token is used ONLY under `NODE_ENV` development/test (hashes marked `hmac-sha256-devkey:`); any other
  `NODE_ENV` without a key omits the hashes with a warning. Rotating a key changes future hashes.
- **ai-svc — late results:** after a caller timeout the gateway call completes in the background
  (bounded by the gateway's own upstream timeout); expect `brain_generate_late_result` log lines and
  `AI_BRAIN_GENERATED_LATE` audit events (`servedToCaller: false`) under provider slowness — they are the
  linkage between the 504 the web recorded and the receipt/spend that still happened.
- **Helm/compose values** for the web app and ai-svc are outside this mission's files — operator/orchestrator.

## 5. Remaining HOLD / BLOCKED_REAL_ENV

| item | status | operator command / runbook |
|---|---|---|
| `llm_gateway.generate_completion` self-hosted branch must forward the composed system prompt as a `system` message (runtime adapter accepts `messages`); land the preserved gateway test. **Until landed, `route: "self-hosted"` must not be promoted to learner traffic** — a self-hosted answer would ignore `governed_context`/persona/language directive | HOLD (P1, outside CC-06 area) | `holds/README.md` — exact snippet + 3 steps; detection test executed once (fails by design) |
| CI wiring of the gate (root `package.json` scripts, `run-all-audits.mjs` GATES entry, workflow step) and gap-ledger / truth-file / evidence-index updates | HOLD (orchestrator-owned files) | exact snippets in the mission report's orchestratorActions (not yet landed on the tree at 22:15Z: `grep check-no-hosted-sdk-imports package.json scripts/run-all-audits.mjs .github/workflows/ci.yml` → no hits; `REDTEAM_GAP_LEDGER.json` still `FAIL` for `P0-WEB-BRAIN-THIRD-INFERENCE-PATH`) |
| Live web ↔ ai-svc integration over the real topology, INCLUDING the learner ∈ tenant verification against the real `learners` table | BLOCKED_REAL_ENV | staging with ai-svc deployed (`DATABASE_URL` on the shared schema, `INTERNAL_AI_TOKEN`): run one tutor turn; confirm the decision trace `outcome.routing.receiptId` matches an `ai_routing_receipts` row and `outcome.routing.tenantAuthorization === "verified-learner-scope"`; then issue one internal request whose `learner_id` belongs to another tenant (with matching header/body tenant) and confirm 403 `tenant-scope-violation` with NO `ai_routing_receipts` row and no `AI_BRAIN_GENERATED` audit |
| Self-hosted (`route: "self-hosted"`) answers in production | BLOCKED_REAL_ENV (and HOLD above) | requires a trained, promoted AIVO deployment (GPU/RunPod — CC-30/CC-36) AND the gateway snippet |
| Legacy per-student adapter volumes on any `infra/lora` GPU host | BLOCKED_REAL_ENV | per legacy tenant: unset `AIVO_PER_STUDENT_LORA`; confirm zero traffic to the serving host; delete the adapter directories (`infra/lora` runbook); run the FERPA `purgeAdapter` verification (DELETE + 404) per learner |

(Full ai-svc pytest with `litellm`+`boto3` — previously BLOCKED_REAL_ENV — now ran here: 1000 passed /
0 failed / 14 skipped at 22:08Z on the shared tree.)

## 6. Rollback

Revert the CC-06 commits (`a8fbdfb`, `a1eb19f`, and this pass's files listed in `artifact-digests.json`).
No migration to reverse. Behavioural rollback without a revert: unset `AI_SVC_URL` on the web app →
every Brain generation degrades to the deterministic floor with an honest `deterministic-fallback /
unconfigured` attribution (`tenantAuthorization: null`). Unsetting `DATABASE_URL` on ai-svc makes every
learner-bound brain request a 503 (fail closed) — that is the invariant, not a rollback lever. The
retired adapter path is NOT restorable by configuration. Unsetting `RECEIPT_HASH_KEY` falls back to the
`INTERNAL_AI_TOKEN`-derived key (hashes change, nothing breaks).

## 7. Evidence files

`callers.json` (caller/output-contract inventory + `reviewFixPass` (resolved) + `reviewFixPass2`
records), `test-results.md` (verbatim tails), `no-hosted-sdk-audit.json` (the gate's findings document on
the final tree — empty), `holds/README.md` + `holds/iep-governed-callers.test.ts.txt` (pass-1 hold,
resolved) + `holds/self-hosted-system-prompt.test.py.txt` (pass-2 hold, executed detection test),
`verification.md` (this file), `artifact-digests.json` (sha256 over every created/modified file).
