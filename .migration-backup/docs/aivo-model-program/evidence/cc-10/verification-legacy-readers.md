# CC-10 follow-ups — legacy scorecard readers, Drizzle columns, F20, F7, docs — verification

Owner: the CC-10 follow-up implementer (this file). Scope: the reviewed HOLD items of
`verification-gateway-scorecard.md` §7 that fell OUTSIDE the gateway/scorecard mission's
write area — the two legacy `model_scorecards` readers, the Drizzle TS columns for
migration 0249, the F20 two-person rule on `evaluating → qualified`, the F7 serving
tie-break, and the runbook/README bounds + authority documentation. No migration was
added or changed (0249 is unchanged); no orchestrator-owned file was edited.

- Base SHA: `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (branch `claude/implement-prompts-2uba3c`; this work sits on top of `f8569aa`, where the orchestrator committed the CC-10 gateway/scorecard mission and journaled 0249 at idx 249)
- UTC start: 2026-09-02T00:38:10Z (first repo command — the throwaway-database migrations) — UTC end: 2026-09-02T00:56:06Z
- Databases: two THROWAWAY PostgreSQL databases created and migrated through the packages/db journal (`DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/<db> pnpm --filter @aivo/db run db:migrate`): `aivo_cc10_readers` (Drizzle parity + recommendation-svc), `aivo_cc10_f20` (model-serving-svc). Both left in place for the certifier; drop with `DROP DATABASE`.
- Environment truth: no GPU / RunPod / registry / cluster — nothing here needs them; every gate below is a local, real command.

## 1. What changed (and why each is exact, not approximate)

| item | change | where |
|---|---|---|
| Drizzle TS columns for 0249 | `modelScorecards` gains `dataOrigin`, `scorecardId`, `scorecardDigest` (char 71), `datasetManifestDigests` (jsonb), `evalSuiteVersion`, `evalSuiteDigest` (char 71), `receiptDigest` (char 71), `codeSha` (char 40), `runtimeImageDigest` (char 71), `verificationState` (varchar 20, NOT NULL, default `unverified_legacy`), `verifiedAt`, `verifiedBy` — names/types/defaults copied from `drizzle/0249_model_scorecards_data_origin.sql`; the two 0249 indexes are declared too (`idx_model_scorecards_verification`, partial unique `model_scorecards_scorecard_id_stage_uq`); vocab constants `MODEL_SCORECARD_VERIFICATION_STATES` / `MODEL_SCORECARD_DATA_ORIGINS` mirror the CHECKs. Existing exports untouched. | `packages/db/src/schema/main-brain.ts:368` (vocab), `:423` (`verificationState`) |
| mastery-svc DKT reader | `verify_scorecard` SQL is now exactly the §7 statement: `… AND artifact_digest = :digest AND verification_state = 'verified' AND data_origin = 'real' ORDER BY created_at DESC LIMIT 1`. The reader is stage-agnostic, so the 0249 traffic CHECK never protected it — the predicate does. Docstring and refusal log line say so. | `services/mastery-svc/src/mastery_svc/services/dkt.py:154` |
| recommendation-svc monitor-agent reader | `agentScorecardPassed` adds `eq(modelScorecards.verificationState, "verified")`, `eq(modelScorecards.dataOrigin, "real")` to the `and(...)`. | `services/recommendation-svc/src/services/monitor-agent.ts:300` |
| F20 — two-person rule on qualification | `transition_campaign` SELECT also fetches `approved_by`; `evaluating → qualified` refuses `two-person-rule:qualifier-must-differ-from-author-and-approver` when the actor is the author OR the training approver, and fails closed with `two-person-rule:campaign-approver-unrecorded` if a campaign reached `evaluating` with no recorded approver (impossible through the closed map; possible only for a row written outside the route). The authority docstring that previously said "no approver-must-differ guarantee is claimed" now states the rule. | `services/model-serving-svc/src/model_serving_svc/routes/model_program.py:1168` (SELECT), `:1199` (rule); `scorecard_authority.py` docstring |
| F7 — serving tie-break | ONE clause `TRAFFIC_BINDING_ORDER_SQL = " ORDER BY b.activated_at DESC, CASE b.stage WHEN 'production' THEN 0 ELSE 1 END"` in `scorecard_authority.py`, consumed by BOTH `TRAFFIC_BINDING_SQL` readers: invoke's lookup (hoisted to the module constant `TRAFFIC_LOOKUP_SQL`, `+ " LIMIT 1"`) and readiness's `ACTIVE_TRAFFIC_SQL` (first row per model = the binding invoke serves). Applied because both readers share the helper and every existing test stayed green (156/156 DB-backed). | `scorecard_authority.py:462`, `routes/invoke.py:213`, `routes/readiness.py:58` |
| Docs | Runbook §6.1 (bounds/env table with code defaults AND ceilings — every number copied from `request_controls.TenantLimits` / `LIMIT_CEILINGS` / `admission.DEFAULT_*`), §6.2 (token bound = UTF-8 bytes of EVERY forwarded string incl. `data:` URLs; media/schema keys recognised on the body's own keys only), §6.3 (the ONE promotion authority, `verification_state` semantics, reader rule, refusal codes, F7, 0249 rollback). README: gateway bounds, the `scorecardDocument` registration contract with response fields and refusal codes, readiness `activeTraffic.scorecardAuthority`, the reader rule, the tie-break. Every function/constant/env name cited was grepped in the code before writing. | `docs/aivo-model-program/INFERENCE_SECURITY_RUNBOOK.md:80`, `:153`; `services/model-serving-svc/README.md:33` |

## 2. Findings

| id | finding | severity | evidence | resolution |
|---|---|---|---|---|
| L1 | Drizzle `modelScorecards` lacked every 0249 column → any Drizzle insert/unprojected select of the table would have been schema-blind to `verification_state` (and the parity test would drift once anyone mapped it by hand) | P2 (from the CC-10 review) | `packages/db/src/schema/main-brain.ts` before this change | columns added exactly as 0249 defines them; `schema-migration-parity.test.ts` PASS against the migrated `aivo_cc10_readers` |
| L2 | mastery-svc `verify_scorecard` accepted ANY passed row for the loaded (version, digest) — including every backfilled `unverified_legacy` row — and the reader is stage-agnostic, so the 0249 traffic CHECK never covered it | P1 (gap `P1-SCORECARD-TABLE-NO-ORIGIN`) | `dkt.py` before: `SELECT passed … ORDER BY created_at DESC LIMIT 1` | predicate added; 7 new DB-less tests (`test_dkt_scorecard_gate.py:178` ff.) prove `unverified_legacy`, the column DEFAULT, `synthetic` / `mixed` / NULL origin are refused and that a newer legacy row neither counts nor masks the verified verdict |
| L3 | recommendation-svc `agentScorecardPassed` accepted any passed production row | P1 (same gap) | `monitor-agent.ts` before | predicate added; a DB-less test renders the Drizzle predicate through `PgDialect` and pins the six column comparisons + parameters; a Postgres test (`monitor-agent.test.ts:295`) proves an `unverified_legacy` passed production row (written inside a transaction that lifts the NOT VALID CHECK, then rolled back — DDL is transactional) and verified `synthetic`/`mixed` rows do NOT count while the authority's verified real row does, and that the database itself refuses a NEW legacy traffic row (`model_scorecards_traffic_verified_real_ck`) |
| L4 | `evaluating → qualified` carried no approver-must-differ check (F20) — the author or the training approver could qualify their own campaign | P2 (review of r2) | `routes/model_program.py` before | rule added with fail-closed missing-approver branch; `test_model_program_api.py:671` (author and approver both 409, status stays `evaluating`, the third person succeeds, the audit trail names only that person) and the e2e (`test_e2e_model_program.py:473`) |
| L5 | canary/production activated at the same instant tied arbitrarily (F7) | P3 | `invoke.py` / `readiness.py` before: `ORDER BY activated_at DESC` alone | shared clause; `test_readiness.py:285` (canary written FIRST at the same instant; readiness AND `_lookup_traffic_binding` both name production), `test_scorecard_authority.py:1456` (both readers end with the one clause) |
| L6 | runbook §6 and README described none of the CC-10 bounds, env names, token-bound semantics, the registration contract or `verification_state` | P3 (docs) | §7 HOLD row | written from code; no invented numbers |
| N1 | `dkt.py` was unformatted at the base SHA (`ruff format --check` failed before this change); touched-file rule → the whole file is now formatted (5 cosmetic hunks: a blank line after the module docstring / try-import, three line reflows) — no semantic change | note | `git diff services/mastery-svc/src/mastery_svc/services/dkt.py` | formatted; `ruff format --check` PASS |
| N2 | `packages/db` whole-package vitest: `src/__tests__/binding-invariants.db.test.ts` fails 2/53 — `journal entry … exactly idx 246 / tag 0248` (the orchestrator journaled 0248 at idx 248) and `down migration … keeps the exceptions ledger` (F17 in the CC-10 report). CC-09's file; it imports only fs/path/postgres, not the schema — unrelated to this change and not touched | pre-existing (CC-09) | `cd packages/db && npx vitest run` → 2 failed / 89 passed / 20 skipped | report to the CC-09 owner (also listed in orchestratorActions) |
| N3 | model-serving-svc still has 10 pre-existing unformatted files (F16); none touched here — every file this change touched passes `ruff format --check` individually | pre-existing | `ruff format --check src tests` → "10 files would be reformatted" | not in scope |

## 3. Acceptance criteria mapping

| criterion | status | proof |
|---|---|---|
| main-brain.ts: add the 0249 columns exactly as the migration defines them, keep existing exports; `tsc --noEmit` + parity test | PASS | `cd packages/db && npx tsc --noEmit` exit 0; `AIVO_TEST_DATABASE_URL=…/aivo_cc10_readers npx vitest run src/__tests__/schema-migration-parity.test.ts` 1 passed; `npx tsx scripts/check-schema-drift.ts` OK (642 pgTable) |
| dkt.py verify_scorecard requires `verification_state = 'verified' AND data_origin = 'real'`; a test proves an unverified_legacy or synthetic row is refused (DB-less) | PASS | `tests/test_dkt_scorecard_gate.py` 11 passed (7 new, SQLite in-memory ledger with the 0249 columns + default); `python -m pytest -q` 131 passed; `ruff check .` clean; `python -m mypy` clean (26 files) |
| monitor-agent.ts agentScorecardPassed adds the two `eq(...)`; a test proves an unverified_legacy passed row does not count | PASS | `npx tsc --noEmit -p tsconfig.json` exit 0; `npx vitest run src/__tests__/monitor-agent.test.ts`: 10 passed + 2 DB-gated skipped without a DB, 12 passed with `DATABASE_URL=…/aivo_cc10_readers`; whole package without DB 129 passed / 33 skipped |
| model_program.py transition_campaign: actor of evaluating→qualified differs from created_by and approved_by; test in test_model_program_api.py (DB-backed) + no-DB suite | PASS | `DATABASE_URL=…/aivo_cc10_f20 python -m pytest -q tests/test_model_program_api.py` 11 passed; DB-backed suite (readiness + authority + gateway + e2e) 156 passed; `env -u DATABASE_URL python -m pytest -q` 573 passed / 105 skipped; `ruff check src tests` clean; `python -m mypy` clean (24 files) |
| Docs: runbook §6 + README carry the bounds/env table, token-bound semantics, media/schema key rule, AIVO_GATEWAY_* names from code, the promotion authority and `verification_state` semantics; no invented numbers | PASS | §1 table row "Docs"; every default/ceiling traced to `request_controls.py:69-103,455-470`, `admission.py:68-75`, env names to `request_controls.LIMIT_ENV_FIELDS` / `admission.*_ENV` |
| F7 tie-break applied ONLY if both readers share one helper and existing tests stay green | PASS (applied) | one clause, two consumers; 156/156 DB-backed + 573/573 no-DB green; new tests above |

## 4. Tests and gates run (exact commands; counts are the runner's own)

| command | passed | failed | skipped | notes |
|---|---|---|---|---|
| `cd packages/db && npx tsc --noEmit` | exit 0 | 0 | — | Drizzle types |
| `cd packages/db && AIVO_TEST_DATABASE_URL=postgres://…/aivo_cc10_readers npx vitest run src/__tests__/schema-migration-parity.test.ts` | 1 | 0 | 0 | every mapped column exists after the full journal |
| `cd packages/db && npx tsx scripts/check-schema-drift.ts` | OK | 0 | — | 642 pgTable() all have CREATE TABLE |
| `cd packages/db && npx vitest run` (no DB) | 89 | 2 | 20 | the 2 failures are N2 (CC-09 file, pre-existing) |
| `pnpm --filter @aivo/db build` | ok | — | — | dist (git-ignored) rebuilt so services see the columns |
| `cd services/mastery-svc && python -m pytest -q tests/test_dkt_scorecard_gate.py` | 11 | 0 | 0 | 381 s under load (torch training per test) |
| `cd services/mastery-svc && python -m pytest -q` | 131 | 0 | 0 | |
| `cd services/mastery-svc && ruff check .` / `ruff format --check src/mastery_svc/services/dkt.py tests/test_dkt_scorecard_gate.py` / `python -m mypy` | pass / pass / 26 files clean | 0 | — | |
| `cd services/recommendation-svc && npx tsc --noEmit -p tsconfig.json` | exit 0 | 0 | — | |
| `cd services/recommendation-svc && env -u DATABASE_URL npx vitest run src/__tests__/monitor-agent.test.ts` | 10 | 0 | 2 | the 2 skips are the Postgres describe |
| `cd services/recommendation-svc && DATABASE_URL=postgres://…/aivo_cc10_readers npx vitest run src/__tests__/monitor-agent.test.ts` | 12 | 0 | 0 | legacy/synthetic/mixed refused, verified real counts, DB CHECK refuses new legacy traffic rows |
| `cd services/recommendation-svc && env -u DATABASE_URL npx vitest run` | 129 | 0 | 33 | 19 files passed, 2 DB-gated files skipped |
| `cd services/model-serving-svc && DATABASE_URL=postgres://…/aivo_cc10_f20 python -m pytest -q tests/test_model_program_api.py` | 11 | 0 | 0 | F20 |
| `cd services/model-serving-svc && DATABASE_URL=… python -m pytest -q tests/test_readiness.py tests/test_scorecard_authority.py tests/test_gateway.py tests/test_e2e_model_program.py` | 156 | 0 | 0 | 153 s; tie-break + authority + e2e with the third-person qualifier |
| `cd services/model-serving-svc && env -u DATABASE_URL python -m pytest -q` | 573 | 0 | 105 | skips are the DB-gated suites |
| `cd services/model-serving-svc && ruff check src tests` / `python -m mypy` | pass / 24 files clean | 0 | — | `ruff format --check` passes on every touched file; 10 pre-existing unformatted files remain (N3) |
| `git diff --check` over every changed file | clean | — | — | |

