# Gate B Proposal (D7 / DV2-7): Server-Resolved V2 Eligibility and Backend Extensions

**Status:** Proposed (not built; awaiting owner Gate B approval)
**Author:** Devin
**Date:** 2026-12-17
**Related:** `DECISIONS.md` **D7**, `handoff-devin.md` **DV2-7**, `evidence/v2-ux.md` sections 1, 2 and 4, `design_handoff_aivo_studio_v15/Integration/Implementation.md` sections 2 and 5, `Integration/Template-crosswalk.csv`, `Integration/Planner-replay.csv`, `Reference/Activities/band-proposals.json`, `Reference/Activities/plan.json`

---

## 1. Current State

`AIVO_FEATURE_LEARNER_EXPERIENCE_V2` (`enterpriseFeatureFlags.learnerExperienceV2`, default `false`) is currently a pod-global environment variable read once at module load (`packages/feature-flags/src/enterprise-flags.ts:29,260,539`). It is read in 8 runtime code files:

1. `packages/feature-flags/src/enterprise-flags.ts` — defines `learnerExperienceV2` (`AIVO_FEATURE_LEARNER_EXPERIENCE_V2`, default `false`).
2. `packages/lesson-shell/src/answer-key.ts:273-286` — `learnerProjectors(v2)` currently only strips grade labels from `projected.studioTask`.
3. `apps/web/src/app/api/lesson-shell/[sessionId]/route.ts:36` — projects lesson on `GET`.
4. `apps/web/src/server/services/lesson-shell/store.ts:745,1050` — projects lesson on resume and prepare.
5. `apps/web/src/server/services/lesson-shell/answerPersistence.ts:299` — projects replacement steps.
6. `services/learning-svc/src/routes/lesson-shell.ts` (10 call sites: lines `2469, 2691, 3575, 7504, 7889, 9144, 9530, 9651, 11547, 12143`).
7. `services/learning-svc/src/routes/sessions.ts:2426` — projects session lesson.
8. `services/learning-svc/src/routes/lesson-representations.ts:657` + `services/learning-svc/src/services/representation-step.ts:9,19` — projects replacement step.

Flipping `AIVO_FEATURE_LEARNER_EXPERIENCE_V2=true` today cannot target a cohort, does not check client capability, does not pin an active session's version, and does not enable V2's 18 new templates, two-selection cap, Spark K–5 band, or Muse scoring rules.

---

## 2. Design by Requirement

### 2.1 Server-Resolved Eligibility Decision

- **Who gets V2:** An authenticated `learner` whose tenant resolves `learnerExperienceV2 === true` from `identity-svc` (`GET /api/users/me/flags`, backed by `district_settings.feature_overrides`, which already accepts `learnerExperienceV2` via `isValidFlagKey`) AND `AIVO_KILL_LEARNER_EXPERIENCE_V2` is not `"true"` AND whose client advertises `learner_experience_v2: true` in `clientCapabilities` on lesson prepare/reconcile.
- **What everyone else gets (fail closed):** Any learner whose tenant has `learnerExperienceV2` off or killed, any non-learner/unauthenticated caller, any bootstrap error/timeout, or any older web/mobile client that omits `learner_experience_v2: true` fails closed to **V1** (`experienceVersion: "v1"`, `generated-activity/v1` templates, V1 projection). A public build flag or query parameter can never authorize V2.
- **Signed-in bootstrap carry (no new route):**
  - Web: extend existing `GET /api/learner/stage-config` (`apps/web/src/app/api/learner/stage-config/route.ts` and `apps/web/src/server/services/learner-stage-config.ts`) to return `{ learnerStageV1: boolean, learnerExperienceV2: boolean }`, mirroring `learnerStageEnabled(session)` (PIN and bearer paths, `Cache-Control: no-store`, fail closed to `false`).
  - Mobile: reads `flags.learnerExperienceV2` from the existing `GET /api/users/me/flags` response (`services/identity-svc/src/routes/feature-flags.ts:55-65`).
