# CC-08 — Establish Canonical Brain/Mastery Write Authority and Reject Client Mastery — verification

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (== audited `origin/main` head)
- **Branch:** `claude/implement-prompts-2uba3c`
- **UTC start:** 2026-09-01T19:55:22Z (program) — **UTC end (review follow-up round):** 2026-09-01T22:16:51Z
- **Toolchain:** node v22.22.2, pnpm 10.26.1, python 3.11, ruff 0.15.8, mypy 1.19.1, PostgreSQL 16 (local, throwaway DBs `aivo_cc08_migrate`, `aivo_cc08_reconcile`)
- **Environment truth:** no GPU / RunPod / registry / docker / k8s. Everything below ran locally; nothing needed a real environment except the items marked BLOCKED_REAL_ENV.
- **Gap ledger targets:** `P1-COMPETING-MASTERY-WRITERS`, `P1-LEARNING-COMPLETE-CLIENT-MASTERY` (ledger file is orchestrator/CC-01-owned; proposed status in the report).
- **This revision** answers the independent review (FIX_REQUIRED): P0 client-controlled correctness, P1 lossy recommendation effects, P1 gate test failing, P1 ruff format, P2 mobile premise, P2 gate seams, P2 evidence hygiene. Every claim below was re-run after the fixes.

## What the review found and what changed

| Review defect | Fix (files) | Proof |
|---|---|---|
| **P0** client-claimed correctness (legacy `correctAnswers/attemptedAnswers`, advisory `correct` on unverifiable items) drove the fold, `mastery_after`, gradebook, web store and signals | `sessions.ts`: mastery derived ONLY from `verdict.verified` (`SessionCorrectness`, `source: "server_verified"`); client counts are `EngagementCounts` (XP/quality only, a distinct type); no server-verifiable item ⇒ no mastery movement at all; legacy body logged as deprecated, `AIVO_LEGACY_COMPLETION_COUNTS=deny` refuses it. `brain-command-emitter.ts` + `completion-rollup.ts`: closed `MASTERY_EVIDENCE_SOURCES = [server_verified, lesson_shell]`, refusal `client_claimed_source`. `brain-svc inbox.py`: `MASTERY_FOLD_SOURCES` — any other/missing source ⇒ `INVALID_PAYLOAD`. Web: `buildCompletionRequestBody` strips counts when an observation is sent; `useBeatRunner` sends counts only for pre-contract sessions (no `contentVersion`) | `sessions.client-mastery.test.ts` MALICIOUS CLIENT ×3 + deny flag; `completion-rollup.test.ts` refusal; `brain-command-emitter.test.ts` refusal; brain-svc `test_mastery_fold_accepts_only_server_verifiable_evidence_sources`, `test_client_claimed_fold_source_is_refused_by_the_owner` (real DB); web `completionObservation.test.ts` "no client correctness counts next to an observation"; gate structural seams |
| **P1** recommendation effect = full-column replacement from a stale read (lost update; nudge refused on pct/nested rows; green receipt despite refusal) | `apply-persistence.ts`: `effects[]` DELTAS (`list_add`/`list_remove`/`merge`/`mastery_nudge`); receipt `details.brainEffect = pending`. `inbox.py`: `_validate_recommendation_effects` (full `patch` refused), `apply_recommendation_effects` folds onto the locked row, `nudge_mastery_leaf` applies ±0.1 in the stored leaf's scale. NEW `brain-command-delivery.ts`: 200 ⇒ receipt `applied`; 422 ⇒ receipt `refused` + error log + dead-letter (non-retryable); 5xx ⇒ retry. `server.ts` uses it | brain-svc `test_two_effects_approved_before_either_is_delivered_both_land`, `test_mastery_nudge_lands_in_the_rows_scale_on_pct_and_nested_rows` (real DB, row `{"math":55.0,"ela":{"Reading":62.5,"Writing":0.4}}`), `test_recommendation_effects_vocabulary_is_closed_and_mastery_nudge_is_bounded`; `apply-persistence.test.ts` (deltas, two approvals, receipt pending); `brain-command-delivery.test.ts` (stubbed owner responses against a real `profile_recommendations_v2` row) |
| **P1** gate test 3/4 (inventory holdId `CC-08-HOLD-API-CLIENT-MASTERY-UPDATES` not in the gate) | gate rule `client_schema_mastery` over `packages/api-client/**` + two ratchet entries (schemas.ts, learning-svc.ts); inventory entry added for the legacy client type | `node --test scripts/__tests__/check-mastery-write-authority.test.mjs` → 4/4; gate reports both api-client HOLDs |
| **P1** ruff format on touched Python | mastery-svc `main.py` include_router wrapped (**passes**); brain-svc `main.py` now imports `inbox` in the routes block and uses a plain `include_router` line (my line is formatted). The file **still fails** `ruff format --check` on exactly the 3 hunks present at base SHA (blank lines around `lifespan`/`app`, the pre-existing `recommendations` include_router line) — outside the one-line remit; orchestratorAction requests `ruff format` on the file | `ruff format --check src/mastery_svc/main.py` → already formatted; `ruff format --diff` brain-svc main.py → 3 hunks == base file's 3 hunks |
| **P2** mobile premise ("reuses the shared builder") | test + docs rewritten: mobile completes through the server-graded lesson-shell path (empty body); v2 stage contract NOT_APPLICABLE to mobile today; shared stage client pinned only as future-proofing | `apps/mobile/src/__tests__/completion-observation-contract.test.ts` 4/4 |
| **P2** gate seams | per-handler guard scoping (`handlerSegment`), gradebook guard uses the shared `@aivo/security` secret (`matchesInternalServiceToken`, fails closed in production), new `ts_projection` rule (gradebook/web-store writers classified; new writer ⇒ FAIL), stronger structural seams (fold vocabulary, deltas, refusal write-back) | `--self-test` 22/22 (was 16) |
| **P2** evidence hygiene | digests regenerated at the end of this round; NEEDS_HUMAN_DECISION count stated consistently as **three** (2 inventory-classified writers + the mastery-svc projection-sync disposition note); scaffold explainability wording marks the rung change as PROPOSED pending owner adjudication; CONTRACT_VERSION bump stays an orchestratorAction | `artifact-digests.json`; inventory `summary.needsHumanDecisionItems` |

