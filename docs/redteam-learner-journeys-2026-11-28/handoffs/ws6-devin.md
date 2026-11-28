# WS6 handoff: Devin (`wip/devin-lj-ws6`)

Base: `origin/release/completeness` at `88f310241`. The learner-journey README commit named in the plan was not on that tip, so this branch is based on the tip as it stood.

## Commits and findings closed

| Commit | Closes |
|---|---|
| `f82b9d039` fix(learning): serve the studio from Today only where prepare can serve it | STU-01, STU-03 (rest) |
| `a7ebbf92d` feat(db): force row level security on the four lesson_studio tables | STU-09 (Studio tables) |
| `99996d024` fix(learning): build studio objectives and subjects from the skill graph and measure the studio envelope gate | STU-02 (objective text, subject check; partial), SUB-05, STU-04 |

### STU-01 / STU-03 (own commit, `f82b9d039`)
- `fillStudioReserve` stores nothing and creates no studio assignment wherever `studioServingRefusal` refuses the tenant (all of `authored_only`, and non-bridge tenants under `llm_test_bridge`). The authored studio reserve path (hollow `not_reviewed` rows) is removed.
- `GET /api/learning/lesson-studio/today-source` returns only assignments `/prepare` would serve: when a fresh studio lesson cannot be served, only assignments that already hold an authorized generation (reopens). Today keeps the lesson-shell target for the rest.
- `/prepare` with a `taskOccurrenceId` and no assignment refuses before materializing one.
- `lesson_generation_unavailable` with reason `authored_only_no_studio_equivalent` is sent with `retryable: false`. `packages/lesson-studio` `lessonErrorSchema` now allows a boolean `retryable` on that code and `readLessonError` maps `retryable: false` to `clientAction: "show_unavailable_keep_saved_work"`.
- The reserve sweep invalidates ready `lesson_studio_v1` rows with `serving_mode_changed` wherever the studio cannot serve the tenant (not while paused). Lesson-shell rows are kept.

### STU-09 (`a7ebbf92d`)
- Migration `0470_lesson_studio_force_rls` (+ down file, journal idx 469) forces RLS on `lesson_studio_assignments`, `lesson_studio_generations`, `lesson_studio_reviews`, `lesson_studio_step_work`. Applied to local Postgres; `relforcerowsecurity` is true on all four.
- Integrator check: the local DB tests run as a superuser, which bypasses RLS. Any studio query that runs as the table owner outside `app.tenant_id` (for example `today-source`, which uses the plain pool) needs an app_runtime run to confirm it still reads rows. Not run.

### STU-02 / SUB-05 / STU-04 (`99996d024`)
- `ensureStudioAssignmentForOccurrence` builds the objective as `<skill title>: <skill description>` from `SERVING_GRAPHS`, never the raw id. It picks the tutor's subject that matches the skill's subject (Sage `writing`, not always `reading`), and creates no assignment for a skill of a subject another tutor teaches (logged as `lesson_studio.objective_subject_mismatch`). Curriculum subjects are normalised with `canonicalSubjectKey`.
- Studio planning reads `delivery_levels` under every key writers use (raw slug, canonical key, subject name, domain key, umbrella keys, underscore forms), so Compass reads the `life-skills` key the probe writes.
- New flag `AIVO_STUDIO_ENVELOPE_GATE_MEASURE` (default off; production value unchanged). With the unified gates off and this flag on, `/prepare` and `/delivery` run the studio envelope gate on every serve, log `lesson_studio_*_envelope_gate_measured` on failure, and serve. Staging already enforces through `AIVO_UNIFIED_ENVELOPE_GATES: "true"` (`infra/helm/aivo-service/values-staging-learning-svc.yaml`).

