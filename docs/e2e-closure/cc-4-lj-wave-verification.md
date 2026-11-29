# CC-4 part A: verification of the November 28 learner-journey wave

Package CC-4, steps 1 and 2 (finding E2E-07). Branch `worktree-agent-a5c0b553a635624e9`, base `68fca8b2`. Date 2026-11-29. Agent: Claude Code.

This document turns each workstream's "done when" criteria in [`docs/redteam-learner-journeys-2026-11-28/README.md`](../redteam-learner-journeys-2026-11-28/README.md) section 7, and the wave acceptance in section 6.6, into tests, and records what each test showed. Step 6 (scorable lessons per tutor and grade) is in [`cc-4-scorable-lesson-coverage.md`](cc-4-scorable-lesson-coverage.md).

## How to read the tables

- **Proving test**: a test through a real path (rule 1): an HTTP test through the real route, Testing Library through the real component, or a Playwright or Maestro journey. Where the criterion itself is a schema or data check (for example "the schema test rejects a lesson with no teach step"), the unit test of that schema is the proving test and the note says so.
- **How run**: `local` means I ran it in this worktree on 2026-11-29 and the result column is what it printed. `written, not run` means it needs the staging candidate, a simulator, a device or a live model; the lead runs it. `none` means no test exists and none could prove the criterion until the missing code is built.
- **Result**: `pass`, `fail`, `failing, fixed here` (failed or was missing, fixed in this branch, now passes locally), `failing, not fixed` (with evidence and a proposed owner), `owned by CC-4 part B`, `owned by CC-1`.
- What landed at the base: every Claude Code and Antigravity LJ branch, and Devin's WS6 branch (commits `3342ec9f` to `2eeddd60`). Devin's WS1 to WS5 and WS7 branches and every Codex LJ branch are not in the base. Most failures below follow from that.

Databases: suites that need Postgres ran against a throwaway PostgreSQL 16 cluster (`/var/tmp/cc4a-pg`, port 55434, migrated by `packages/db`), with synthetic people only.

## WS1: teach at the functional level and climb toward the enrolled grade

| Criterion | Finding IDs | Proving test | How run | Result | Notes |
| --- | --- | --- | --- | --- | --- |
| Devin: a route test through lesson-shell prepare for Persona 1 asserts target grade 7, delivery 5, a grade-7 target skill, readability and math load within band | A-02, A-03, A-04 | none | none | failing, not fixed | No served contract carries `targetObjective`, `deliveryLevel`, `placementStatus` or `levelNotice` (none of these appear in `packages/api-client` or learning-svc routes). learning-svc never sends `target_objective` to ai-svc (`grep target_objective services/learning-svc/src` finds nothing). The math-load band table exists (`packages/content-pack`) but no gate in `grounding-gates.ts` reads it. More than a day of learning-svc work; proposed owner: learning and assessment lane (Devin). |
| Devin: a re-baseline test keeps a parent-approved band | A-05 | none | none | failing, not fixed | `services/assessment-svc/src/services/curriculum-alignment.ts:353` still writes `alignment.delivery_levels = { ...existingLevels, ...deliveryLevels }`, so a new measurement overwrites an approved band. Touches the placement consent flow; proposed owner: CC-4 part B with the assessment lane. |
| Devin: a recommendation test shows reminders sent and no automatic apply (LJ-D5) | A-06 | none | none | failing, not fixed | No `remindersSent`, `nextReminderAt` or weekly digest exists in recommendation-svc. Needs reminder state (a migration) and the outbox; proposed owner: Devin (recommendation-svc). |
| LJ-D1: onboarding pre-consent; v1 served as `provisional`, v2 kept `pending_consent`, reminders at 24 h and 72 h | A-01 | n/a | n/a | owned by CC-4 part B | E2E-11. |
| Claude: ai-svc unit tests cover the objective pass-through | A-02 | `services/ai-svc/tests/test_lj_ws1_lesson_target.py` (FastAPI test client through the generate route) | local | pass | 154 passed together with the WS5 and WS6 ai-svc suites below. The pass-through is real but no caller uses it (row 1). |
| Claude: the persona spec typechecks and collects | A-11 | `e2e/tests/adaptive-persona.spec.ts` | local (typecheck, `--list`) | pass | `npx playwright test --config playwright.adaptive-persona.config.ts --list`: 24 tests in 2 files. Running it is staging-only. |
| Claude: the workflow change passes `actionlint` | A-11 | `.github/workflows/adaptive-persona-release-gate.yml` | not run | not run | `actionlint` is not installed here. `scripts/ci/__tests__/release-persona-gate-ruleset.test.mjs` (a config test) passes. |
| Antigravity: the math-load table has unit tests | A-03 | `packages/content-pack/src/__tests__/math-load-bands.test.ts` | local | pass | 4 tests. Data only; not on a serve path (row 1). |
| Codex: component tests cover each `placementStatus` and an open recommendation with reminders | A-01, A-06 | none | none | failing, not fixed | Not built. The placement part is CC-4 part B; the step-up reminder view needs row 3 first. |
| 6.6: Persona 1 first math lesson has target grade 7, delivery 5, grade-7 skill, readability at or below 6.5, math load in band; parent summary truthful | A-01, A-02, A-08, A-11 | `e2e/tests/adaptive-persona.spec.ts` ("LJ WS1 Persona 1 functional-level lessons") | written, not run | expected to fail | Fails until rows 1 and 4 are built. |
| 6.6: three mastered skills raise a step-up; reminders and digest; one approval moves delivery to 6; a re-baseline does not undo it | A-05, A-06 | none | none | failing, not fixed | Rows 2 and 3. |

