# CC-06 — test and gate results (verbatim tails)

Base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`, branch `claude/implement-prompts-2uba3c`
(HEAD at the review-fix pass: `b605d84` — CC-01/CC-04 commits on top of the base; no CC-06 commit).
Environment: node v22.22.2, pnpm 10.26.1, python 3.11, ruff 0.15.8, mypy 1.19.1. No GPU, no
RunPod/registry credentials, no cluster. `litellm` and `boto3` are NOT installed in this
environment (pre-existing; affects ai-svc tests that import `llm_gateway` at module level).

All tails below are from the REVIEW-FIX pass (2026-09-01T21:10Z–21:45Z), i.e. the final tree.

## apps/web (vitest) — focused brain-path set

`cd apps/web && npx vitest run src/server/brain src/server/__tests__/llm-trace.test.ts src/server/__tests__/personalization.test.ts src/server/__tests__/lora-lifecycle.test.ts src/server/__tests__/brain-agent-governance.test.ts src/server/__tests__/turn-chat-context.test.ts`

```
 ✓ src/server/brain/__tests__/ai-svc-client.test.ts (25 tests)
 ✓ src/server/brain/__tests__/governed-generation.test.ts (21 tests)
 ✓ src/server/__tests__/llm-trace.test.ts (22 tests)
 ✓ src/server/__tests__/brain-agent-governance.test.ts (13 tests)
 ✓ src/server/brain/__tests__/content-quality.test.ts (15 tests)
 ✓ src/server/brain/__tests__/orchestrator-routing-receipt.test.ts (7 tests)
 ✓ src/server/__tests__/lora-lifecycle.test.ts (7 tests)
 ✓ src/server/__tests__/turn-chat-context.test.ts (2 tests)
 ✓ src/server/brain/__tests__/no-hosted-sdk-source-invariant.test.ts (24 tests)
 ✓ src/server/brain/__tests__/content-quality-gate.test.ts (3 tests)
 ✓ src/server/__tests__/personalization.test.ts (19 tests)
 Test Files  11 passed (11)
      Tests  158 passed (158)
```
(156 → 158: +1 client test "a 200 whose attribution carries no central receipt id is unavailable
(receipt), never served"; +1 generate() test "a served answer with no central receipt id is never
trusted". The tenant-less test now also asserts the structured warning; the two orchestrator
fixtures are contract-valid (`hosted` family, null version hash) and assert `outcome.routing`.)

## apps/web (vitest) — broader consumers of the brain path

`cd apps/web && npx vitest run src/server/__tests__/brain-agentic.test.ts src/server/__tests__/brain-clone.test.ts src/server/__tests__/brain-language.test.ts src/server/__tests__/brain.test.ts src/server/__tests__/compliance.test.ts src/server/__tests__/contract.test.ts src/server/__tests__/e2e.test.ts src/server/__tests__/family-language.test.ts src/server/__tests__/iep.test.ts src/server/__tests__/security.test.ts src/server/__tests__/turn.test.ts src/server/services/brain`

```
 Test Files  13 passed (13)
      Tests  123 passed (123)
```

## apps/web typecheck + lint

`cd apps/web && npx tsc --noEmit -p tsconfig.json` (== `pnpm --filter @aivo/web typecheck`) → exit 0.
(The reviewer saw two TS2304 errors in `src/lib/api/index.ts` from a concurrent mission at review
time; on the shared tree at 21:10Z the package typecheck is exit 0 again — that file has no CC-06
content and was not touched by CC-06.)

`pnpm --filter @aivo/web lint` → exit 0:
```
✓ admin anti-mock guardrail passed (45 files)
✓ check-api-no-fabricated-success: PASS — 134 write call sites, 0 new fabricated-success fallbacks (0 ratcheted legacy entries)
```

## Pending P1 regression test (executed once, then removed — see holds/README.md)

`cd apps/web && npx vitest run src/server/brain/__tests__/iep-governed-callers.pending.test.ts`
(file created in CC-06's __tests__ area only for this run; preserved as
`evidence/cc-06/holds/iep-governed-callers.test.ts.txt`)

```
 × generatePwn — governed brain path caller contract (CC-06) > sends the actor's tenant, the learner and purpose iep_notice to ai-svc, and persists the SERVED notice
     → expected [] to have a length of 1 but got +0
 Test Files  1 failed (1)
      Tests  1 failed (1)
