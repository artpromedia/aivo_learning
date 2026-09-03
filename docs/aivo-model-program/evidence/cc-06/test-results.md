# CC-06 — test and gate results (verbatim tails)

Base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`, branch `claude/implement-prompts-2uba3c`.
HEAD at the review-fix pass 2: `a1eb19f` (= base + CC-01/CC-04 + the CC-06 pass-1 commit `a8fbdfb` +
the orchestrator's IEP follow-up `a1eb19f`); this pass's changes are uncommitted on top of it.
Environment: node v22.22.2, pnpm 10.26.1, python 3.11, ruff 0.15.8, mypy 1.19.1. No GPU, no
RunPod/registry credentials, no cluster. **Environment change during this pass:** another mission
installed `litellm 1.99.0` and `boto3 1.43.86` into the shared interpreter at ~21:47Z, so the ai-svc
tests that import `llm_gateway` now collect and run (they were `ModuleNotFoundError` at base).

All tails below are from the REVIEW-FIX PASS 2 (2026-09-01T21:44Z–22:15Z), i.e. the final tree.

## apps/web (vitest) — focused brain-path set (12 files)

`cd apps/web && npx vitest run src/server/brain src/server/__tests__/llm-trace.test.ts src/server/__tests__/personalization.test.ts src/server/__tests__/lora-lifecycle.test.ts src/server/__tests__/brain-agent-governance.test.ts src/server/__tests__/turn-chat-context.test.ts src/server/__tests__/iep-governed-callers.test.ts`

```
 ✓ src/server/brain/__tests__/ai-svc-client.test.ts (30 tests)
 ✓ src/server/brain/__tests__/governed-generation.test.ts (24 tests)
 ✓ src/server/__tests__/brain-agent-governance.test.ts (13 tests)
 ✓ src/server/brain/__tests__/orchestrator-routing-receipt.test.ts (10 tests)
 ✓ src/server/__tests__/llm-trace.test.ts (22 tests)
 ✓ src/server/brain/__tests__/content-quality.test.ts (15 tests)
 ✓ src/server/__tests__/lora-lifecycle.test.ts (7 tests)
 ✓ src/server/__tests__/iep-governed-callers.test.ts (1 test)
 ✓ src/server/__tests__/turn-chat-context.test.ts (2 tests)
 ✓ src/server/brain/__tests__/no-hosted-sdk-source-invariant.test.ts (24 tests)
 ✓ src/server/brain/__tests__/content-quality-gate.test.ts (3 tests)
 ✓ src/server/__tests__/personalization.test.ts (19 tests)
 Test Files  12 passed (12)
      Tests  170 passed (170)
```
(158 → 170: ai-svc-client 25 → 30 — distinct auth context refused before any call, ai-svc's learner ∈
tenant 403 thrown from a fully consistent request in BOTH envelope shapes, non-violation learner-scope
refusals are `unavailable`, `readEnvelope` reads both shapes, `parseAttribution` floors an unknown
`tenant_authorization`; governed-generation 21 → 24 — distinct `auth` disagreement refused pre-flight
(no fetch, no trace, no spend), agreeing `auth` puts the actor tenant in the header and the resource
tenant in the body and reports `verified-learner-scope`, `tenantAuthorization` is caller-asserted /
null on the floor; orchestrator-routing-receipt 7 → 10 — actor tenant as auth header + Brain Clone
row tenant as body scope + `tenantAuthorization` stamped on `outcome.routing`, an ai-svc learner ∈
tenant 403 aborts the turn with no trace row and never canned text, the floor stamps null; +1 the
orchestrator-landed `iep-governed-callers.test.ts` which now passes.)

During this pass two NEW tests failed first — `ai-svc-client.test.ts` "ai-svc's learner ∈ tenant
verdict is the ENFORCED isolation …" and `orchestrator-routing-receipt.test.ts` "a learner ai-svc
refuses … aborts the turn" (`promise resolved … instead of rejecting`, i.e. canned text was served on a
real tenant-scope refusal). Root cause: `ai_svc.auth`'s refusals are bare `{code, message, retryable}`
dicts (passed through unchanged by the envelope handler) and the client's `readEnvelope` only read
`{error: {...}}`. Fixed on both sides (route normalizes into the closed envelope; client reads both
shapes); the tails above are after the fix.

## apps/web (vitest) — broader consumers of the brain path

`cd apps/web && npx vitest run src/server/__tests__/brain-agentic.test.ts src/server/__tests__/brain-clone.test.ts src/server/__tests__/brain-language.test.ts src/server/__tests__/brain.test.ts src/server/__tests__/compliance.test.ts src/server/__tests__/contract.test.ts src/server/__tests__/e2e.test.ts src/server/__tests__/family-language.test.ts src/server/__tests__/iep.test.ts src/server/__tests__/security.test.ts src/server/__tests__/turn.test.ts src/server/services/brain`

```
 Test Files  13 passed (13)
      Tests  123 passed (123)