## WS2: tie discovery to what caregivers report

| Criterion | Finding IDs | Proving test | How run | Result | Notes |
| --- | --- | --- | --- | --- | --- |
| Devin: a route test covers Persona 2 (a scored run with a measured reading level) | B-01 | `services/assessment-svc/test/lj-ws2-persona2-partner-scored-run.test.ts` (POST /api/assessments/parent, POST /api/baseline/:id/start, respond, finalize, against Postgres) | local | failing, fixed here (`e0bcf0f8`) | 3 of 3 pass; 2 of 3 fail on the old mapping. Pins `partner_assisted` and `hand_over_hand` to SUPPORTED. Learners already stored as PRE_SYMBOLIC by the old rule keep it until the parent assessment is submitted again; a backfill needs a migration (proposed owner: Devin, `packages/db`). |
| Devin: a caregiver-concern run has a larger item budget for the flagged subject (LJ-D2) | B-04 | none | none | failing, not fixed | `adaptive-baseline-runner.ts` does not read caregiver concerns. Proposed owner: assessment lane. |
| Devin: a caregiver who is not a parent is denied diagnoses | B-13 | `services/assessment-svc/test/lj-ws2-parent-insights-caregiver-view.test.ts` (GET /api/assessments/parent/:learnerId/insights against Postgres) | local | failing, fixed here (`b504ca93`) | 4 of 4 pass; 3 of 4 fail on the old route. |
| Devin: defaults marked, adult evidence wins, synthesis at finalize, weighting, counselor to SEL, revoked contributors, RLS on caregiver tables | B-03, B-05 to B-12, B-14 | none | none | failing, not fixed | Not built in the base. B-12 needs RLS migrations. Proposed owner: Devin. |
| Codex: the SLP form fills Speech (`sync.ts` sends `areasOfFocus`, `challenges`, `communicationNotes`) | B-02 | none | none | failing, not fixed | The therapist body built in `apps/web/src/server/services/assessment/sync.ts:185-200` has none of the three fields that `speech-sel-producer.ts:119-122` reads. Needs the SLP instrument item mapping; proposed owner: Codex. |
| Antigravity: crosswalk tests fail on a caregiver item with no consumer and no `retire` mark | B-05 | `packages/prelearner/test/crosswalk.test.mjs` | local | pass | `pnpm --filter @aivo/prelearner test`: 38 pass. |
| Claude: E2E specs typecheck and collect; the seeder has unit tests | B-01, B-02, B-13 | `e2e/tests/learner-journeys/ws2-caregiver-linkage.staging.spec.ts`; `scripts/ops/__tests__/seed-staging-personas-lj.test.mjs`; `services/identity-svc/tests/lj-staging-personas-seed.test.ts` | local | pass | lj-staging config lists 7 tests in 2 files; seeder tests pass (2 of 2 against Postgres). The journey is staging-only. |
| 6.6: Persona 2 discovery runs scored items in partner mode and produces a measured reading level | B-01 | route test above; `ws2-caregiver-linkage.staging.spec.ts` | local (route); written, not run (journey) | pass (route) | |