## Status summary

| Acceptance criterion (prompt) | Status | Proof |
|---|---|---|
| Only owning services mutate canonical fields | **PASS** (in-remit writers) / **HOLD** (18 ratcheted out-of-remit sites, 30 code locations) | gate PASS with the ratchet baseline; `test_inbox_realdb.py` (9), `apply-persistence.test.ts` (brain row untouched, `stateSeq` 0), `authored-variant-gate.test.ts`; recommendation deltas now actually land at the owner (lost-update + scale tests) |
| Projections are reproducible and cannot become authority | **PASS** | ledger replay (`baseline`/`before`/`after` on every applied command; out-of-order convergence), canonical-mean precedence (`superseded`), reconciliation report explains projection gaps; fold accepts server-graded evidence only |
| Client cannot set mastery directly | **PASS** | 400 `CLIENT_MASTERY_REJECTED` before any read; **and** client-claimed correctness cannot move mastery: legacy 100/100 and unverifiable `correct:true` ⇒ no fold, no `mastery_after` movement, no projection write, no signal (route tests); server verdict wins on gradable items; refused again at the emitter and at the owner |
| Cross-service direct writes fail architecture tests | **PASS** | `--self-test` 22/22 mutation cases; repo gate PASS; gate node test 4/4; `--strict` exits 1 on the baseline |
| Reconciliation shows no unexplained divergence | **PASS (local, planted)** / **BLOCKED_REAL_ENV (production data)** | `reconcile-mastery-authority.test.mjs` 1/1 (planted divergence detected, no mutation, read-only session); a production run needs a real `DATABASE_URL` |

**Overall: HOLD** — every in-remit criterion is proven with the review's vectors closed; 18 pre-existing competing writers outside CC-08's assigned areas (family-svc, assessment-svc, tutor-svc, apps/web local mirror owned by CC-06, api-client schema + legacy client type) are classified and ratcheted as HOLDs; production reconciliation is BLOCKED_REAL_ENV.

## Commands run (exact) and results — review follow-up round

### brain-svc
```
python -m pytest -q tests/test_inbox_adjudication.py                                     → 14 passed
DATABASE_URL=postgresql://…/aivo_cc08_migrate python -m pytest -q tests/test_inbox_realdb.py → 9 passed (real Postgres, schema 0252)
DATABASE_URL=… python -m pytest -q --ignore=tests/test_cors_policy.py --ignore=tests/test_curriculum_validator.py --ignore=tests/test_llm_gateway.py --ignore=tests/test_llm_gateway_parity.py --ignore=tests/test_planning_summary.py
                                                                                          → 615 passed, 0 failed (5 modules cannot be collected: pre-existing ModuleNotFoundError: litellm)
ruff check src/brain_svc/services/inbox.py src/brain_svc/routes/inbox.py src/brain_svc/main.py tests/test_inbox_adjudication.py tests/test_inbox_realdb.py → All checks passed
ruff format --check src/brain_svc/services/inbox.py src/brain_svc/routes/inbox.py tests/test_inbox_adjudication.py tests/test_inbox_realdb.py → 4 files already formatted
ruff format --check src/brain_svc/main.py                                                 → FAILS (would reformat) — 3 hunks, identical to the base-SHA file's 3 hunks (verified: `git show 1118c73:…main.py | ruff format --diff` → same @@ -41/-73/-165 hunks); CC-08's own line is formatted
python -m mypy                                                                            → Success: no issues found in 51 source files
```