## 5. Migrations / config / operator actions

None. Migration 0249 is unchanged; no new env variable; no journal entry. The Drizzle change is type-level (dist rebuilt locally; CI's turbo `^build` does the same). Throwaway databases `aivo_cc10_readers` and `aivo_cc10_f20` may be dropped after certification.

## 6. orchestratorActions

1. `docs/aivo-model-program/REDTEAM_GAP_LEDGER.json` — gap `P1-SCORECARD-TABLE-NO-ORIGIN` may now move from HOLD to **PASS**: the Drizzle columns and BOTH legacy readers landed with tests (this file §3–4); snippet in the final report.
2. `docs/aivo-model-program/evidence/index.json` — append `docs/aivo-model-program/evidence/cc-10/verification-legacy-readers.md` and `artifact-digests-legacy-readers.json` to the CC-10 entry; drop "legacy readers…" and "Drizzle TS columns…" from its `holds`; add "two-person rule on evaluating->qualified — landed (F20)".
3. CC-09 owner (not this change): `packages/db/src/__tests__/binding-invariants.db.test.ts` expects journal idx 246 for 0248 (journaled at 248) and the 0248 down file to keep the exceptions ledger — 2 pre-existing failures (N2).

## 7. Remaining HOLD / BLOCKED_REAL_ENV (unchanged from the gateway report; not in this scope)

- BLOCKED_REAL_ENV — measured GPU OOM under overload (no GPU); operator command in `verification-gateway-scorecard.md` §7.
- HOLD — per-tenant sub-boundary at the gateway needs a verified tenant claim in the workload assertion (workload-identity / ai-svc owners).
- HOLD (CC-09) — 0248 down migration must drop `model_binding_invariant_exceptions`; the two N2 test failures.
- HOLD — `egress.py` docstring; ten pre-existing unformatted model-serving-svc files (F16).

## 8. Rollback

Application only (no data change): revert the 15 modified files to `f8569aa` — `packages/db/src/schema/main-brain.ts`, `services/mastery-svc/src/mastery_svc/services/dkt.py`, `services/mastery-svc/tests/test_dkt_scorecard_gate.py`, `services/recommendation-svc/src/services/monitor-agent.ts`, `services/recommendation-svc/src/__tests__/monitor-agent.test.ts`, `services/model-serving-svc/src/model_serving_svc/{routes/model_program.py,routes/invoke.py,routes/readiness.py,scorecard_authority.py}`, `services/model-serving-svc/tests/{test_model_program_api.py,test_e2e_model_program.py,test_readiness.py,test_scorecard_authority.py}`, `services/model-serving-svc/README.md`, `docs/aivo-model-program/INFERENCE_SECURITY_RUNBOOK.md` — and delete this file plus `artifact-digests-legacy-readers.json`; then `pnpm --filter @aivo/db build`. Reverting the readers re-opens gap `P1-SCORECARD-TABLE-NO-ORIGIN` (they would accept `unverified_legacy` rows again) and reverting F20 lets the approver qualify their own campaign; reverting F7 restores the arbitrary same-instant tie. Migration 0249 needs no action.

## 9. Evidence paths and digests

`docs/aivo-model-program/evidence/cc-10/artifact-digests-legacy-readers.json` — sha256 over every file this change modified or created (this document included). No secrets, credentials, IPs, endpoints, learner data or holdout answers appear in this bundle (the only host named is the local loopback of the throwaway PostgreSQL).