## WS3: make discovery a child would enjoy

| Criterion | Finding IDs | Proving test | How run | Result | Notes |
| --- | --- | --- | --- | --- | --- |
| Devin: route tests cover access-barrier skips and the warning | C-A5 | `services/assessment-svc/test/lj-ws3-access-barrier-route.test.ts` (POST /api/baseline/:learnerId/respond against Postgres) | local | failing, fixed here (`77b47e84`) | 4 of 4 pass; 2 of 4 fail without the route change. Barriers already did not count toward the stop rule; the `skipWarning` field was missing. |
| Devin: serve the choice media fields (`audioRef`, `imageRef`, `iconKey`, `altText`) | C-A1 | none | none | failing, not fixed | Antigravity's K to 2 choice media exists (`packages/item-bank/src/k2-choice-media.ts`, 3 tests pass) but assessment-svc does not serve it. Proposed owner: assessment lane. |
| Codex: speak every choice; a speaker button per tile | C-A1 | `apps/web/src/app/onboarding/baseline-adaptive/__tests__/lj-ws3-discovery-child.test.tsx` (Testing Library through `AdaptiveBaselineRunner` and the real API client) | local | failing, fixed here (`b47f6086`) | With read-aloud on, the question and every choice are spoken without a tap; each choice can be heard alone. Web only. |
| Codex: read-aloud on by default for K to 2 | C-A1 | none | none | failing, not fixed | The runner does not know the learner's grade before the run starts (`/onboarding/baseline-adaptive` and `/learner/baseline` pass none), so the default stays "Only when I ask". Needs the grade threaded to the runner; proposed owner: Codex. Until then the 6.6 line "hears every choice without tapping a control" fails for a learner whose adult does not choose "Yes, always" at setup. |
| Codex: hide the provenance chip on learner and parent surfaces | C-A4 | same Testing Library test | local | failing, fixed here (`b47f6086`) | The school-proctor view keeps it. Mobile not checked. |
| Codex: "Can't access" sends the access-barrier signal; the skip warning shows | C-A5 | same Testing Library test; `AdaptiveBaselineRunner.test.tsx` | local | failing, fixed here (`b47f6086`) | Sent as `accessBarrier { kind: "input-method-unavailable" }`. The "Skip" to "Not sure yet" rename (C-A14) is not done. |
| Codex: progress path, tutor scene, modes change the item, mobile parity, keep-your-answer retry, strings, phone layout, tokens | C-A2, C-A3, C-A6 to C-A13 | none | none | failing, not fixed | Not built. More than a day; proposed owner: Codex. |
| Codex: axe at 390 px and 1280 px | C-A10, C-A13 | none | not run | not run | No axe run for the runner. |
| Antigravity: item-bank validation passes, no K to 2 item missing choice audio | C-A1 | `packages/item-bank/src/__tests__/k2-choice-media.test.ts` | local | pass | 3 tests. |
| Claude: Playwright and Maestro journeys typecheck and collect | C-A1, C-A4, C-A5, C-A8, C-A10 | `e2e/tests/learner-journeys/ws3-discovery-child.discovery.spec.ts`; `apps/mobile/.maestro/pending-fixture/lj-ws3-discovery-child.yaml` | local (typecheck, `--list`); Maestro not checked | pass (Playwright collect) | 5 tests listed. Its expected barrier kind was `cannot_access`, which the server refuses; corrected to `input-method-unavailable` (`f31eca05`). Maestro is not installed here. |
| 6.6: a kindergartner hears every answer choice without tapping a control; no engineering text on any learner screen | C-A1, C-A4 | `ws3-discovery-child.discovery.spec.ts` | written, not run | expected to fail in part | The C-A1 case fails until the K to 2 default exists; C-A8 and C-A10 cases fail until Codex builds them. |

