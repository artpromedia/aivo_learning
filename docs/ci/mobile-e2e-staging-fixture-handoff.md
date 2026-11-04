# Mobile E2E staging fixture handoff (backend / fixture owner)

These are the failures from exact-release Mobile E2E run 41819158346 on `main` `b549c9b86`. They were already failing before the redesign landed (exact-release `7714c218a`). They are staging data, fixture or backend problems, not app UI problems. The two flows the redesign did break (`deeplink-billing-upgrade-context`, `offline-resume`) are fixed separately in PR #371.

Each artifact path below comes from run 41819158346 (`maestro-android-debug-shard1|2-b549c9b8…`).

## 1. `learner-lesson-complete`, `learner-lesson-complete-recovery` (also tablet API 36 and small-phone API 30 lanes)

- **Symptom:** `id: lesson-root-welcome` never appears. On the Nova tutor card the start button is gated by "Lessons for your level are still being checked".
- **Cause in code:** that string is reason `content_not_qualified`, which the availability resolver returns when `row.content.state === "unavailable"` (`apps/web/src/lib/api/effective-availability.ts`, contract `docs/backend-redteam-2026-10-29/contracts/d02-availability.md` row 6).
- **Ask:**
  - On staging, make the lesson fixture learner's content for `MAESTRO_LESSON_TUTOR_SLUG` (Nova) qualified for that learner's level, so effective availability returns `content.state` ≠ `unavailable`.
  - Make `scripts/ops/staging-fixture-controller-core.mts` verify this. The lesson fixture should fail its health check, not pass, when the tutor's content is unqualified, so the run stops at fixtures instead of 3 minutes into a flow.
- **Do not:** change the app to skip the gate. The gate is correct, fail-closed behaviour.

## 2. `onboarding-school-district-control`, `onboarding-school-external-only`

- **Symptom:** `id: onboarding-district` never appears. The add-learner step shows "Couldn't add the learner — please try again." (`onboarding.addLearner.addError`).
- **Cause in code:** `apps/mobile/src/screens/Onboarding.tsx` `createLearner()` calls `api.createLearner(...)`, then `api.resolveAffiliation({ country: "US", postalCode, gradeLevel })`. Either result being not-OK sets the error. The district card only renders after both succeed.
- **Ask:**
  - Find which of the two calls fails for the onboarding fixture parent on staging, using the BFF/service logs around run 41819158346 shard 1 at 2026-11-04 ~12:25 UTC.
  - Fix the service or the fixture. Likely candidates: the parent's learner-seat/plan limit is already reached because earlier runs' learners were never cleaned up, or the ZIP→district directory isn't seeded on staging.
  - If it's seat exhaustion, the fixture controller should lease and reset that parent's roster before each run.

## 3. `session-review`

- **Symptom:** `scrollUntilVisible id: sessions-row-c91b15a0-6f80-44b3-b0f0-eda1bb07d46c` times out. The parent Sessions screen lists 8 other `sessions-row-*` "Math session" cards for `MAESTRO_LEARNER_ID`.
- **Likely cause (hypothesis — please confirm):** the two sides read different id spaces.
  - The fixture controller (`session.completed_alpha`, around line 3312) publishes `MAESTRO_SESSION_ID` from the lesson-shell summaries route: `api.lessonShell.summaries` / `prepare` / `complete`.
  - The Sessions screen (`apps/mobile/src/screens/ParentSessions.tsx` → `SessionList` in `RoleBits.tsx`) renders `GET /api/learning/sessions?learnerId=…` (`packages/api-client/src/learning/client.ts` `listSessions`).
  - So if a lesson-shell session id isn't returned by `/api/learning/sessions`, the row can never appear.
  - Also check that `learner.alpha` is the same learner as `MAESTRO_LEARNER_ID`, the chip the flow selects.
- **Ask:**
  - Make the fixture publish an id that `/api/learning/sessions?learnerId=$MAESTRO_LEARNER_ID` returns, as a completed `ai_lesson` row that opens `session-review-root`.
  - Or make that route include completed lesson-shell sessions, if that is the intended product contract.
  - Then have the fixture's verify step re-read `/api/learning/sessions`, not only the summaries route.
  - Separately, the duplicate "Math session" rows accumulate across runs: reuse or clean them up.

## Verification

- Re-run the exact-release lane on `main` after the fixes. These 5 flows plus the 3 device-lane lesson jobs should pass without any change to the Maestro YAML.
- Don't weaken or skip the assertions.