### mastery-svc
```
python -m pytest -q                                                                       → 123 passed
ruff check src/mastery_svc/main.py src/mastery_svc/services/observation_intake.py src/mastery_svc/routes/observations.py src/mastery_svc/models/tables.py tests/test_observation_intake.py → All checks passed
ruff format --check (same 5 files)                                                        → 5 files already formatted
python -m mypy                                                                            → Success: no issues found in 26 source files
```

### learning-svc (`@aivo/learning-svc`, node:test via tsx)
```
npx tsc --noEmit                                                                          → exit 0
NODE_ENV=test INTERNAL_SERVICE_TOKEN=… npx tsx --test src/routes/__tests__/sessions.client-mastery.test.ts tests/completion-rollup.test.ts tests/brain-command-emitter.test.ts tests/mastery-observation-contract.test.ts tests/mastery-signal-emitter.test.ts tests/scaffold-fading.test.ts tests/web-mastery-writer.test.ts
                                                                                          → 67 passed, 0 failed (route suite: 9 cases incl. MALICIOUS CLIENT legacy 100/100, unverifiable correct:true, server-verdict-wins, deny flag)
DATABASE_URL=…/aivo_cc08_migrate INTERNAL_SERVICE_TOKEN=… NODE_ENV=test npx tsx --test tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts
                                                                                          → 345 passed, 0 failed, 0 skipped
```

### recommendation-svc (`@aivo/recommendation-svc`, vitest)
```
npx tsc --noEmit -p tsconfig.json                                                         → exit 0
BRAIN_SVC_URL=http://brain.test.invalid DATABASE_URL=…/aivo_cc08_migrate INTERNAL_SERVICE_TOKEN=… NODE_ENV=test npx vitest run src/__tests__/apply-persistence.test.ts src/__tests__/brain-command-delivery.test.ts → 21 passed
(same env) npx vitest run                                                                 → 21 files, 159 tests passed, 0 failed
```

### contracts (`packages/aivo-intelligence-contracts`) — unchanged this round, re-verified
```
npx tsc -p tsconfig.json → exit 0;  npx vitest run → 15 files, 398 passed;  node scripts/generate-json-schemas.mjs --check → in sync
```

### apps/web + apps/mobile
```
apps/web: npx vitest run src/lib/tutor-stage/__tests__/completionObservation.test.ts     → 6 passed
apps/web: npx tsc --noEmit                                                                → exit 0
apps/web: npx eslint src/lib/api/index.ts src/lib/tutor-stage/useBeatRunner.ts src/lib/tutor-stage/completionObservation.ts src/lib/tutor-stage/__tests__/completionObservation.test.ts → exit 0
apps/mobile: node --experimental-strip-types --test src/__tests__/completion-observation-contract.test.ts → 4 passed
```

### Gates
```
node scripts/check-mastery-write-authority.mjs --self-test                                → self-test: 22/22 mutation cases detected
node scripts/check-mastery-write-authority.mjs                                            → PASS; 30 baseline HOLD sites (18 ratchet entries incl. CC-08-HOLD-API-CLIENT-MASTERY-UPDATES and -LEGACY); findings p0=0
node scripts/check-mastery-write-authority.mjs --strict                                   → exit 1 on the baseline (target state)
node --test scripts/__tests__/check-mastery-write-authority.test.mjs                      → 4 passed, 0 failed
AIVO_CC08_RECONCILE_DATABASE_URL=…/aivo_cc08_reconcile node --test scripts/__tests__/reconcile-mastery-authority.test.mjs → 1 passed
node scripts/check-main-brain-invariants.mjs / check-adaptive-no-bypass.mjs / check-no-placeholder-exports.mjs / check-no-not-wired-exports.mjs / check-prod-gaps.mjs / check-fabricated-reads.mjs / check-persistence-stubs.mjs / ci/check-model-program-truth.mjs → all exit 0
```

### Earlier-round results still valid (files unchanged since): migration 0252 up / idempotent / down / up on `aivo_cc08_migrate`; packages/db schema↔migration parity red only on CC-12's unjournaled `curriculum_content_packs.authority_version_id` (none of 0252's objects flagged); reconciliation sample report (`reconciliation-report.sample.json`).