## WS4: teach, then guide, then let them practise

| Criterion | Finding IDs | Proving test | How run | Result | Notes |
| --- | --- | --- | --- | --- | --- |
| Antigravity: the schema rejects a lesson with no teach step, and every template passes | C-B1, C-B3 | `packages/lesson-shell/tests/lj-ws4-teach-guided.test.ts` | local | pass | Schema test (the criterion is the schema). `lessonSchema` also gates every generated script in `lesson-script-generator.ts`. |
| Antigravity: guided scored separately; summaries localized | C-B2, C-B7 | same file | local | pass | 5 tests in the file. |
| Devin: route tests show teach before practice on the shell and Studio paths, and upward adaptation | C-B4, C-B5, C-B6 | none | none | failing, not fixed | Studio has no teach phase; no server check-for-understanding; no upward adaptation. Proposed owner: Devin. |
| Claude: tutor-svc tests cover the kindergarten retry after a reteach | C-B4 | `services/tutor-svc/tests/k-lessons-route.test.ts` (two C-B4 cases through the K lesson routes, Postgres) | local | pass | |
| Codex: component tests cover guided steps and the teach check | C-B2, C-B5 | none | none | failing, not fixed | Not built; proposed owner: Codex. |
| 6.6: every host shows a teach step before the first independent scored step, and a guided step that differs | C-B1 to C-B4 | `e2e/tests/learner-journeys/ws4-teach-guide-practice.staging.spec.ts` | written, not run | expected to fail for Studio | Collected (lj-staging, 7 tests). |

## WS5: a Homework Helper that tutors and does not do the work

Homework Helper production behaviour is CC-1's. I did not edit any homework file; the rows below are findings for CC-1. The lead's branch has typed chat on the consented Anthropic backup (D2 option A); this worktree predates it, so these results describe the base.

| Criterion | Finding IDs | Proving test | How run | Result | Notes |
| --- | --- | --- | --- | --- | --- |
| Claude: a step plan for a typed word problem | HW-05, HW-06 | `services/tutor-svc/tests/lj-ws5-homework-helper-route.test.ts` (routes with a stubbed ai-svc and a fake db) | local | pass | |
| Claude: a blocked prose leak and a blocked keyless numeric leak | HW-04 | same file | local | pass | |
| Claude: a reveal refused under the default policy | HW-03 | same file; `crf-homework-solution-reveal.test.ts` | local | pass | The adult control does not work: the reveal-policy store has no migration, so a parent's write answers 503 (a case in the same file). Finding for CC-1 and Devin. |
| Claude: capability reports OCR availability; typed upload stored unadapted with a reason; a paused helper answers 503 with the cue | HW-01, HW-02 | same file; `services/ai-svc/tests/test_homework_capabilities_lj_d4.py` | local | pass | |
| Claude: homework ink uses the turn-in contract | INK, HW | `services/tutor-svc/tests/lj-ws5-homework-turn-in.test.ts` | local | pass | |
| Codex: hide camera and upload when `ocr` is `unavailable`, lead with typed entry (LJ-D4) | HW-01 | none | none | owned by CC-1 | No web or mobile code reads the capability's `ocr` field (no consumer found in `apps/web/src` or `apps/mobile/src`). `HomeworkCapture.test.tsx` and `HomeworkWorkspace.test.tsx` pass (83) but do not cover it. |
| Codex: step plan UI, read-aloud for hints and chat, 503 cue, HEIC, verified result, reveal setting | HW-07, HW-09, HW-11, HW-12 | none | none | owned by CC-1 | |
| Devin: homework images out of Postgres, tenant column, RLS, retention; summary into mastery | HW-08, HW-10 | none | none | failing, not fixed | Needs migrations; proposed owner: Devin. |
| Antigravity: the leak corpus has a scorer; every case synthetic | HW-04 | `ml/evals/homework_answer_leak/tests/test_score_answer_leak.py`; step-plan exemplars; OCR fixtures | local | pass | 3, 2 and 2 tests. I did not run the corpus against the live reply path; CC-1 does. |
| 6.6: typed word problem and worksheet photo both produce a step plan; corpus 100% keyed, 95% prose; reveal off unless an adult turned it on | HW-01 to HW-05 | `e2e/tests/ix03-journey-c-withholding.e2e.spec.ts` and CC-1's homework journeys | written, not run | owned by CC-1 | Photo needs a serving `aivo-vision`, which production does not have. |