```
This is the reviewer's P1 being DETECTED (zero ai-svc calls from `generatePwn`); the fix lives in
`services/iep/service.ts` (outside CC-06's area) — HOLD with the exact snippet.

## services/ai-svc (pytest)

`cd services/ai-svc && python -m pytest -q -p no:cacheprovider tests/test_brain_generate_route.py tests/test_self_hosted_route.py tests/test_budget_caps.py`
```
54 passed, 1 warning in 1.16s
```
(`test_brain_generate_route.py` alone: 26 passed — 22 → 26: +`test_hosted_answer_carries_no_version_hash`,
+`test_hash_key_resolution_order`, +`test_no_hash_key_in_production_fails_closed_to_omission`,
+`test_served_result_without_a_receipt_is_refused_not_served`; the hosted-fallback, 503 and
version-hash tests now assert KEYED hashes and prove the plain sha256 never appears.)

`cd services/ai-svc && python -m pytest -q -p no:cacheprovider --continue-on-collection-errors`
```
FAILED tests/test_default_first_routing.py::… (7 tests)
FAILED tests/test_routing_receipts.py::test_gateway_emits_receipt_with_full_route
ERROR tests/baseline_presentation_eval/test_eval_machinery.py
ERROR tests/test_baseline_presentation.py
ERROR tests/test_chat_safety_gate.py
ERROR tests/test_curriculum_grounded_generation.py
ERROR tests/test_llm_key_guard.py
ERROR tests/test_transcribe_auth.py
8 failed, 812 passed, 14 skipped, 2 warnings, 6 errors in 9.58s
```
The 8 failures + 6 collection errors are the SAME set as at base and as the reviewer's re-run:
`ModuleNotFoundError: No module named 'litellm'` (re-confirmed by running
`tests/test_routing_receipts.py` alone; neither failing test file has a diff vs base). NOT converted
to PASS — see BLOCKED_REAL_ENV. 795 → 812 passed = the 4 new route tests + other missions' tests.

`ruff check` + `ruff format --check` on `src/ai_svc/routes/brain_generate.py`,
`src/ai_svc/services/routing_receipts.py`, `tests/test_brain_generate_route.py` → "All checks passed!",
"3 files already formatted". `python -m mypy src/ai_svc/routes/brain_generate.py
src/ai_svc/services/routing_receipts.py` → "Success: no issues found in 2 source files".

## Static gate (widened scope: apps/, services/, packages/, ml/)

`node scripts/check-no-hosted-sdk-imports.mjs --self-test` → `SELF-TEST PASS` (every finding class
proven to fire, incl. the new planted cases under packages/ and ml/; controls clean).
`node scripts/check-no-hosted-sdk-imports.mjs`:
```
check-no-hosted-sdk-imports: scanned 4445 file(s) under apps, services, packages, ml (root: …)
PASS: total=0 p0=0 p1=0
```
`node --test scripts/__tests__/check-no-hosted-sdk-imports.test.mjs` → `# pass 6  # fail 0`
(+1 test: a planted hosted SDK in `packages/` and a runtime URL in `ml/` are caught; `ml/build/` and
tests are not).

## Unchanged repository gates

`node scripts/check-main-brain-invariants.mjs` → ✓ exit 0 · `node scripts/check-adaptive-no-bypass.mjs`
→ ✓ exit 0 · `node scripts/ci/check-model-program-truth.mjs` → self-test passed; PASS total=0.
