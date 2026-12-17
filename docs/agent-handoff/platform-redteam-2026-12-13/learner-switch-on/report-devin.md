# Devin Handoff Report — Learner Switch-On (`devin/611-switch-on`)

- **Base branch:** `claude/611-switch-on`
- **Lane branch:** `devin/611-switch-on`
- **PR / Actions / Staging:** None opened, none triggered, staging untouched.
- **D7 status:** Proposal written and pushed first (`1d2e29169`); owner approved ("proceed"); implemented in `390972322`.

---

## Commits on `devin/611-switch-on`

1. `1d2e29169` — `docs(switch-on): add D7 learner V2 eligibility & migration proposal`
   - Created `docs/agent-handoff/platform-redteam-2026-12-13/switch-on/proposal-v2-eligibility.md` (179 lines).
   - Covers server-resolved per-learner/client eligibility, bootstrap reuse, fail-closed old-client behavior, session stability, 6-beat / 8-slot mapping, 18 new activity IDs + 11 V2 activity versions, 9 example-less tags disabled from planning, 2-selection cap across all 44 stored plans, Spark constraints, Muse scoring, 0 migrations, 0 new routes, 0 permission changes, 7 numbered Gate B contract lines (`D7-B1`–`D7-B7`), failing-first tests, default-off rollout, and data-preserving rollback.
2. `a1da3fa86` — `feat(b6.7): deliver first_then and visual_timer supports through pedagogy, adaptation, and learning-svc`
   - Implements the approved B6.7 service half (§2.1–2.4 and tests 1–3 of §3.1 in `switch-on/proposal-regulation-supports-delivery.md`).
   - Added `first_then` and `visual_timer` to `SUPPORT_KEYS`, `SUPPORT_CATALOG` (with synonyms, render flags `firstThen` / `visualTimer`, client capabilities `first_then` / `visual_timer`, and `requireDeclaredCapability: true`), and `@aivo/aivo-intelligence-contracts` canonical tokens.
   - Projected both tokens in TS (`packages/lesson-shell/src/adaptation.ts`, `types.ts`) and Python (`services/brain-svc/src/brain_svc/services/adaptation_profile.py`).
   - Added `supportUndeliverableRefusal()` in `services/learning-svc/src/services/support-delivery.ts` and wired it into `services/learning-svc/src/routes/lesson-shell.ts` so older clients omitting `first_then` / `visual_timer` receive a recoverable refusal with code `support_undeliverable` and an adult-facing reason, while recommended-only supports do not block older clients.
   - Regenerated `LearnerSupportProfile.schema.json`, `fixtures/learner-support-parity.json`, and `schemas/golden/teaching-contract.cases.json`.
   - Wrote failing-first unit tests in `packages/pedagogy`, `packages/lesson-shell`, `services/brain-svc`, and `services/learning-svc`.
3. `540e7eb30` — `fix(lesson-shell): render feedback and lesson-next for studioTask/activity under LearnerStageHost`
   - **Diagnosis of Mobile E2E run `49981263730`** (`learner-lesson-complete` failed on Android `154081173063` at 10m42s and iOS `154096511590` at 18m54s with `Assertion is false: id: lesson-root-(completed|error-recoverable) is visible`):
     - **Cause:** **Code bug (stuck stage)**, not staging data or lesson supply.
     - **Artifact evidence (Android `maestro-android-debug-shard1`):**
       - `step-172`: Lesson loaded and reached step `2 / 8` (`lesson-root-step`) under `LearnerStageHost` (`stage-host-layout`), rendering `generated-studio-workspace-native` (`studio-option-2`, `studio-send`).
       - `step-229`: After submitting via `studio-send`, the shell transitioned to `lesson-root-feedback`, **but neither `lesson-next` nor an enabled `stage-submit` existed anywhere in the view hierarchy** (`stage-submit` remained `Check my answer`, `enabled=false`).
       - `step-372` / final hierarchy (Android and iOS): After spinning with no advance control, the idle timer opened `IdleCheckInPrompt` (`idle-check-in-prompt`, "Are you OK?"), blocking the screen until the loop exhausted.
     - **Code root cause:** `apps/mobile/src/screens/TutorStage.tsx:1438` and `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:1652` render `<StepActivity>` (which submits via `session.answer`, bypassing `stagePresentation.submit()`) when `step.subjectResponseKind || step.studioTask || step.activity`. However, both files' `FeedbackBanner` gates (`TutorStage.tsx:1543`, `LessonShellClient.tsx:1805`) and `LearnerStageHost` `lesson-next` gates (`TutorStage.tsx:2005`, `LessonShellClient.tsx:1950`) only checked `step.subjectResponseKind` and omitted `step.studioTask || step.activity`.
     - **Fix:** Added `stepUsesShellFeedbackAndNext()` in `apps/mobile/src/lib/lessonShellSemantics.ts` and applied it across workspace, feedback, and `lesson-next` in `TutorStage.tsx`, with the matching `studioTask || activity` parity fix in `LessonShellClient.tsx`. Added failing-first regression tests in `apps/mobile/src/__tests__/stage-studio-next.test.ts`.