- **Mid-session stability (no DB migration):** At `POST /api/lessons/prepare`, `learning-svc` resolves `experienceVersion: "v1" | "v2"` once from tenant flag + kill switch + `clientCapabilities.learner_experience_v2` and pins `{ experienceVersion, activityContractVersion }` inside `lesson_sessions.session_data` (existing `jsonb` column). Every subsequent read (`GET /api/lesson-shell/:sessionId`, resume, answer submit, representation swap, reconcile, session list) reads the session's pinned `experienceVersion` (defaulting to `"v1"` when absent on pre-existing rows) instead of reading `enterpriseFeatureFlags.learnerExperienceV2` directly.
- **8-slot to 6-beat mapping:** Keep server slot IDs (`s1`–`s8`) and `LESSON_STAGES` (`ready`, `learn`, `guided`, `practice`, `show`, `reflect`) unchanged. Export a pure mapping helper `slotToV2Beat(slotId)` in `packages/lesson-shell/src/generated-activity.ts`: `s1, s2 → "start"`, `s3 → "watch"`, `s4 → "together"`, `s5 → "my_turn"`, `s6 → "extra"`, `s7, s8 → "show"`.
- **Files:**
  - `apps/web/src/server/services/learner-stage-config.ts`
  - `apps/web/src/app/api/learner/stage-config/route.ts`
  - `apps/web/src/app/api/lesson-shell/[sessionId]/route.ts`
  - `apps/web/src/server/services/lesson-shell/store.ts`
  - `apps/web/src/server/services/lesson-shell/answerPersistence.ts`
  - `services/learning-svc/src/services/support-delivery.ts` (`ClientCapabilities`)
  - `services/learning-svc/src/routes/lesson-shell.ts`
  - `services/learning-svc/src/routes/sessions.ts`
  - `services/learning-svc/src/routes/lesson-representations.ts`
  - `services/learning-svc/src/services/representation-step.ts`
  - `packages/lesson-shell/src/generated-activity.ts`
  - `packages/lesson-shell/src/types.ts`

### 2.2 Eighteen New Template IDs (and 11 `@2` Versions)

- Keep all 11 existing `@1` entries in `ACTIVITY_TEMPLATES` permanently so stored V1 lessons and older clients continue to validate, project, resume, and score unchanged.
- Register the **18 new V2 template IDs (`@1`)** from `Integration/Template-crosswalk.csv` under `GENERATED_ACTIVITY_CONTRACT_VERSION_V2 = "generated-activity/v2"`:
  1. `split-into-parts@1` (manipulation, keyed)
  2. `share-out@1` (manipulation, keyed)
  3. `place-on-a-line@1` (manipulation, keyed)
  4. `build-from-pieces@1` (manipulation, keyed — *no reviewed example yet*)
  5. `highlight-in-passage@1` (manipulation, keyed)
  6. `act-in-scene@1` (reflection, unscored)
  7. `run-the-steps@1` (manipulation, keyed)
  8. `fix-the-bug@1` (manipulation, keyed)
  9. `echo-the-rhythm@1` (manipulation, keyed)
  10. `find-on-map@1` (manipulation, keyed)
  11. `plan-a-route@1` (manipulation, keyed)
  12. `test-and-improve@1` (manipulation, keyed)
  13. `plan-the-steps@1` (manipulation, keyed — *no reviewed example yet*)
  14. `first-then@1` (manipulation, keyed — *no reviewed example yet*)
  15. `listen-and-say@1` (explanation, unscored)
  16. `move-along@1` (reflection, unscored)
  17. `make-and-describe@1` (drawing, unscored)
  18. `teach-it-back@1` (explanation, unscored)
- Register the **11 retained `@2` versions** (`choose-answer@2`, `work-it-together@2`, `sort-into-groups@2`, `put-in-order@2`, `build-the-model@2`, `find-the-evidence@2`, `predict-first@2`, `read-the-results@2`, `explain-your-thinking@2`, `draw-to-show@2`, `look-back@2`), each with server-side schema validation, answer-key stripping in `answer-key.ts`, and deterministic server check.
- **Example-gated activation:** The 9 tags with zero reviewed examples in `Template-crosswalk.csv` (`build-from-pieces@1`, `plan-the-steps@1`, `first-then@1`, `choose-answer@2`, `work-it-together@2`, `build-the-model@2`, `find-the-evidence@2`, `explain-your-thinking@2`, `draw-to-show@2`) are marked `plannerEnabled: false` until each has a reviewed golden example, server checker, and both web/mobile renderers. Clients advertise `supportedActivityTemplates?: string[]` (or contract version) so the server never serves a tag the client cannot render.
- **Files:**
  - `packages/lesson-shell/src/generated-activity.ts`
  - `packages/lesson-shell/src/generated-activity-contract.ts`
  - `packages/lesson-shell/src/answer-key.ts`
  - `packages/lesson-shell/src/types.ts`
  - `packages/lesson-shell/fixtures/generated-activity-contract-v2.json` (new fixture; v1 file untouched)
  - `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py`
  - `services/ai-svc/src/ai_svc/services/subject_activity_catalog.py`
  - `services/ai-svc/src/ai_svc/prompts/versions.py`
  - `services/learning-svc/src/services/lesson-script-versions.ts`