## PASS / HOLD / BLOCKED_REAL_ENV / NOT_APPLICABLE

- **PASS:** contracts, migration up/idempotent/down/up, brain-svc inbox (pure + real DB, closed fold sources, delta effects, scale-aware nudge, lost-update convergence), mastery-svc intake, learning-svc refusal + server-verified-only derivation + reroute, recommendation-svc delta reroute + owner-verdict write-back, web/mobile contract, gate + self-test + gate test, reconciliation (local, planted).
- **HOLD:** 18 classified competing writers outside assigned areas (`write-authority-inventory.json` `summary.holds`; gate `KNOWN_VIOLATIONS`). Three NEEDS_HUMAN_DECISION items: parent mastery amendments in family-svc (bound like the ±0.1 nudge?), assessment-svc baseline anchor rows into `learner_skill_mastery`, mastery-svc's projection sync staying a direct (mastery_levels-only) write vs. moving behind the brain inbox.
- **HOLD (operator):** `AIVO_MASTERY_MODEL_ENABLED` OFF ⇒ canonical per-skill mastery does not move on completion (projections still move from server-verified evidence; reconciliation shows the gap). `AIVO_LEGACY_COMPLETION_COUNTS` unset ⇒ the deprecated count-only body still completes sessions for XP (never mastery); set `deny` once all stage clients submit v2.
- **HOLD (format, not mine):** `services/brain-svc/src/brain_svc/main.py` fails `ruff format --check` on the same 3 hunks it fails on at base SHA; CC-08's line is formatted.
- **BLOCKED_REAL_ENV:** reconciliation against production/staging data — `DATABASE_URL=<real read-only URL> node scripts/reconcile-mastery-authority.mjs --out reconcile.json --fail-on-unexplained`; end-to-end owner-command delivery between deployed services (needs `BRAIN_SVC_URL` on learning-svc and recommendation-svc; verify `/internal/outbox-backlog` drains, `brain_state_commands` fills, and `appliedReceipt.details.brainEffect` flips to `applied`) — no deployed environment here.
- **NOT_APPLICABLE:** Claude Design; GPU/RunPod; the v2 stage observation contract on mobile (mobile completes through the server-graded lesson-shell path).

## Rollback

1. Revert the listed files (orchestrator commit for CC-08).
2. Database: `psql "$DATABASE_URL" -f packages/db/drizzle/down/0252_mastery_write_authority.down.sql` (drops `brain_state_commands`, `mastery_observation_intake`, `brain_states.state_seq`; touches no learner row). Remove the `0252_mastery_write_authority` journal entry.
3. Pending `owner.command` outbox rows for audience `brain-svc` become unroutable after revert; they dead-letter visibly (never silently applied). Replay is not needed: the reverted code writes the projections directly again. Recommendation receipts carrying `details.brainEffect` are inert JSON.
4. No feature flag is required for rollback (`AIVO_LEGACY_COMPLETION_COUNTS` is additive and defaults to allow); no data was backfilled.

## Operator actions

- Set `BRAIN_SVC_URL` on learning-svc and recommendation-svc (the web configmap already carries `http://brain-svc:3000`). Without it, brain commands stay `pending` (retryable) — visible at `/internal/outbox-backlog`.
- Watch `brain_effect.refused_by_owner` (recommendation-svc error log) and dead-lettered `owner.command` rows: each is an approved effect the owner refused; the receipt carries the closed `reasonCode`.
- Decide the three `NEEDS_HUMAN_DECISION` items; remediate the HOLD writers and delete their `KNOWN_VIOLATIONS` entries (the gate refuses a stale entry, so the ratchet only tightens).
- Run the reconciliation dry-run against real data before enabling `AIVO_MASTERY_MODEL_ENABLED`; set `AIVO_LEGACY_COMPLETION_COUNTS=deny` once no pre-contract sessions remain.
- Run `ruff format services/brain-svc/src/brain_svc/main.py` (pre-existing hunks; outside CC-08's one-line remit).

## Remaining blockers

- Journal entry for 0252 (orchestrator-owned `_journal.json`).
- `packages/api-client/src/learning/schemas.ts` and `packages/api-client/src/learning-svc.ts` still advertise `masteryUpdates` (outside CC-08's areas; ratcheted as `CC-08-HOLD-API-CLIENT-MASTERY-UPDATES` / `-LEGACY`; removal requested in orchestratorActions).
- Environment: `litellm` is not installed (5 brain-svc test modules cannot be collected — pre-existing, unrelated); packages/db parity test red on CC-12's unjournaled column.
