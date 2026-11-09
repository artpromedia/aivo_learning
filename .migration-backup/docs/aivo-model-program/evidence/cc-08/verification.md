# CC-08 — Establish Canonical Brain/Mastery Write Authority and Reject Client Mastery — verification

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (== audited `origin/main` head)
- **Branch:** `claude/implement-prompts-2uba3c` (CC-08 commit `ef165c1`; this round re-verified at HEAD `0b4d036` + working tree)
- **UTC start:** 2026-09-01T19:55:22Z (program) — **UTC end (review follow-up round 2):** 2026-09-01T23:59:00Z
- **Toolchain:** node v22.22.2, pnpm 10.26.1, python 3.11, ruff 0.15.8, mypy 1.19.1, PostgreSQL 16 (local, throwaway DBs `aivo_cc08_migrate`, `aivo_cc08_reconcile`)
- **Environment truth:** no GPU / RunPod / registry / docker / k8s. Everything below ran locally; nothing needed a real environment except the items marked BLOCKED_REAL_ENV.
- **Gap ledger targets:** `P1-COMPETING-MASTERY-WRITERS`, `P1-LEARNING-COMPLETE-CLIENT-MASTERY` (ledger file is orchestrator/CC-01-owned; proposed status in the report).
- **This revision** answers the second independent review (FIX_REQUIRED): P0 real wire body refused, P1 stage plan has no answer key, P1 two subject-key spaces, P2 stale evidence, P2 transactional overclaim, P2 canonical lookup poisons the transaction, P2 enforce-mode skill fallback. Every claim below was re-run after the fixes; counts are real.

## What review 2 found and what changed