## WS6: every subject, and a Studio that takes generated lessons

| Criterion | Finding IDs | Proving test | How run | Result | Notes |
| --- | --- | --- | --- | --- | --- |
| Devin: under `authored_only`, Today returns a lesson-shell target and the Studio is never reached | STU-01 | `services/learning-svc/tests/ls3-studio-today-source.integration.test.ts` (routes against Postgres); `ws6-reserve-rls-offline.test.ts` | local | pass | 23 of 23 in the learning-svc run. Also covers STU-02, SUB-05 and STU-03. |
| Devin: a staging-mode test shows a generated lesson for each of the 16 subjects passes the one contract with scoring attached | SUB-04, STU-02 | none | none | failing, not fixed | No such test. Needs a stubbed generation per subject through the Studio path; proposed owner: Devin. |
| Devin: the Studio envelope gate measures behind a flag that stays off | STU-04 | `services/learning-svc/tests/stu04-studio-envelope-gate-measure.test.ts` | local | pass | Flag test only. |
| Devin: practice evidence, probe ceiling from the skill graph | SUB-02, SUB-03 | none | none | failing, not fixed | Not built. |
| Antigravity: the contract rejects a scored step with no check, and every template passes | SUB-04, SUB-06 | `packages/lesson-shell/tests/lj-ws6-renderable-contract.test.ts` | local | pass | 4 tests. |
| Antigravity: the LJ-D7 floor | SUB-01 | `packages/content-pack/src/__tests__/lj-d7-floor-candidates.test.ts` | local | pass (as candidates) | Every candidate is `pending_human_review` with no approver and none is in a tutor rotation, so it serves no learner. Needs educator review. |
| Codex: Today respects the serving state; child-friendly refusal with `readyTutors`; unified host renders every kind | STU-05, STU-06, STU-07 | none | none | failing, not fixed | No `readyTutors` use in `apps/web/src/components/learner/studio`. Proposed owner: Codex. |
| Claude: ai-svc per-subject catalogs; specs typecheck and collect | SUB-06, STU-08 | `services/ai-svc/tests/test_subject_activity_catalog.py`; `scripts/ci/__tests__/check-web-runtime-public-flags.test.mjs`; `e2e/tests/learner-journeys/*.spec.ts` | local | pass | learner-journeys config lists 18 tests in 2 files. |
| 6.6: under production flags, Today never sends a learner into a Studio lesson that cannot be served | STU-01 | route test above; `e2e/tests/learner-journeys/today-tiles-servable.spec.ts` | local (route); written, not run (journey) | pass (route) | |
| 6.6: for each of 16 subjects and each band group, a scored lesson at the learner's level, or an honest "not ready yet" with a ready subject offered | SUB-01, LJ-D7 | `services/learning-svc/tests/cc4-scorable-lesson-coverage.test.ts`; `e2e/tests/learner-journeys/subject-matrix.spec.ts` | local (matrix); written, not run (journey) | failing, not fixed | 89 of 182 tutor and grade cells have no authored scorable lesson; 67 have nothing after 2026-12-05. `/prepare` answers `no_lesson_for_grade` honestly, but no ready subject is offered. See the coverage report. |
| 6.6: on the staging bridge, a generated Studio lesson per subject validates, renders on web and mobile, and has an answer check on every scored step | SUB-04, STU-04, STU-05 | none | none | failing, not fixed | Depends on the Devin and Codex rows above. |

