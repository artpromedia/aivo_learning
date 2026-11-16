# Assessments and baseline: verification notes

Candidate: main 21dc22a5e (differs from f4b777749 only in e2e/tests/staging/parent-write-journeys.spec.ts).
Checkout while I worked: 12ea50b92, later b3d5f5d2f (docs and CI-diagnose commits only; `git diff 21dc22a5e HEAD` touches no file under services/, packages/, apps/).
All paths below are under /home/user/AIVO-LEARNING-ENTERPRISE-READY unless they start with `N/`.
N = /tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/656198f5-6182-5a15-bd87-48c5c3e39aeb/scratchpad/journey-check/assessment

Verdict: BROKEN at one step on the deployed staging environment (baseline finalize), passing on any database built by the Drizzle migrations.

## Staging finalize failure

### What fails
`finalizeBaselineSession` (services/assessment-svc/src/services/baseline-finalizer.ts:478) answers kind "failed" at stage `mastery_seed`:
the insert at baseline-finalizer.ts:964-990 into `learner_skill_mastery` names only learner_id, tenant_id, skill_id, subject, p_mastery, theta, p_init, n_obs, model_version, updated_at. Drizzle sends `default` for every other column (id, created_at, last_trend, recent_p, ...). On a table without server defaults Postgres stores NULL and refuses the row: `23502 null value in column "id" of relation "learner_skill_mastery"`.

