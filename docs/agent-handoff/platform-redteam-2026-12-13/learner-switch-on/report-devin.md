# Devin Handoff Report — Learner Switch-On D7 (`DV2-7`)

- **Base branch:** `origin/claude/611-switch-on` (`7b4ba6043`)
- **Lane branch:** `devin/611-switch-on-d7`
- **PR / Actions / Staging:** None opened, none triggered, staging untouched.
- **Owner approval:** `"Approve D7 lines"` (`DECISIONS.md`, D7, 2026-12-17 — B1 to B7 as proposed, with B2 client fallback handled by the lead and B6 as the unscored alternative).

---

## Review Items Addressed (`learner-switch-on/review-devin-d7.md`, items 1–6)

1. **Item 1 (B6 unscored alternative only):** Removed `keyed_no_mastery`, `scoreMuseTechniqueCheck`, and `shouldWriteMasteryObservation` from `packages/lesson-shell/src/generated-activity-v2.ts` and the Python mirror (`services/ai-svc/src/ai_svc/services/lesson_shell_activities.py`), and removed the unused `tutorSlug`/`scoring` guard from `services/learning-svc/src/services/web-mastery-writer.ts`. For V2 Muse plans, `s7` stays `unscored` (`reflect`, `masteryDelta: 0`); `validateV2ActivityPlan` / `validateMuseStepV2` reject a keyed `s7` on V2 Muse while V1 Muse plans remain unchanged.
2. **Item 2 (B3, B4, B5, B7 wired at prepare & `ai-svc`):**
   - `activityPlanForCell` (`services/learning-svc/src/services/generated-activity.ts`) calls `planLessonActivitiesV2` and `validateV2ActivityPlan` when `cell.experienceVersion === "v2"`.
   - `lesson-script-generator.ts` and `lesson-reserve.ts` key generation, cache, and reserve with `lessonPromptVersionFor(cell.experienceVersion ?? "v1")`; `validateShellReserveItem` requires `reserveRowEligibleForV2` for V2 claims; `resolveShellCandidate` falls back to an approved V1 reserve row and pins `"v1"` via `resolveReserveExperienceVersion` without mutating stored rows; `sessionData` downgrades to `"v1"` if a V1 plan was served.
   - `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py` (`validate_activity_plan`) accepts `generated-activity/v2` and runs `validate_v2_plan`; `services/ai-svc/src/ai_svc/routes/generate.py` uses `prompt_version("lesson_shell_v2")` when `activity_plan.contractVersion == "generated-activity/v2"`.
3. **Item 3 (B2 strict keys, shared kill-switch reader, both web answer sites):**
   - `clientSupportsLearnerExperienceV2` requires BOTH `learner_experience_v2: true` AND `supported_activity_contract: "v2"`.
   - `learning-svc` `lesson-shell.ts` reads the kill switch via `readBooleanFromSource(process.env, killSwitchEnvVar("learnerExperienceV2"), false)` and passes raw validated `capabilityParse.data` (not `capabilitiesOrNull`, which only preserves boolean `CLIENT_CAPABILITIES`) to `resolveExperienceVersion`.
   - Both web answer sites (`apps/web/src/app/api/lesson-shell/[sessionId]/answer/route.ts` and `apps/web/src/server/services/lesson-shell/answerPersistence.ts`) pass `isSessionExperienceV2(current)`, and the process-flag default was removed from `projectAnswerReplacements`.
   - Replaced existing assertion in `apps/web/src/server/__tests__/lesson-shell-studio-replacements.test.ts` (previously pinned to `enterpriseFeatureFlags.learnerExperienceV2`) to assert that the session's pinned `experienceVersion` wins even when the process flag disagrees.
4. **Item 4 (Postgres integration test & CI pins):** Added `services/learning-svc/tests/d7-v2-eligibility.integration.test.ts` (4 cases through real `POST /api/learning/lesson-shell/prepare` and `GET /api/learning/lesson-shell/:sessionId` against Postgres) and pinned it in `scripts/ci/db-certification-manifest.json` (`shard: 3`, `minCases: 4`) and `scripts/ci/candidate-evidence-policy.json` (`4`).
5. **Item 5 (Report):** Corrected owner approval attribution in this report to `"Approve D7 lines"` (2026-12-17, `DECISIONS.md` D7).
6. **Item 6 (Branch):** Branched `devin/611-switch-on-d7` directly from `origin/claude/611-switch-on` (`7b4ba6043`, where `540e7eb30` is already integrated as `9097713e0`), cherry-picked `390972322`, and applied review items 1–5 on top.

---

## Verification Run

| Command | Result |
| --- | --- |
| `DATABASE_URL=... pnpm --filter @aivo/learning-svc exec node --import tsx --test tests/d7-v2-eligibility.integration.test.ts` | **4 / 4 passed** (live Postgres) |
| `pnpm --filter @aivo/learning-svc exec node --import tsx --test tests/v2-eligibility-pinning.test.ts tests/v2-reserve-claim.test.ts` | **4 / 4 passed** |
| `pnpm --filter @aivo/lesson-shell build` | **PASS** (0 errors) |
| `pnpm --filter @aivo/lesson-shell exec vitest run tests/generated-activity-v2.test.ts tests/v2-selection-cap.test.ts tests/v2-spark-band.test.ts tests/v2-muse-scoring.test.ts tests/generated-activity.test.ts` | **5 files, 31 / 31 passed** |
| `pnpm --filter web exec vitest run src/server/services/learner-stage-config.test.ts src/server/__tests__/lesson-shell-studio-replacements.test.ts src/lib/api/__tests__/b67-regulation-capability-fallback.test.ts` | **3 files, 13 / 13 passed** |
| `pnpm --filter @aivo/learning-svc exec tsc --noEmit` | **PASS** (0 errors) |
| `pnpm --filter web exec tsc --noEmit -p .` | **PASS** (0 errors) |
| Direct Python run of `services/ai-svc/tests/test_lesson_shell_activities_v2.py` | **3 / 3 passed** |

## What Was Not Run

- `pytest` on `services/ai-svc/tests/test_lesson_shell_activities_v2.py` (`pytest` is not installed in this VM's Python environment; all 3 test functions were executed directly with `python3` and passed).
- GitHub Actions workflows — intentionally not triggered per handoff rules.