## WS7: a scrap pad that counts

| Criterion | Finding IDs | Proving test | How run | Result | Notes |
| --- | --- | --- | --- | --- | --- |
| Devin: a storage-unset test returns the typed error | INK-03 | `services/learning-svc/tests/lj-ws7-scratch-pad-storage-and-recognizer.test.ts` (POST .../submit through `registerScratchPadRoutes`) | local | failing, fixed here (`330e893d`) | Typed 503 `scratch_pad_storage_unconfigured`, logged and counted, nothing on disk. Boot is not fatal yet. |
| Devin: learning-svc reads `MATH_RECOGNIZER_SVC_URL` | INK-04 | same file (a local stub recognizer) | local | failing, fixed here (`330e893d`) | Nothing reads handwriting yet; LJ-D6 (learner-confirmed answer) is the recorded way to score until an owned model qualifies. |
| Devin: a route test turns in pad work on a `show_work` step, gets a verdict and feedback, writes one mastery row marked supported or independent, and changes the next plan | INK-02, INK-08, INK-10 | none | none | failing, not fixed | `scratch-pad-mastery.ts:35-46` still sends no `supported` flag; no `show_work` judging. Proposed owner: Devin. |
| Devin: adult review from learning-svc; RLS and retention for pad data | INK-09, INK-12 | none | none | failing, not fixed | Needs migrations. |
| Antigravity: the schema test covers each `workMode`; the eval set has a scorer | INK-05, INK-06 | `packages/lesson-shell/tests/lj-ws7-work-mode.test.ts`; `packages/scratch-pad/src/__tests__/lj-ws7-work-mode-policy.test.ts`; `ml/evals/handwriting_ink/tests/test_handwriting_ink_eval.py` | local | pass | 4, 4 and 3 tests. |
| Claude: `pnpm ci:helm-validate` passes; specs typecheck and collect | INK-03, INK-13 | `pnpm ci:helm-validate`; `scripts/ci/__tests__/check-storage-fallback-config.test.mjs`, `math-recognizer-deploy-shape.test.mjs`; `e2e/tests/lj/scratchpad-turnin.spec.ts` | local | pass | Helm lint: 1 chart linted, 0 failed. Production and staging values set `SCRATCH_PAD_S3_BUCKET`; the bucket itself is an operator step. |
| Claude: stage-engine reports "not assessed"; math-recognizer slot off | INK-04 | `packages/stage-engine` tests; `services/math-recognizer-svc` tests | local | pass | 47 and 128 tests. |
| Codex: the durable pad as the answer area, Turn in, the LJ-D6 answer field, pen and touch, feedback, adult view | INK-01, INK-02, INK-07, INK-11, INK-14 | none | none | failing, not fixed | P0. The lesson pad still says "Saves on this device, never graded" and no screen calls the turn-in routes. More than a day of web and mobile UI; proposed owner: Codex. |
| 6.6: write with a stylus and a finger, turn in, confirm, feedback, mastery row, next plan, adult sees it | INK-01 to INK-11 | `e2e/tests/lj/scratchpad-turnin.spec.ts`; `apps/mobile/.maestro/pending-fixture/lj-scratchpad-turnin-touch.yaml` | written, not run | expected to fail | Collected (1 test). Fails until the Codex and Devin rows are built. |

## Fixes made in this branch