```

## apps/web typecheck + lint

`cd apps/web && npx tsc --noEmit -p tsconfig.json` (== `pnpm --filter @aivo/web typecheck`) → `tsc exit=0`.

`pnpm --filter @aivo/web lint` → exit 0:
```
✓ admin anti-mock guardrail passed (45 files)
✓ check-api-no-fabricated-success: PASS — 134 write call sites, 0 new fabricated-success fallbacks (0 ratcheted legacy entries)
```

## services/ai-svc (pytest) — CC-06-owned files (the evidence rows)

`cd services/ai-svc && python -m pytest -q -p no:cacheprovider tests/test_brain_generate_route.py`
```
40 passed, 1 warning in 2.00s
```
(26 → 40: +`test_internal_auth_is_the_one_shared_dependency`, +`test_production_without_internal_token_refuses_everything`,
+`test_learner_from_another_tenant_is_refused_before_any_gateway_call`, +`test_unknown_learner_is_refused_identically`,
+`test_learner_scope_lookup_outage_fails_closed`, +`test_learner_bound_request_with_no_lookup_configured_is_refused_not_trusted`,
+`test_relationship_lookup_or_none_maps_only_the_unconfigured_503`, +`test_learner_bound_purposes_require_a_learner`,
+`test_non_uuid_learner_id_is_refused`, +`test_learner_less_generic_request_is_honestly_caller_asserted`,
+`test_auth_refusals_are_normalized_into_the_closed_envelope_vocabulary`,
+`test_late_result_after_a_timeout_is_linked_to_the_request_not_orphaned`, +`test_settle_late_result_handles_every_task_outcome`,
+`test_dev_token_keys_are_marked_and_only_used_under_development_or_test`. The fixtures now run with a
configured `INTERNAL_AI_TOKEN` (as production does), UUID learner ids and an in-memory
`RelationshipLookup` fake installed through the route's `relationship_lookup_or_none` dependency.)

`cd services/ai-svc && python -m pytest -q -p no:cacheprovider tests/test_brain_generate_route.py tests/test_self_hosted_route.py tests/test_budget_caps.py`
```
68 passed, 1 warning in 1.82s
```

`ruff check` + `ruff format --check` on `src/ai_svc/routes/brain_generate.py`,
`src/ai_svc/services/routing_receipts.py`, `tests/test_brain_generate_route.py` → "All checks passed!",
"3 files already formatted". `python -m mypy src/ai_svc/routes/brain_generate.py
src/ai_svc/services/routing_receipts.py` → "Success: no issues found in 2 source files".

## services/ai-svc (pytest) — full suite (SHARED-TREE figure, not CC-06 evidence)

`cd services/ai-svc && python -m pytest -q -p no:cacheprovider --continue-on-collection-errors` — shared
tree at 2026-09-01T22:08Z:
```
1000 passed, 14 skipped, 2 warnings in 15.71s
```
This number moves with every mission's commit and is recorded for context only. The 8 failures + 6
collection errors reported at base and in both reviewer runs (`ModuleNotFoundError: litellm`) are gone
because `litellm`/`boto3` were installed into the shared interpreter at ~21:47Z by another mission —
an environment change, not a CC-06 change. On an earlier run of this pass (22:06Z, before the
redaction-robustness fix below) the two new late-result tests failed ONLY in the full suite: another
mission's process-wide log-redaction hook (`ai_svc.log_redaction`, installed by an earlier test) rewrites
UUIDs in log records to stable `uuid:<pseudonym>` values, so asserting the RAW receipt id inside the
log line was order-dependent. The tests now accept raw-or-pseudonym for the LOG line and assert the raw
id on the AUDIT event (the durable link); they pass in isolation and in the full suite.

## HOLD regression test — executed once, then removed (see holds/README.md)

`cd services/ai-svc && python -m pytest -q -p no:cacheprovider tests/hold_self_hosted_system_prompt_check.py`
(a copy of `evidence/cc-06/holds/self-hosted-system-prompt.test.py.txt` under a name pytest does not
auto-collect; run explicitly at 2026-09-01T22:11:36Z, then deleted):

```
>       assert payload.get("messages", [None])[0] == {
E       AssertionError: self-hosted invoke payload drops the system prompt: {'prompt': 'what is a quarter?'}
E       assert None == {'content': 'LEARNER CONTEXT\n\nPERSONA', 'role': 'system'}
FAILED tests/hold_self_hosted_system_prompt_check.py::test_self_hosted_invoke_carries_the_composed_system_prompt
1 failed in 3.38s
```
This is the reviewer's second P1 being DETECTED on the current tree (`llm_gateway.generate_completion`
self-hosted branch — outside CC-06's area); HOLD with the exact snippet in `holds/README.md`.

## Static gate (scope: apps/, services/, packages/, ml/)

`node scripts/check-no-hosted-sdk-imports.mjs --self-test` → `SELF-TEST PASS`.
`node scripts/check-no-hosted-sdk-imports.mjs`:
```
check-no-hosted-sdk-imports: scanned 4448 file(s) under apps, services, packages, ml (root: …)
PASS: total=0 p0=0 p1=0
```
`node --test scripts/__tests__/check-no-hosted-sdk-imports.test.mjs` → `# pass 6  # fail 0`.

## Unchanged repository gates

`node scripts/check-main-brain-invariants.mjs` → ✓ exit 0 · `node scripts/check-adaptive-no-bypass.mjs`
→ ✓ exit 0 · `node scripts/ci/check-model-program-truth.mjs` → self-test passed; PASS total=0.