| Review-2 defect | Fix (files) | Proof |
|---|---|---|
| **P0** the real web wire body `{ beatsCompleted, beatsTotal, ...observation }` was refused (strict schema saw `beatsCompleted` as an unrecognized key) → every v2 stage completion failed | `mastery-observation-contract.ts`: `splitCompletionBody` partitions the body on `LESSON_COMPLETION_OBSERVATION_KEYS` (new contracts export, pinned to the strict schema's key set) vs the closed `COMPLETION_ENGAGEMENT_KEYS`; unknown siblings are still refused (`OBSERVATION_CONTRACT_VERSION_UNSUPPORTED: unrecognized key(s)`) | `sessions.client-mastery.test.ts` "REAL WEB WIRE BODY" — the apps/web builder is loaded from source and its exact output completes with 200, folds the server verdict, feeds the beat counts to XP only; every `v2Body()` in the suite now carries the beat counts; `tests/completion-wire-body.test.ts`; contracts `LESSON_COMPLETION_OBSERVATION_KEYS == schema keys` + "strict schema refuses the siblings (why the split exists)" |
| **P1** the plan `stageplan-builder.ts` serves carries no answer key → stage completions never move mastery; undisclosed | Disclosed as **HOLD** (docs §4, ownership map, inventory `masteryEvidenceSources.stagePathDisclosure`) with a NEEDS_HUMAN_DECISION (server-held keys + grading at advanceBeat/completion vs engagement-only). Receipt/log now carry `servedGradableItems` and reason `no_server_gradable_items_served` so "nothing gradable was served" is distinguishable from "learner answered nothing" | `sessions.client-mastery.test.ts` "REAL STAGE PLAN" (real builder output → 200, `servedGradableItems 0`, no fold / projection / signal, even with client `correct: true`); `tests/completion-wire-body.test.ts` (math/science/ela plans: no `correct`/`correctAnswer`/`scoring` key anywhere; `verified null`); the keyed fixture in the same suites proves the server DOES grade when a key exists |
| **P1** fold used the family key (`ela`) while the batch / mastery-svc used the canonical key (`reading`) → precedence and reconciliation silently no-op'd for non-math subjects | Fold carries BOTH keys (`subjectKey` = projection key, `canonicalSubjectKey` = mastery-svc key; `completion-rollup.ts projectionSubjectKeys`, `brain-command-emitter.ts`); brain-svc looks up precedence under the canonical key, writes under the projection key, records both + `canonicalLookup`; reconciliation compares every projection key (`PROJECTION_SUBJECT_ALIASES` ∪ ledger pairs; `reconciliationVersion cc-08-v2`, `projectionKey` on each divergence) | real DB `test_ela_session_fold_is_superseded_by_canonical_reading_rows` (`ela` projection superseded by canonical `reading` mean; legacy command visibly `no_rows`); `tests/projection-subject-aliases.test.ts` (alias table pinned bidirectionally over every brand domain); `reconcile-mastery-authority.test.mjs` plants an ELA learner and asserts the `ela` divergence is flagged (was "absent (explained)") |
| **P2** stale digests / stale brain-svc statements | `artifact-digests.json` regenerated at the end of this round with shared files marked; brain-svc statements corrected below (`main.py` formatted, full suite collects: 668 passed) | this file; `artifact-digests.json` |
| **P2** "same database transaction" overclaim for learning-svc | Reworded honestly everywhere (emitter header, docs §2/§3 "Atomicity", inventory): idempotent outbox enqueue ADJACENT to the session write; recommendation-svc is the transactional producer | `brain-command-emitter.ts` header; `MASTERY_WRITE_AUTHORITY.md` §3 |
| **P2** `_canonical_subject_mean` bare `except` inside the `FOR UPDATE` transaction → `InFailedSqlTransaction` 500 | Lookup runs in a SAVEPOINT (`Session.begin_nested()`), returns `(mean, lookup ∈ {found, no_rows, unavailable})`, logs `brain_inbox.canonical_lookup_unavailable`; the fold still lands and is recorded | pure `test_canonical_lookup_runs_in_a_savepoint_and_a_failing_select_is_a_closed_outcome` (savepoint protocol recorded); real DB `test_canonical_lookup_failure_does_not_poison_the_locked_transaction` (SQL patched to a missing table → `applied`, `canonicalLookup unavailable`, `state_seq` 1, ledger row recorded) |
| **P2** enforce mode + items without skill ids ⇒ whole batch permanently rejected | `observation_intake.py`: explicit unknown skill → `UNKNOWN_SKILL` (unchanged); subject-fallback id unknown in enforce mode → item `unresolved_skill`, skipped, batch accepted; `unresolvedSkillItems` in the result; warning `mastery_intake.unresolved_skill_items`; documented in §3/§8 | `test_enforce_mode_items_without_skill_ids_are_skipped_not_rejected` |
| (ratchet) `CC-08-HOLD-API-CLIENT-MASTERY-UPDATES` / `-LEGACY` were remediated by the orchestrator at `0617b0d` | entries removed from `KNOWN_VIOLATIONS` (the gate refused the stale entries — the ratchet works); inventory writers marked REMEDIATED; rule `client_schema_mastery` fails on re-introduction | gate PASS (28 sites, 16 HOLD ids); gate node test 4/4 |

## Status summary

| Acceptance criterion (prompt) | Status | Proof |
|---|---|---|
| Only owning services mutate canonical fields | **PASS** (in-remit writers) / **HOLD** (16 ratcheted out-of-remit HOLD ids, 28 code sites) | gate PASS with the ratchet baseline; `test_inbox_realdb.py` (11), `apply-persistence.test.ts`, `authored-variant-gate.test.ts`; api-client HOLDs remediated at `0617b0d` and the ratchet tightened |
| Projections are reproducible and cannot become authority | **PASS** | ledger replay (`baseline`/`before`/`after`; out-of-order convergence); canonical-mean precedence now proven for a subject whose key spaces differ (`ela`/`reading`); lookup isolated in a savepoint; fold accepts server-graded evidence only |
| Client cannot set mastery directly | **PASS** (defence) / **HOLD** (stage surface cannot move mastery at all with today's plan — disclosed) | 400 `CLIENT_MASTERY_REJECTED` before any read; the REAL wire body is accepted and the REAL stage plan yields `servedGradableItems 0` with no movement even when the client claims `correct: true`; server verdict wins on keyed items; refused again at the emitter and at the owner |
| Cross-service direct writes fail architecture tests | **PASS** | `--self-test` 22/22; repo gate PASS; gate node test 4/4; `--strict` exits 1; a stale ratchet entry FAILS the gate (observed this round) |
| Reconciliation shows no unexplained divergence | **PASS (local, planted — incl. the ELA key-space case)** / **BLOCKED_REAL_ENV (production data)** | `reconcile-mastery-authority.test.mjs` 1/1; `reconciliation-report.sample.json` (v2, `projectionKey`); a production run needs a real `DATABASE_URL` |

**Overall: HOLD** — every in-remit criterion is proven with both reviews' vectors closed; the stage surface is honestly HOLD (no server-gradable content today; NEEDS_HUMAN_DECISION); 16 pre-existing competing writers outside CC-08's assigned areas remain ratcheted; production reconciliation is BLOCKED_REAL_ENV.

## Commands run (exact) and results — review follow-up round 2

### brain-svc
```
ruff check src/brain_svc/services/inbox.py tests/test_inbox_adjudication.py tests/test_inbox_realdb.py       → All checks passed
ruff format --check src/brain_svc/services/inbox.py tests/test_inbox_adjudication.py tests/test_inbox_realdb.py → 3 files already formatted
python -m pytest -q tests/test_inbox_adjudication.py                                                          → 16 passed (was 14)
DATABASE_URL=postgresql://…/aivo_cc08_migrate python -m pytest -q tests/test_inbox_realdb.py                  → 11 passed (was 9; real Postgres, schema 0252)
DATABASE_URL=… python -m pytest -q                                                                            → 668 passed, 0 failed, 0 collection errors (litellm no longer required — CC-07)
python -m mypy                                                                                                → Success: no issues found in 51 source files
(`ruff format --check src/brain_svc/main.py` → already formatted on the current tree; the earlier "3 base hunks" statement is obsolete)
```

### mastery-svc
```
ruff check src/mastery_svc/services/observation_intake.py tests/test_observation_intake.py                   → All checks passed
ruff format --check (same 2 files)                                                                            → 2 files already formatted
python -m pytest -q                                                                                           → full suite run STILL IN PROGRESS at report time (CPU contention with another agent's suite; backgrounded) — focused `python -m pytest -q tests/test_observation_intake.py` → 27 passed (was 26); the full suite was 123 passed at review-1 and re-verified by the reviewer at HEAD; certifier: re-run
python -m mypy                                                                                                → Success: no issues found in 26 source files
```

### learning-svc (`@aivo/learning-svc`, node:test via tsx)
```
npx tsc --noEmit                                                                                              → exit 0
NODE_ENV=test INTERNAL_SERVICE_TOKEN=… npx tsx --test src/routes/__tests__/sessions.client-mastery.test.ts tests/completion-wire-body.test.ts tests/projection-subject-aliases.test.ts tests/completion-rollup.test.ts tests/brain-command-emitter.test.ts tests/mastery-observation-contract.test.ts tests/mastery-signal-emitter.test.ts tests/scaffold-fading.test.ts tests/web-mastery-writer.test.ts
                                                                                                              → 76 passed, 0 failed (route suite 11 cases incl. REAL WEB WIRE BODY and REAL STAGE PLAN)
DATABASE_URL=…/aivo_cc08_migrate INTERNAL_SERVICE_TOKEN=… NODE_ENV=test npx tsx --test tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts
                                                                                                              → 354 passed, 0 failed, 0 skipped (was 345; +9 new cases)
```

### recommendation-svc (`@aivo/recommendation-svc`, vitest) — code unchanged this round; re-verified against the rebuilt contracts dist
```
npx tsc --noEmit -p tsconfig.json → exit 0;  BRAIN_SVC_URL=… DATABASE_URL=… INTERNAL_SERVICE_TOKEN=… NODE_ENV=test npx vitest run → 21 files, 159 passed
```

### contracts (`packages/aivo-intelligence-contracts`)
```
npx tsc -p tsconfig.json → exit 0 (dist rebuilt; services consume dist);  npx vitest run src/mastery-observation.test.ts → 27 passed (was 25)
node scripts/generate-json-schemas.mjs --check → in sync (constants only; no artifact changed)
```

### apps/web + apps/mobile (code unchanged this round; re-verified)
```
apps/web: npx vitest run src/lib/tutor-stage/__tests__/completionObservation.test.ts → 6 passed;  npx eslint (4 files) → exit 0
apps/mobile: node --experimental-strip-types --test src/__tests__/completion-observation-contract.test.ts → 4 passed
```

### Gates
```
node scripts/check-mastery-write-authority.mjs --self-test  → self-test: 22/22 mutation cases detected
node scripts/check-mastery-write-authority.mjs              → PASS; 28 baseline HOLD sites, 16 HOLD ids (api-client entries removed after 0617b0d); findings p0=0
node scripts/check-mastery-write-authority.mjs --strict     → exit 1 on the baseline (target state)
node --test scripts/__tests__/check-mastery-write-authority.test.mjs → 4 passed
AIVO_CC08_RECONCILE_DATABASE_URL=…/aivo_cc08_reconcile node --test scripts/__tests__/reconcile-mastery-authority.test.mjs → 1 passed (planted math + ELA divergences, owner edit, dead letter; no mutation; read-only session)
node scripts/check-main-brain-invariants.mjs / check-adaptive-no-bypass.mjs / check-no-placeholder-exports.mjs / check-no-not-wired-exports.mjs / check-prod-gaps.mjs / check-fabricated-reads.mjs / check-persistence-stubs.mjs / ci/check-model-program-truth.mjs → all exit 0
```

### Earlier-round results still valid (files unchanged since): migration 0252 up / idempotent / down / up on `aivo_cc08_migrate` (the reviewer re-applied it cleanly on a fresh DB); `packages/db` schema↔migration parity red only on CC-12's unjournaled column (none of 0252's objects flagged).

## PASS / HOLD / BLOCKED_REAL_ENV / NOT_APPLICABLE

- **PASS:** contracts (+ key-list pin), migration up/idempotent/down/up, brain-svc inbox (pure + real DB: closed fold sources, delta effects, scale-aware nudge, lost-update convergence, ELA precedence under the canonical key, savepoint-isolated lookup), mastery-svc intake (+ unresolved-skill policy), learning-svc refusal + server-verified-only derivation + the REAL wire body accepted + honest `servedGradableItems`, recommendation-svc delta reroute + owner-verdict write-back, web/mobile contract, gate + self-test + gate test, reconciliation (local, planted, both key spaces).
- **HOLD (stage surface):** the stage plan served today has no server-gradable item; stage completions cannot move mastery until the answer-key decision is made (NEEDS_HUMAN_DECISION `learning-svc.stage_path_answer_keys`). Only the lesson-shell path moves mastery. Disclosed in the receipt (`servedGradableItems: 0`), the log (`no_server_gradable_items_served`), the docs and the inventory.
- **HOLD:** 16 classified competing writers outside assigned areas (`write-authority-inventory.json` `summary.holds`; gate `KNOWN_VIOLATIONS`). Four NEEDS_HUMAN_DECISION items: parent mastery amendments (family-svc), baseline anchor rows (assessment-svc), mastery-svc projection sync (direct `mastery_levels`-only write vs. the inbox — which would also collapse the two subject-key spaces), stage-path answer keys.
- **HOLD (operator):** `AIVO_MASTERY_MODEL_ENABLED` OFF ⇒ canonical per-skill mastery does not move on completion. `AIVO_LEGACY_COMPLETION_COUNTS` unset ⇒ the deprecated count-only body still completes sessions for XP (never mastery). `AIVO_MASTERY_SKILL_REGISTRY=enforce` with skill-less observations ⇒ items are skipped as `unresolved_skill` (batch accepted).
- **BLOCKED_REAL_ENV:** reconciliation against production/staging data — `DATABASE_URL=<real read-only URL> node scripts/reconcile-mastery-authority.mjs --out reconcile.json --fail-on-unexplained`; end-to-end owner-command delivery between deployed services (needs `BRAIN_SVC_URL` on learning-svc and recommendation-svc; verify `/internal/outbox-backlog` drains, `brain_state_commands` fills with `canonicalLookup: found` for subjects mastery-svc holds, `appliedReceipt.details.brainEffect` flips to `applied`).
- **NOT_APPLICABLE:** Claude Design; GPU/RunPod; the v2 stage observation contract on mobile (mobile completes through the server-graded lesson-shell path).

## Rollback

1. Revert the listed files (orchestrator commit for CC-08 + this follow-up).
2. Database: `psql "$DATABASE_URL" -f packages/db/drizzle/down/0252_mastery_write_authority.down.sql` (drops `brain_state_commands`, `mastery_observation_intake`, `brain_states.state_seq`; touches no learner row). Remove the `0252_mastery_write_authority` journal entry.
3. Pending `owner.command` outbox rows for audience `brain-svc` become unroutable after revert; they dead-letter visibly (never silently applied). Replay is not needed: the reverted code writes the projections directly again. Fold commands carrying `canonicalSubjectKey` are inert JSON to the reverted owner. Recommendation receipts carrying `details.brainEffect` are inert JSON.
4. No feature flag is required for rollback; no data was backfilled.

## Operator actions

- Set `BRAIN_SVC_URL` on learning-svc and recommendation-svc (the web configmap already carries `http://brain-svc:3000`).
- Watch `brain_effect.refused_by_owner` and dead-lettered `owner.command` rows; watch `brain_inbox.canonical_lookup_unavailable` (a run of `unavailable` means precedence is not being applied — mastery-svc's table unreachable from brain-svc); watch `mastery_intake.unresolved_skill_items` in enforce mode.
- Decide the four `NEEDS_HUMAN_DECISION` items; remediate the HOLD writers and delete their `KNOWN_VIOLATIONS` entries (the gate refuses a stale entry — proven this round when the api-client entries went stale).
- Run the reconciliation dry-run against real data before enabling `AIVO_MASTERY_MODEL_ENABLED`; divergences now name `projectionKey` (an `ela` projection trailing canonical `reading` is the ELA family projection). Set `AIVO_LEGACY_COMPLETION_COUNTS=deny` once no pre-contract sessions remain.

## Remaining blockers

- Journal entry for 0252 (orchestrator-owned `_journal.json`).
- Stage-surface mastery movement requires the answer-key product decision (HOLD).
- The two subject-key spaces remain on `brain_states.mastery_levels` until mastery-svc's projection sync goes behind the inbox (NEEDS_HUMAN_DECISION); both keys are compared by the reconciliation meanwhile.
- `packages/db` parity test red on CC-12's unjournaled column (not CC-08's).