4. `390972322` — `feat(d7): implement server-resolved V2 eligibility, session pinning, and generated-activity/v2`
   - Implemented all 7 approved Gate B lines (`D7-B1`–`D7-B7`) from `proposal-v2-eligibility.md` with failing-first tests:
     - `D7-B1`: Extended `GET /api/learner/stage-config` (`apps/web/src/server/services/learner-stage-config.ts`, `route.ts`) to return `{ learnerStageV1, learnerExperienceV2 }`, tenant-resolved via `identity-svc`, kill-switched (`AIVO_KILL_LEARNER_EXPERIENCE_V2`), fail-closed, `Cache-Control: no-store`.
     - `D7-B2`: Extended `ClientCapabilities` (`learner_experience_v2`, `supported_activity_contract`) and added `resolveExperienceVersion` / `isSessionExperienceV2` in `packages/lesson-shell/src/support-wire.ts`; pinned `experienceVersion` & `activityContractVersion` in `lesson_sessions.session_data` on `prepare` and replaced all direct `enterpriseFeatureFlags.learnerExperienceV2` projection reads in `learning-svc` (`lesson-shell.ts`, `sessions.ts`, `lesson-representations.ts`) and `apps/web` (`[sessionId]/route.ts`, `store.ts`, `answerPersistence.ts`).
     - `D7-B3`: Added `packages/lesson-shell/src/generated-activity-v2.ts` and Python mirror in `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py` with `generated-activity/v2`, `slotToV2Beat`, 18 new template IDs (`@1`), 11 retained `@2` versions, and the 9 example-less tags disabled from planner output while preserving all 11 `@1` V1 templates intact.
     - `D7-B4`: Enforced `selectionSlotCount(plan) <= 2` across all 38 non-homework golden plans (keeping all 6 homework plans on V1), and added `reserveRowEligibleForV2` / `resolveReserveExperienceVersion` in `services/learning-svc/src/services/lesson-reserve.ts` so approved V1 reserve fallbacks pin `"v1"` without mutating/trimming stored rows.
     - `D7-B5`: Added K–5 Spark (`predict-first@2`) and Spark/Nova (`read-the-results@2`) validators in TS and Python while leaving `@1` bands unchanged.
     - `D7-B6`: Added Muse `keyed_no_mastery` (`masteryDelta === 0`, gentle `"tried"` feedback, zero `mastery_observations` writes in `web-mastery-writer.ts`).
     - `D7-B7`: Added isolated V2 prompt/cache keys `LESSON_PROMPT_VERSION_V2 = "lesson-shell/3.0.0-v2"` (`lesson-script-versions.ts`) and `lesson_shell_v2` (`versions.py`) leaving V1 untouched.

---

## Proposal Path

- `docs/agent-handoff/platform-redteam-2026-12-13/switch-on/proposal-v2-eligibility.md` (committed in `1d2e29169`, **not built** pending owner approval).

---

## Test Runs (with counts)

| Suite / Command | Result |
| --- | --- |
| `pnpm --filter @aivo/pedagogy test` | **19 files, 256 / 256 passed** |
| `pnpm --filter @aivo/aivo-intelligence-contracts test` | **38 files, 1,255 / 1,255 passed** |
| `pnpm --filter @aivo/lesson-shell test` | **283 files, 21,964 / 21,964 passed** |
| `pnpm --filter @aivo/learning-svc exec node --import tsx --test tests/v2-eligibility-pinning.test.ts tests/v2-reserve-claim.test.ts tests/v2-muse-mastery.test.ts tests/b6-7-regulation-supports-delivery.test.ts` | **8 / 8 passed** |
| `pnpm --filter @aivo/lesson-shell exec vitest run tests/generated-activity-v2.test.ts tests/v2-selection-cap.test.ts tests/v2-spark-band.test.ts tests/v2-muse-scoring.test.ts tests/generated-activity.test.ts` | **5 files, 32 / 32 passed** |
| `pnpm --filter web exec vitest run src/server/services/learner-stage-config.test.ts src/server/__tests__/lesson-shell-studio-replacements.test.ts` | **2 files, 9 / 9 passed** |
| `pnpm --filter @aivo/learning-svc exec tsc --noEmit` & `pnpm --filter @aivo/lesson-shell build` | **PASS** (0 errors) |
| Direct Python run of `services/ai-svc/tests/test_lesson_shell_activities_v2.py` | **3 / 3 passed** |
| `apps/mobile`: `npx tsx --test src/__tests__/stage-studio-next.test.ts src/__tests__/lesson-chrome.test.ts` | **23 / 23 passed** |
| `node scripts/ci/check-ota-native-safety.mjs --base origin/claude/611-switch-on --head HEAD` | **PASS** (0 native-affecting changes) |
| Direct Python check on `services/brain-svc/src/brain_svc/services/adaptation_profile.py` (`support_profile_accommodations` + `derive_render_profile` for `first_then` & `visual_timer`) | **PASS** |

---

## What Was Not Run

- `pytest` on `services/brain-svc/tests/test_adaptation_profile.py`, `services/ai-svc/tests/test_lesson_shell_activities_v2.py`, and the Python parity script (`pytest` / `pydantic` are not installed in this VM's Python environment; direct Python assertions for both files passed).
- Full `services/learning-svc` test suite (`db:migrate` requires a live Postgres instance; unit-level B6.7 and D7 test files were run).
- GitHub Actions workflows (including Mobile E2E on staging) — intentionally not triggered per handoff rules.