## Files touched
- `packages/lesson-studio/src/errors.ts`
- `packages/db/drizzle/0470_lesson_studio_force_rls.sql`, `packages/db/drizzle/down/0470_lesson_studio_force_rls.down.sql`, `packages/db/drizzle/meta/_journal.json`
- `services/learning-svc/src/routes/lesson-studio.ts`, `src/routes/lesson-studio-work.ts`
- `services/learning-svc/src/services/lesson-studio-reserve.ts`, `lesson-studio-generation.ts`, `lesson-reserve.ts`, `lesson-studio-plan.ts`, `served-lesson-gate.ts`
- Tests: `tests/ws6-reserve-rls-offline.test.ts`, `tests/ls3-studio-today-source.integration.test.ts`, new `tests/stu04-studio-envelope-gate-measure.test.ts` (unit, 1 test)

## Commands run and output
- `pnpm --filter @aivo/learning-svc exec tsc --noEmit`: no errors.
- `pnpm --filter @aivo/lesson-studio exec tsc --noEmit`: no errors. `npx vitest run` in `packages/lesson-studio`: 5 files, 60 tests passed.
- `node scripts/ci/check-wiring-gate.mjs --base origin/release/completeness`: `PASS ... 0 unwired`.
- `node packages/db/scripts/generate-down-migrations.mjs --check`: `OK — all 487 migrations have a down file.`
- learning-svc on local Postgres (`ls4test`), `LESSON_CHOICE_SHUFFLE=on`, `tsx --test --test-concurrency=1`:
  - ls1-certification-and-planner, b11-completion-exactly-once, lx-e4-offline-packages, studio-authored-only-prepare, ls3-studio-today-source, ls3-studio-discovery-release, today-resume-routes, d07-d08-studio-prepare-gates, s8-studio-reserve-verified, ls3-studio-journey, ws6-reserve-rls-offline, s5-studio-adult-review: 72/72 passed (before the final STU-02 test was added).
  - stu04 flag test, ls3-studio-today-source (with the new STU-01 and STU-02 tests), ls1-certification-and-planner, studio-authored-only-prepare: 15/15 passed.
- Not run: `pnpm install --frozen-lockfile`, root `pnpm typecheck`, `node scripts/check-doc-hygiene.mjs` beyond this note, the full learning-svc suite, any app_runtime (non-superuser) DB run, staging, CI.

## New DB tests for the manifest (not edited here)
- `services/learning-svc/tests/ls3-studio-today-source.integration.test.ts`: 2 new cases (STU-01 authored_only Today fallback; STU-02 + SUB-05 objective and subject).

## Contract changes other lanes depend on
- `lesson_generation_unavailable` may now carry `retryable: false`; clients using `readLessonError` get `clientAction: "show_unavailable_keep_saved_work"` and must not offer Retry (Codex: STU-01 web/mobile, `apps/web/src/lib/studio-slices/todayLaunch.ts`).
- `today-source` omits studio targets the studio cannot serve; Today must open the lesson-shell target for those occurrences (Codex).

## Requests for other lanes
- Codex: respect `retryable: false` and the trimmed `today-source` on web and mobile.
- Claude Code (infra): keep `AIVO_STUDIO_ENVELOPE_GATE_MEASURE` unset in production; optionally set it in a production canary to collect measurements.
- Antigravity: register `ls3-studio-today-source` case count change in `db-certification-manifest.json`; renumber `0470` if another migration lands first.

## Remaining open WS6 work (Devin lane)
- STU-02: register the WS9 red-team second reviewer (`createLessonStudioRedteamSecondReviewer`) at boot. It needs a per-tenant reviewer client; `setLessonStudioSecondReviewer` is still unset in the service. A factual subject-accuracy check beyond subject alignment is not built.
- SUB-04: create Studio assignments with `scoring` and honour `subjectCheck` in `score.ts` callers.
- SUB-03: practice lessons writing `practice` evidence.
- SUB-02: placement probe ceiling from the skill graph.
- Map generated-studio-v1 output onto the Antigravity renderable lesson contract (step 0 not yet published).
- Staging-mode test of a generated lesson for each of the 16 subjects against that contract.