| Commit | Finding | Page, screen or route | Test |
| --- | --- | --- | --- |
| `330e893d` (earlier agent, reviewed) | INK-03, INK-04 (service side) | POST /api/learning/scratch-pad/sessions/:id/submit and .../export | `services/learning-svc/tests/lj-ws7-scratch-pad-storage-and-recognizer.test.ts` |
| `e0bcf0f8` (earlier agent, reviewed) | B-01 | POST /api/assessments/parent, POST /api/baseline/:learnerId/start | `services/assessment-svc/test/lj-ws2-persona2-partner-scored-run.test.ts` |
| `b504ca93` (earlier agent, reviewed) | B-13 | GET /api/assessments/parent/:learnerId/insights | `services/assessment-svc/test/lj-ws2-parent-insights-caregiver-view.test.ts` |
| `77b47e84` | C-A5 (server) | POST /api/baseline/:learnerId/respond (`skipWarning`) | `services/assessment-svc/test/lj-ws3-access-barrier-route.test.ts` |
| `b47f6086` | C-A1 (choices), C-A4, C-A5 (client) | `/onboarding/baseline-adaptive` and `/learner/baseline` (`AdaptiveBaselineRunner`) | `apps/web/src/app/onboarding/baseline-adaptive/__tests__/lj-ws3-discovery-child.test.tsx` |
| `f31eca05` | C-A5 (journey contract) | the gated WS3 discovery journey | `cd e2e && npm run typecheck` |
| `217df8f9` | E2E-07, SUB-01 (report) | `/api/learning/lesson-shell/tutors` and `/prepare` readiness, read through `decideLessonReadiness` | `services/learning-svc/tests/cc4-scorable-lesson-coverage.test.ts` |

## Failures not fixed, P0 first

| Finding | Severity | Evidence | Why not here | Proposed owner |
| --- | --- | --- | --- | --- |
| A-01 | P0 | v2 band served only after a consent card; no pre-consent, no reminder | Owned by CC-4 part B (E2E-11) | CC-4 part B |
| A-02 | P0 | No served `targetObjective`; learning-svc sends no `target_objective` | More than a day; learning-svc planner and contract | Devin |
| INK-01, INK-02 | P0 | Lesson pad never graded; no screen calls turn-in | More than a day of web and mobile UI | Codex |
| INK-04 (reading) | P0 | Only a rule-based recognizer; no owned handwriting model | Needs LJ-D6 confirmed and an owned model | Devin (LJ-D6 path), model program |
| SUB-01 | P0 | 89 of 182 cells hosted-only; 67 empty after 2026-12-05 | Educator-authored content (LJ-D7) | Antigravity with an educator reviewer |
| HW-01 | P0 | No `aivo-vision`; UI does not read `ocr` | Homework is CC-1's | CC-1 |
| C-A1 (default and pictures) | P0 | Read-aloud default "Only when I ask"; choice media not served | Needs grade on the runner and assessment-svc media | Codex, assessment lane |
| A-05, A-06, B-02 to B-12, B-14, C-A2, C-A3, C-A6 to C-A13, C-B2, C-B4 (Studio), C-B5, C-B6, HW-03 (store), HW-08, HW-10, SUB-02 to SUB-04, STU-05 to STU-07, INK-08 to INK-12 | P1 | Rows above | Lane work not in the base; several need migrations | As in the rows above |
| B-01 (existing rows) | P1 | Learners stored PRE_SYMBOLIC by the old rule keep it | Needs a data migration | Devin (`packages/db`) |

## Local test runs (2026-11-29)