### 2.3 Two-Selection-Slot Cap and the 32 of 44 Stored Plans

In `Integration/Planner-replay.csv` (replaying the 44 golden plans in `packages/lesson-shell/fixtures/generated-activity-contract.json`), **12 of 44** already have `<= 2` selection slots (`s2, s4`) and **32 of 44** exceed the cap:

| Group (of 44 fixtures) | Count | Current selection slots | Action under V2 |
| --- | --- | --- | --- |
| Already compliant (`nova` gK/g10) | 12 | 2 (`s2, s4`) | **Keep / serve as V2** (valid under cap) |
| `aac_first` plans (#13–16, #43–44) | 6 | 5 (`s2, s4, s5, s6, s7`) | **Regenerate with `accessibleActions: true`** — drops to 2 (`s2, s4`) with zero loss of skill/evidence |
| `nova` gK/g7 plans (#5–12, #17–22, #31–34, #39–40) | 20 | 3 (`s2, s4, s5` or `s2, s4, s7`) | **Regenerate under V2 planner** — enforce `selectionSlotCount(plan) <= 2` after access substitutions by binding `s5`/`s7` to keyed manipulation templates (`place-on-a-line@1`, `split-into-parts@1`, `share-out@1`, `sort-into-groups@2`, `put-in-order@2`) or converting `s4` to a non-selection guided task |
| `homework` plans (#25–28, #35–36) | 6 | 5 (`s2, s4, s5, s6, s7`) | **Serve as V1** until homework carrier bindings support non-selection doing templates (never silently trim homework steps) |

- **Handling stored runtime data (no trimming in place):**
  - **In-flight sessions (`lesson_sessions`):** **Serve as V1.** Never regenerate, mutate, or trim a live session. The pinned `experienceVersion: "v1"` keeps the learner's step index, saved work, and answer keys intact until completion.
  - **Cached scripts and reserve rows (`generated_lesson_scripts`, `lesson_reserve_items`):** **Do not trim or overwrite existing V1 rows.** V2 bumps `promptVersion` and checks `activityPlan.contractVersion === "generated-activity/v2"` and `selectionSlotCount(activityPlan) <= 2` when claiming a reserve/cache row for a V2 learner. On a V2 cache/reserve miss, `learning-svc` generates a fresh V2 lesson (validated against `<= 2` selections). If fresh V2 generation is unavailable and only an approved V1 reserve row exists for the learner's exact objective, `prepare` **serves that approved reserve row as V1** (pinning `experienceVersion: "v1"` on the new session) rather than failing the learner or trimming slots.
- **Files:**
  - `packages/lesson-shell/src/generated-activity.ts` (enforce `selectionSlotCount <= 2` in V2 planner + validator)
  - `services/learning-svc/src/services/lesson-reserve.ts` (version/cap-aware claim filter + V1 fallback pinning)
  - `services/learning-svc/src/services/lesson-script-versions.ts` (V2 prompt/contract version key)
  - `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py` (reject `> 2` selection slots in V2 validator)

### 2.4 The "Spark" Band (`k5` Science & Math Inquiry)

Today `predict-first@1` and `read-the-results@1` restrict `bands` to `["6-8", "9-12"]` (`packages/lesson-shell/src/generated-activity.ts:196-204`). Per `Reference/Activities/band-proposals.json`:

- **`predict-first@2`:** allow `bands: ["k5", "6-8", "9-12"]`, with `k5` restricted to `tutor === "spark"` (1 object, 2 pictured zones, unscored prediction stored separately from observed results).
- **`read-the-results@2`:** allow `bands: ["k5", "6-8", "9-12"]`, with `k5` restricted to `tutor in ["spark", "nova"]` (2–4 whole-number readings, min `0`, max `10` for Spark / max `20` for Nova, shared unit, `highest`/`lowest` with a unique extremum; ties rejected by validator).
- **`predict-first@1` and `read-the-results@1`:** unchanged (`["6-8", "9-12"]`) for V1.
- **Files:**
  - `packages/lesson-shell/src/generated-activity.ts`
  - `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py`
  - `services/ai-svc/src/ai_svc/services/subject_activity_catalog.py`

### 2.5 "Muse" Scoring

Today `packages/lesson-shell/src/generated-activity.ts:849` requires every `s7` (`independent_check`) to be `scoring: "keyed"`, and lines `1222-1226` require every keyed step to carry `masteryDelta` in `[6, 15]`. Muse is unscored and reflective: art and reflection must never receive a correctness score, "incorrect" label, or mastery credit.

- **Proposed rule (recommended):** Add `scoring: "keyed_no_mastery"` for Muse's `s7` observable technique-order check (`put-in-order@2` on separate technique materials only):
  - Validator enforces `masteryDelta === 0` (rejects `masteryDelta > 0`) for `keyed_no_mastery` and for every Muse step.
  - Server checks the structural order key deterministically and returns gentle `"tried"` feedback (never `"incorrect"`).
  - `web-mastery-writer.ts` and `lesson-shell.ts` write **zero** mastery delta / `mastery_observations` for `keyed_no_mastery` steps.
  - All other Muse slots (`s2, s4, s5, s6, s8`) stay strictly `unscored`.
- **Alternative (if owner declines a separate technique check):** Exempt `tutor === "muse"` from the keyed `s7` requirement so Muse's `s7` stays `unscored` with `masteryDelta === 0`.
- **Files:**
  - `packages/lesson-shell/src/generated-activity.ts`
  - `packages/lesson-shell/src/types.ts`
  - `services/learning-svc/src/routes/lesson-shell.ts`
  - `services/learning-svc/src/services/web-mastery-writer.ts`
  - `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py`

---

## 3. Gate B Approval Lines (Each Item Numbered Separately)

### Database Migrations
- **None (0 migrations).** `experienceVersion` and `activityContractVersion` are stored in `lesson_sessions.session_data` (`jsonb`), per-tenant overrides already live in `district_settings.feature_overrides` (`jsonb`), and V2 reserve/cache isolation uses existing `prompt_version` and `activity_plan` (`jsonb`) columns.

### New Routes
- **None (0 new routes).** Reuses `GET /api/users/me/flags`, `GET /api/learner/stage-config`, `POST /api/lessons/prepare`, and `POST /api/lessons/:sessionId/reconcile`.

### Permission Changes
- **None (0 permission changes).** Tenant flag writes remain behind existing `flags.manage` (`PATCH /api/admin/tenants/:tenantId/flags/:flagKey`); `GET /api/learner/stage-config` remains authenticated `learner`-only.

### Contract & Schema Changes (Owner Approval Required)
1. **D7-B1 (Bootstrap response contract):** Add `learnerExperienceV2: boolean` to `GET /api/learner/stage-config` response (`apps/web/src/app/api/learner/stage-config/route.ts`), resolved per authenticated learner's tenant from `identity-svc` `/api/users/me/flags` with `AIVO_KILL_LEARNER_EXPERIENCE_V2` kill-switch and fail-closed `false`.
2. **D7-B2 (Client capability & session pinning contract):** Add optional `learner_experience_v2?: boolean` and `supported_activity_contract?: "v1" | "v2"` to `ClientCapabilities` on `POST /api/lessons/prepare` and `POST /api/lessons/:sessionId/reconcile`, and pin `experienceVersion: "v1" | "v2"` in `lesson_sessions.session_data` so in-flight sessions never switch mid-lesson.
3. **D7-B3 (Activity contract v2 & 18 new template IDs + 11 `@2` tags):** Add `generated-activity/v2` and register the 18 new `@1` template IDs and 11 `@2` versions in `packages/lesson-shell` and `services/ai-svc` (keeping all 11 `@1` tags intact and keeping the 9 example-less tags `plannerEnabled: false` until reviewed examples exist).
4. **D7-B4 (Two-selection-slot cap & reserve policy):** Enforce `selectionSlotCount(plan) <= 2` on V2 plans and V2 reserve/cache claims; regenerate compliant V2 plans for the 26 eligible fixtures, keep the 6 homework plans and all in-flight sessions on V1, and fall back to approved V1 reserve rows (pinned as V1) on V2 generation miss rather than trimming cached plans.
5. **D7-B5 (Spark K–5 band extension):** Allow `predict-first@2` (Spark K–5: 1 object, 2 zones, unscored) and `read-the-results@2` (Spark/Nova K–5: 2–4 whole-number readings, max 10/20, unique extremum) in `k5` while keeping `@1` bands unchanged.
6. **D7-B6 (Muse scoring rule):** Approve `scoring: "keyed_no_mastery"` (`masteryDelta === 0`, gentle `"tried"` feedback, zero `mastery_observations`) for Muse's `s7` observable technique-order check (`put-in-order@2`), OR approve the alternative of allowing `s7` to be `unscored` for Muse.
7. **D7-B7 (Prompt/cache version bump for V2):** Bump V2 lesson-shell prompt/contract version in `services/learning-svc/src/services/lesson-script-versions.ts` and `services/ai-svc/src/ai_svc/prompts/versions.py` so V2 cache cells never collide with V1 rows (V1 pin unchanged).

---

## 4. Test Plan (Failing First)

Every test below is written to fail on current `claude/611-switch-on` before implementation:

1. **Bootstrap eligibility (`apps/web/src/server/services/learner-stage-config.test.ts`):** Verify `GET /api/learner/stage-config` returns `{ learnerStageV1, learnerExperienceV2 }`; returns `learnerExperienceV2: false` when tenant flag is off, when `AIVO_KILL_LEARNER_EXPERIENCE_V2=true`, when `identity-svc` returns 500/timeout, or for non-learner sessions; returns `true` only when tenant flag is on and not killed.
2. **Session pinning & capability fail-closed (`services/learning-svc/tests/v2-eligibility-pinning.test.ts`):** Verify `prepare` pins `experienceVersion: "v2"` only when tenant flag is on AND `clientCapabilities.learner_experience_v2 === true`; older client omitting capability gets `"v1"`; flipping the tenant flag or kill switch mid-lesson does NOT change `GET`/resume/answer/representation projection for an already-started session.
3. **18 new templates + 11 `@2` versions + answer-key isolation (`packages/lesson-shell/tests/generated-activity-v2.test.ts` + `services/ai-svc/tests/test_lesson_shell_activities_v2.py`):** Verify all 18 new IDs and 11 `@2` versions validate, strip answer keys on client projection, check deterministically on server, keep all 11 `@1` readers working, and reject the 9 example-less tags from planner output while `plannerEnabled: false`.
4. **Two-selection cap & reserve handling (`packages/lesson-shell/tests/v2-selection-cap.test.ts` + `services/learning-svc/tests/v2-reserve-claim.test.ts`):** Verify V2 planner produces `selectionSlotCount(plan) <= 2` across all 26 regenerated fixtures; V2 validator rejects any V2 plan with `> 2` selection slots; V2 `prepare` skips V1 reserve rows exceeding the cap and either generates a V2 lesson or serves an approved V1 reserve pinned as `"v1"` without mutating/trimming the row.
5. **Spark K–5 band (`packages/lesson-shell/tests/v2-spark-band.test.ts` + `services/ai-svc/tests/test_lesson_shell_activities_v2.py`):** Verify `predict-first@2` accepts `k5` for Spark only (1 object, 2 zones) and rejects other tutors; `read-the-results@2` accepts `k5` for Spark (`<= 10`) and Nova (`<= 20`) and rejects ties or out-of-range values; `@1` tags still reject `k5`.
6. **Muse scoring (`packages/lesson-shell/tests/v2-muse-scoring.test.ts` + `services/learning-svc/tests/v2-muse-mastery.test.ts`):** Verify Muse `s7` rejects `masteryDelta > 0`, returns gentle `"tried"` feedback (no `"incorrect"`), and writes zero rows to `mastery_observations`.

---

## 5. Defaults and Rollback Without Data Loss

- **Off by default:** `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` remains `"false"` in base and production manifests (`infra/k8s/web/base/feature-flags-configmap.yaml`, `infra/helm/aivo-service/values-production-learning-svc.yaml` until explicitly approved for switch-on), no tenant override is set in `district_settings.feature_overrides`, and the 9 example-less V2 templates stay `plannerEnabled: false`.
- **Turning V2 off without data loss:**
  1. Set `AIVO_KILL_LEARNER_EXPERIENCE_V2=true` (instant pod-wide kill) or `PATCH /api/admin/tenants/:tenantId/flags/learnerExperienceV2` to `false` (per-tenant rollback).
  2. All new `prepare` calls immediately resolve `experienceVersion: "v1"` and serve `generated-activity/v1` templates from existing V1 cache and reserve rows (which were never mutated or trimmed).
  3. Because all `@1` and `@2` readers remain registered in `ACTIVITY_TEMPLATES`, any learner already mid-lesson in a pinned V2 session finishes cleanly without losing `lesson_sessions`, `lesson_shell_events`, or `lesson_session_summaries` rows, and their completed artifacts remain readable in My Work and adult dashboards.