### Why staging has such a table
- packages/db/drizzle/0123_learner_skill_mastery.sql creates the table with `CREATE TABLE IF NOT EXISTS` and server defaults (`id uuid DEFAULT gen_random_uuid()`, `created_at DEFAULT now()`, `last_trend DEFAULT 'stable'`, `recent_p DEFAULT '[]'`, ...).
- services/mastery-svc/src/mastery_svc/main.py:39 runs `Base.metadata.create_all(bind=engine, checkfirst=True, tables=_startup_tables())` at every start. Its model (services/mastery-svc/src/mastery_svc/models/tables.py:31-68) has Python-side defaults only: `grep -c server_default` on that file is 0, and its columns are `String` (varchar), not uuid.
- If mastery-svc starts against a database that does not have the table yet, it creates the ORM shape; 0123 then does nothing. The coordinator's staging read (commit 0f81b611e message) reports exactly that shape on staging: varchar columns, a second learner_id index, no default on created_at or updated_at.
- The finalizer is the only non-ORM writer of this table (`grep insert(learnerSkillMastery)` over services/*/src and apps/web/src: baseline-finalizer.ts:965 only), so nothing else exposed the drift.

### Reproduction (run here, passes as written)
- N/drift-learner-skill-mastery.sql: on a copy of my migrated scratch database (`asm_drift`), drops the server defaults of the 0123 columns. This is a simulation of the ORM shape (defaults only; I left the column types alone).
- N/probe-drift-finalize.test.ts, log N/run-probe-drift-finalize.log: a FRESH learner, fresh run of 36 answers through the real routes.
  - POST /api/baseline/:id/finalize -> 500 `{"error":"finalize_failed","code":"finalize_failed","retryable":true,"ref":"AIVO-BL-..."}`
  - reconciliation worker, three sweeps: `failed` each time; logged facts `stage=mastery_seed sqlstate=23502`, statement `insert into "learner_skill_mastery" ("id", ...)`.
  - POST /start afterwards: same sessionId, `item null, done true, resumed true, awaitingFinalization true, phase "done"`.
  - GET /finalization: `status awaiting_finalization, phase pending, finalizedAt null, revision null, priorGoverningRevision null, lastFinalize {outcome failed, ref, attempts 4}`. This is the staging trace field for field.
  - rows written for the learner: 0 revisions, 0 learner_profiles (the transaction rolls back whole).
- N/repair-learner-skill-mastery.sql + N/probe-drift-repaired.test.ts, log N/run-probe-drift-repaired.log: with the defaults put back, the next worker sweep finalized a run that had failed three times under the drifted table (`run 734cc521: completed, finalized, finalize_attempts 4`). The probe file itself reports "not ok" because its loop also asserted on four other leftover runs that fail for other, deliberate reasons (my fractional-time and tenant probes below); the run that failed only because of the table finalized.

### Answers to the coordinator's questions
- It is NOT the age or shape of the run. Variants that finalize normally on this commit (N/probe-legacy-finalize.test.ts, log N/run-probe-legacy-finalize.log, 18/18 ok): pre-instance state (no servedCount / servedInstance, answers without servedItemId), state stripped of accessContext / accessPreferences / readAloudRequested / admittedModeState / placementLanguage, started_by_capability NULL, accessContext null, a pinned requirement set since superseded, a run started 40 days ago, grade changed mid-run to K / PreK / 12 / "Grade 3", a learner with an earlier finalized baseline plus a brain_states row plus a consumed clone job plus mastery rows rewritten by another model, a learner with the fixture's bare learner_profiles row and a pre-existing curriculum alignment. Grade "13" or NULL gives the typed `grade_unresolvable`, not "failed".
- Stages ruled out for a table built by the migrations: all of them (the control and every variant above commit). Constraints and triggers on the tables the transaction writes are listed in my session output; none is data-dependent for an ordinary learner except the ones named under "Other ways to get failed".
- Every baseline finalize on that database fails, not only the old run: the mastery seed runs for any run with at least one subject estimate and a tenant (baseline-finalizer.ts:958-992). The fresh-learner reproduction above shows it. `priorGoverningRevision null` on a long-lived fixture learner fits: a baseline revision is written `review_status 'approved'` by default (migration 0169), so if any earlier run of that learner had finalized, the status would name it.
- Production: a real learner is affected if and only if production's `learner_skill_mastery` was also created by mastery-svc before 0123 ran. I cannot read production. The check is one query: `select column_name, data_type, column_default from information_schema.columns where table_name = 'learner_skill_mastery'` (ORM shape: id is character varying with no default).
- Once the table has its defaults, nothing else is needed for the stuck run: the worker retries it (shown above).

### What this means for the candidate
- The explanation in 21dc22a5e is right about /start (proved below, step 14) and incomplete about finalize. The updated spec's `finalizeRun` (e2e/tests/staging/parent-write-journeys.spec.ts:160-163) expects 200. Against staging as it is, both places that call it get 500 `finalize_failed`: the no-item branch at :226 (the fixture run is already awaiting finalization) and the done branch at :293. The core staging lane stays red on 21dc22a5e until the table is repaired.
- Separate, smaller gap in the same helper: it has no self-heal for 409. With the parent intake missing, /start still answers 200 for a parked run (so `startRun`'s self-heal never fires) and finalize answers 409 `baseline_prerequisites_incomplete` (probe P3). Not the cause on staging; it would bite only if the fixture parent's intake row went away while a run is parked.

### Other ways to get "failed" (found while hunting; none explains staging)
1. Response time that is not a 32-bit integer. Reproduced, see Defect 2.
2. A profile revision of the learner stored under another tenant id: version is allocated among same-tenant rows (adaptive-profile-writer.ts:880-891) but unique on (learner_id, profile_version) -> 23505 at `adaptive_profile`, every attempt (N/probe-legacy-finalize-2.test.ts case K). I built the precondition by SQL; I found no product path or fixture that writes a revision under a tenant other than the learner's. Not verified as reachable.
3. `accessContext` present without `sources`: TypeError at adaptive-profile-writer.ts:493 -> "failed" at `adaptive_profile` (cases D1, D2). `sources` has been part of the persisted context in every commit of this repository's history, so no start code here writes that shape. Not verified as reachable.
4. Reading only: applyBaselineDeliveryLevel (curriculum-alignment.ts:571-581) catches a failed statement inside the finalize transaction as "non-fatal". After a failed statement Postgres refuses the rest of the transaction, so such a failure would surface one stage later as 25P02 at `profile_change`. Not reproduced: its statements did not fail in any variant (brain_states row present, alignment present).

## Step table

Status rule: proven = a test executed and passed on this commit's code (hosted run that EXECUTED on f4b777749 per hosted.md, or a run here). "here" = run by me against my scratch Postgres.

| # | Step | Surface | Code | Proof | Status |
|---|------|---------|------|-------|--------|
| 1 | Parent intake POST /api/assessments/parent (attribution, idempotent replay, readiness recompute) | service | services/assessment-svc/src/routes/parent-assessment.ts:180-544 | hosted baseline-readiness S1+S2, FD-2 (20/20); here bd1-handoff, co-parent-assessment, canonical-assessment; probes P3/P4 post through the real route | proven |
| 2 | Parent intake submit gate | web | apps/web/src/app/onboarding (assessment-submit-gate.test.tsx) | hosted vitest shard, executed on f4b777749 (12) | proven |
| 3 | Parent intake screen | native | apps/mobile/src/screens (Assessment), src/lib/assessmentSubmission.ts | logic: src/__tests__/assessment-submit-gate.test.ts here; screen: jest suite not runnable here, hosted pass is on 91d1e9d7c | unproven (screen) |
| 4 | Readiness gate on a new start, typed 409 with blockers, no session row | service | routes/baseline-run.ts:848-910; services/baseline-readiness.ts:1023-1290 | hosted baseline-readiness 20/20; here baseline-readiness-gates, -resolver, baseline-requirements-api; probe P4 | proven |
| 5 | Parent is led to Discovery (setup home, next action) | web | onboarding projection + setup home | hosted vitest fd1-discovery-next-steps (42), discovery-ui "family setup home..." | proven |
| 6 | Parent is led to the baseline | native | apps/mobile/src/screens/Baseline.tsx, LearnerBaseline.tsx | logic: baseline-readiness-parity, onboarding-steps here; screens: not run here | unproven (screen) |
| 7 | Guardian consent before collection (BFF gate and service gate) | web BFF, service | apps/web/src/app/api/bff/[svc]/[...path]/route.ts:173-215; baseline-run.ts:855-879; services/baseline-run-state.ts:91-98 | hosted discovery-ui (consent granted in UI; withdrawn mid-run), baseline-readiness FD-2; here baseline-run-authority | proven |
| 8 | Who may start and answer (run authority, denial shapes) | service | src/lib/baseline-run-authority.ts; baseline-run.ts:606-607 | here baseline-run-authority (8), learner-baseline-access (13), care-team-profile-authorization; hosted db-certification 414/414; discovery-ui school proctoring | proven |
| 9 | Access modes and access-preference writes (new since the pin) | service | routes/baseline-access-modes.ts; baseline-run.ts:1233 | here baseline-access-modes (17), baseline-access-modes-db (9), baseline-access-* | proven |
| 10 | Start: new session, first item, no answer-key leakage | service | baseline-run.ts:549-1595 | here baseline-finalization-state, probe P1 (leak assertion on every respond body); hosted staging-shaped lanes | proven |
| 11 | Respond: server scoring, next item, supported-retest phase, counters | service | baseline-run.ts:1597-2226 | probe P1 (35 answers with the staging spec's own body), baseline-session, baseline-early-done, baseline-skip-resume | proven |
| 12 | Lost response replay; double submit; stale answer | service | baseline-run.ts:434-512, 1716-1789, 2137-2150 | baseline-finalization-state #2 and #7; probe P6 (200 + 409 stale_served_item, serving recorded once, /start serves the next item) | proven |
| 13 | Pause / finish later (Discovery bundle) | service | baseline-run.ts:2380-2593 | here discovery-bundle-sections (9), p07-four-area-certification (8) | proven |
| 14 | Last answer -> awaiting_finalization; /start returns the same session, done, item null | service | baseline-run.ts:615-638, 687-689, 2199-2201 | baseline-finalization-state #1 (repeated and concurrent starts); probes P1, P2; hosted discovery-ui "a finalize that never arrived..." | proven |
| 15 | Finalize 200, receipt bound to the session, replay appends nothing | service | baseline-run.ts:2231-2368; baseline-finalizer.ts:478-1399 | baseline-finalization-state #3, baseline-finalize-e2e (7); hosted golden G5; probe P1 | proven |
| 16 | Finalize with prerequisites incomplete: 409, run kept, finalizes once resolved | service | baseline-finalizer.ts:697-712, 1263-1297 | baseline-finalization-state #8; probe P3; hosted discovery-ui "a finalize blocked by a required input..." | proven |
| 17 | Finalize / answer with consent withdrawn: parked, resumes | service | baseline-finalizer.ts:533, 1229-1247 | baseline-run-authority; hosted discovery-ui "consent withdrawn mid-run..." | proven |
| 18 | Finalize twice in parallel; finalize racing the worker | service | baseline-finalizer.ts:538-553, 1345-1349 | probe P5 (three finalizes + one sweep in parallel: all 200, one revision, one outbox event, one clone job) | proven |
| 19 | Reconciliation worker (sweeps awaiting runs, fair order) | service | src/jobs/baseline-finalize-reconciliation.ts:72-205; index.ts:282-299 | baseline-finalization-state #9, #10 | proven (migrated DB) |
| 20 | Finalize on deployed staging | service + staging DB | baseline-finalizer.ts:964-990 against the ORM-created table | staging trace: 7 worker attempts failed; reproduced here on a simulated table | FAILING |
| 21 | Resume after closing; second device | service | baseline-run.ts:656-838 | baseline-finalization-state #1, #7; baseline-one-in-progress (12); probe P6 | proven |
| 22 | Finalization writes: profile revision, learner_profiles, delivery level, decision record, mastery seeds, skill evidence, clone job, outbox | service | baseline-finalizer.ts:725-1192 | baseline-finalize-e2e, baseline-measurement-persistence, baseline-decision-provenance, #3; hosted real-infra event chain 5 | proven (migrated DB) |
| 23 | Brain build and plan after baseline.finalized | brain-svc, others | outbox -> brain-svc | hosted real-infra chain (5), baseline-readiness S27/S28 live, learning-loop (10). Not run here | proven (hosted) |
| 24 | Lesson gate baseline_required before the baseline, pass after | service | services/learning-svc/src/routes/lesson-shell.ts:1880-1929; services/placement-deferral.ts:117-160 | here 5 files, 42/42; hosted learning-svc db-certification 618/618 and learning-loop | proven |
| 25 | Kindergarten lesson gate (new since the pin) | service | services/tutor-svc/src/routes/kLessons.ts:499-556; src/lib/k-lesson-shell-gates.ts:63-80 | here k-lesson-shell-gates + k-lessons-route 21/21 with a database. hosted.md lists no tutor-svc run with a database | proven (here) |
| 26 | Lesson state screen for baseline_required | web | apps/web/src/components/learner/lesson-shell/LessonStateScreen.tsx | hosted vitest shards executed on f4b777749 (file not named in hosted.md) | proven (hosted) |
| 27 | Lesson shell state for baseline_required | native | apps/mobile/src/lib/lessonShellSemantics.ts | logic test lesson-shell-semantics here; component suite not run | unproven (screen) |
| 28 | Parent's view of the result (family view, acknowledge) | service | routes/family-learning-profile.ts:433, 577 | here family-learning-profile (8), -v2 (8), governing-revision-parity, family-view-projection; hosted golden G1, G6 | proven |
| 29 | Parent's view of the result | native | LearningProfile screen | jest suite not runnable here | unproven |
| 30 | Learner quiz take | web | learner quiz surface | hosted learner-quiz-take.ui 4/4 on f4b777749 | proven (hosted) |
| 31 | Learner quiz take | native | quiz-take intent | jest not run; no device run on any recent commit | unproven |
| 32 | Placement probe (Pixel first lesson) | web + services | learning loop | hosted learning-loop "Pixel's first lesson is a placement probe..." | proven (hosted) |
| 33 | Updated staging spec against the service contract | e2e | e2e/tests/staging/parent-write-journeys.spec.ts:160-163, 219-230, 281-293 | probes P1, P2, P4 pass on a migrated DB; against staging's table finalize is 500 | FAILING on staging |
| 34 | Web runner's handling of a second device's stale answer | web | AdaptiveBaselineRunner.tsx:716-760; lib/api/baseline-new.ts:435-453 | none found | reading-only |

Counts: proven 26, reading-only 1, unproven 5, failing 2.

## Changes since the audit pin in this area, and their tests
`git log dda9a65be..21dc22a5e` per file. Unchanged since the pin: baseline-finalizer.ts, baseline-run-authority.ts, baseline-finalize-reconciliation.ts, baseline-readiness.ts (migration 0394 was already in the pin's journal: 395 entries).
- 2b51db364 access-mode states, e7b1717b2 access-preference writes by run authority -> baseline-access-modes(.db) pass here.
- 68096994a K placement provenance -> k1-placement-provenance (3) pass here.
- 083474999, 6b57bf5fe, 8eab55480 learner-baseline authority and unreachable-learner answers -> learner-baseline-access (13) pass here.
- 260d427c0 constant-time secrets -> service-token-constant-time pass here.
- c5287fc3d, 3561f63e7, bc6c12f4b, 60d09be0d K lessons and their baseline gate -> tutor-svc 21/21 here.
- learning-svc lesson-shell.ts (B07, B10, B11, D2, O5) -> hosted db-certification 618/618; gate files 42/42 here.
- 30168f802, f06a32647, 2a15e779f log-line moves -> no behaviour; suites above.

## Commands run (one at a time, at most 2 workers)
Database: my own cluster `16/asm` on port 5433 (pg_createcluster; max_locks_per_transaction raised). The shared cluster on 5432 ran out of lock table space while three migrations ran at once (53200), so I moved off it and dropped what I had created there. Migrated with `npx tsx src/migrate.ts` (413 journal entries applied), bank imported with `pnpm assessment:bank:import:v2`.

| Command (cwd) | Result |
|---|---|
| services/assessment-svc: `tsx --test --test-concurrency=2` on 97 files (all but iep-*, av-scan, n5-*, validate-bank-twin), AIVO_REQUIRE_DB_CERTIFICATION=1 | 806 tests: 805 pass, 1 fail, 0 skipped. The failure is test/problem-session-ledger-service-auth.test.ts failing to load `services/problem-session-svc/node_modules/@aivo/audit-svc/dist/index.js` (unbuilt package in this checkout; outside this area). Log N/run-assessment-svc.log |
| same, baseline-finalization-state.test.ts alone | 10 pass, 0 skip. N/run-finalization-state.log |
| probe-staging-sequence (P1-P6) | 6 pass. The file reports a 7th "not ok": my after-hook cleanup could not delete a learner because the real intake route wrote rows the helper's cleanup does not know. N/run-probe-staging-sequence.log |
| probe-legacy-finalize (A-J) | 18 pass (results are the printed outcomes). N/run-probe-legacy-finalize.log |
| probe-legacy-finalize-2 (K, L) | 2 pass. N/run-probe-legacy-finalize-2.log |
| probe-drift-finalize (database asm_drift) | 1 pass. N/run-probe-drift-finalize.log |
| probe-drift-repaired | see above. N/run-probe-drift-repaired.log |
| services/tutor-svc: tests/k-lesson-shell-gates.test.ts tests/k-lessons-route.test.ts | 21 pass, 0 skip. N/run-tutor-k.log |
| services/learning-svc: b01-lesson-readiness-decision, placement-deferral, placement-deferral-prepare, lesson-shell, lesson-mission-routes | 42 pass, 0 skip. N/run-learning-gate.log |
| apps/mobile: `node --experimental-strip-types --test` on assessment-submit-gate, baseline-access, baseline-outcome, baseline-readiness-parity, lesson-shell-semantics | 56 pass. N/run-mobile-node.log |
| apps/mobile: jest component suites (Baseline, LearnerBaseline, Assessment, baseline-*, quiz-take-intent) | NOT RUN. apps/mobile has no node_modules (npm-standalone, not covered by pnpm install); I did not install. My first attempt made npx fetch jest into /root/.npm/_npx before failing on `jest-expo/jest-preset`; nothing in the repository changed. N/run-mobile-jest.log |

Probe files were copied into services/assessment-svc/test/ as zz-tmp-*.test.ts, run and deleted. `git status --short` is empty.
Left running: Postgres cluster 16/asm on port 5433 with databases asm_check and asm_drift (remove with `pg_dropcluster --stop 16 asm`).

## Defects

### Defect 1. Baseline finalize fails for every learner on a database where mastery-svc created learner_skill_mastery
- Severity: blocks-journey (the parent can never finish the baseline; lessons stay behind baseline_required).
- Trigger: any run with at least one subject estimate reaches finalize (client POST /finalize or the worker) on staging.
- Actual: 500 finalize_failed with retryable true, every time; /start returns the same finished run with no item forever; no revision, no plan.
- Expected: 200 with the receipt.
- Where: baseline-finalizer.ts:964-990 relies on server defaults; packages/db/drizzle/0123_learner_skill_mastery.sql (CREATE TABLE IF NOT EXISTS); services/mastery-svc/src/mastery_svc/main.py:39 and models/tables.py:31-68 (create_all with no server defaults).
- Reproduction: N/drift-learner-skill-mastery.sql + N/probe-drift-finalize.test.ts (simulated table; the staging table itself was read by the coordinator, not by me).

### Defect 2. A response time that is not a 32-bit integer makes the run impossible to finalize
- Severity: blocks-journey for that run; low likelihood (first-party web and mobile send integer Date.now() differences: reading only, AdaptiveBaselineRunner.tsx:681-684, Baseline.tsx:334-338).
- Trigger: POST /api/baseline/:id/respond with `responseTimeMs: 2345.678` (or `telemetry.foregroundExposureMs` likewise), or with values above 2147483647, such that the median time of the correct answers is such a value; then finalize.
- Actual: every answer is accepted with 200; finalize answers 500 finalize_failed on every attempt (stage learner_profile, 22P02 for a fraction, 22003 for an overflow); /start keeps returning the finished run.
- Expected: the answer is refused or the value normalised when it is received, or the profile statistic is rounded and clamped.
- Where: baseline-run.ts:1628 (`responseTimeMs: { type: "number" }`, no integer or maximum) and :1799-1804; packages/adaptive-baseline/src/index.ts:916-923 (the odd-count median is returned unrounded; the even-count branch rounds); baseline-finalizer.ts:735 into `learner_profiles.processing_speed_ms integer`.
- Reproduction: N/probe-legacy-finalize.test.ts cases I1, I2 (worker path); N/probe-legacy-finalize-2.test.ts case L (route: 500 twice, then /start 200 awaitingFinalization true, item null).

### Consequence shared by both
A run awaiting finalization has no other exit: only in_progress runs are ever abandoned (baseline-run.ts:826-834, learner-profile.ts:225), and /start never offers a new run while one is pending (baseline-run.ts:623-625). When the failure is permanent the learner is locked out with a "retry" that cannot succeed.

## Not verified
- Native screens (Baseline, LearnerBaseline, Assessment, LearningProfile, quiz take) on this commit: jest could not run here; hosted jest pass is on 91d1e9d7c (apps/mobile is byte-identical between 91d1e9d7c and 21dc22a5e); no device run exists for any recent commit, and baseline-handoff is Android-only.
- Whether production's learner_skill_mastery has the ORM shape.
- Whether the other tables mastery-svc and brain-svc create at startup (brain-svc main.py:51 also calls create_all) have drifted on staging in ways that break other Drizzle writers; varchar learner_id columns would also break raw SQL joins against uuid columns.
- Web, two devices: the second device's answer to an already answered serving gets 409 `{"error":"stale_served_item"}` (reproduced at the service, probe P6). The body has no `code`; classifyRunWriteFailure (baseline-new.ts:435-453) does not know it, so by reading the runner goes to its generic error card with only a "home" button (AdaptiveBaselineRunner.tsx:756, 1331-1343) instead of re-reading the run. Not run in a browser.
- By reading, the baseline's adult extended-time accommodation never reaches the profile: the persisted access context has `extendedTime: boolean` (baseline-access-context.ts:65) while the writer reads `ctx.extendedTime?.multiplier` (adaptive-profile-writer.ts:440-442).
- Items 2-4 under "Other ways to get failed".
- Brain build, plan and quizzes were not run here; their proof is the hosted runs listed in hosted.md.