| Command (from the worktree root unless stated) | Summary printed |
| --- | --- |
| `cd services/assessment-svc && DATABASE_URL=... npx tsx --test test/baseline-run-authority.test.ts test/baseline-skip-resume.test.ts test/baseline-access-barrier.test.ts test/baseline-finalization-state.test.ts test/lj-ws2-persona2-partner-scored-run.test.ts test/lj-ws2-parent-insights-caregiver-view.test.ts test/lj-ws3-access-barrier-route.test.ts` | tests 39, pass 38, fail 1. The failure ("a pause is a discovery write too ...") also fails without my change: the local database has no frozen `discovery-v1` bank ("requires a frozen DB assessment bank; the dev seed serves legacy selection only"). |
| `cd services/learning-svc && DATABASE_URL=... npx tsx --test tests/lj-ws7-scratch-pad-storage-and-recognizer.test.ts tests/ls3-studio-today-source.integration.test.ts tests/stu04-studio-envelope-gate-measure.test.ts tests/ws6-reserve-rls-offline.test.ts tests/cc4-scorable-lesson-coverage.test.ts` | tests 23, pass 23, fail 0 |
| `cd services/tutor-svc && DATABASE_URL=... npx tsx --test tests/lj-ws5-homework-contracts.test.ts tests/lj-ws5-homework-helper-route.test.ts tests/lj-ws5-homework-step-plan.test.ts tests/lj-ws5-homework-turn-in.test.ts tests/k-lessons-route.test.ts tests/crf-homework-solution-reveal.test.ts` | tests 86, pass 86, fail 0 |
| `cd services/ai-svc && python -m pytest -q tests/test_homework_capabilities_lj_d4.py tests/test_lj_ws1_lesson_target.py tests/test_subject_activity_catalog.py` | 154 passed |
| `cd services/brain-svc && python -m pytest -q tests/test_clone_pipeline.py` | 45 passed |
| `cd apps/web && npx vitest run src/app/onboarding/baseline-adaptive/__tests__/` | Tests 11 passed (11) |
| `cd apps/web && npx vitest run src/components/learner/homework-capture/HomeworkCapture.test.tsx src/components/learner/homework/HomeworkWorkspace.test.tsx` | Tests 83 passed (83) |
| `cd apps/web && npx vitest run src/i18n/__tests__/coverage.test.ts` | Tests 19 passed (19) |
| `cd apps/web && npx tsc --noEmit -p .` | 0 errors |
| `cd packages/lesson-shell && npx vitest run tests/lj-ws4-teach-guided.test.ts tests/lj-ws6-renderable-contract.test.ts tests/lj-ws7-work-mode.test.ts` | Tests 13 passed (13) |
| `cd packages/scratch-pad && npx vitest run src/__tests__/lj-ws7-work-mode-policy.test.ts` | Tests 4 passed (4) |
| `cd packages/content-pack && npx vitest run src/__tests__/lj-d7-floor-candidates.test.ts src/__tests__/math-load-bands.test.ts` | Tests 6 passed (6) |
| `cd packages/item-bank && npx vitest run src/__tests__/k2-choice-media.test.ts` | Tests 3 passed (3) |
| `pnpm --filter @aivo/prelearner test` | tests 38, pass 38 |
| `node --test scripts/ci/__tests__/release-persona-gate-ruleset.test.mjs scripts/ci/__tests__/check-storage-fallback-config.test.mjs scripts/ci/__tests__/math-recognizer-deploy-shape.test.mjs scripts/ci/__tests__/check-web-runtime-public-flags.test.mjs scripts/ops/__tests__/seed-staging-personas-lj.test.mjs` | tests 30, pass 30 |
| `cd services/identity-svc && DATABASE_URL=... npx tsx --test tests/lj-staging-personas-seed.test.ts` | tests 2, pass 2 |
| `services/math-recognizer-svc`, `packages/stage-engine`, `packages/answer-withholding`: `pnpm test` | 128, 47 and 341 passed |
| `ml/evals`: `python -m pytest -q handwriting_ink/tests homework_answer_leak/tests homework_step_plans/tests homework_ocr/lj_ws5_fixtures/tests` (run per folder) | 3, 3 (leak and step plans together) and 2 passed |
| `pnpm ci:helm-validate` | 1 chart(s) linted, 0 chart(s) failed |
| `node scripts/ci/db-certification.mjs check-manifest` | manifest matches source discovery (assessment-svc: 69 required DB suites) |
| `cd e2e && npm run typecheck` | typecheck-guards: OK |
| `cd e2e && npx playwright test --config <config> --list` for learner-journeys, lj-discovery, lj-scratchpad-turnin, lj-staging, adaptive-persona | 18, 5, 1, 7 and 24 tests listed |
| `node scripts/check-doc-hygiene.mjs` | PASS, 0 findings |

`DATABASE_URL=...` was `postgres://postgres@127.0.0.1:55434/<db>` on the throwaway cluster.
