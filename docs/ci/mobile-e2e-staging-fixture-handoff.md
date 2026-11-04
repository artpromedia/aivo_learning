# Mobile E2E staging fixture handoff (backend / fixture owner)

These are the failures from exact-release Mobile E2E run 41819158346 on `main` `b549c9b86`. The lesson-content and session-review failures were already present before the redesign landed (exact-release `7714c218a`) and remain staging data, fixture or backend issues, not app UI problems. The two flows the redesign did break (`deeplink-billing-upgrade-context`, `offline-resume`) are fixed separately in PR #371.

Each artifact path below comes from run 41819158346 (`maestro-android-debug-shard1|2-b549c9b8…`).

## 1. `learner-lesson-complete`, `learner-lesson-complete-recovery` (also tablet API 36 and small-phone API 30 lanes)

- **Symptom:** `id: lesson-root-welcome` never appears. On the Nova tutor card the start button is gated by "Lessons for your level are still being checked".
- **Cause in code:** that string is reason `content_not_qualified`, which the availability resolver returns when `row.content.state === "unavailable"` (`apps/web/src/lib/api/effective-availability.ts`, contract `docs/backend-redteam-2026-10-29/contracts/d02-availability.md` row 6).
- **Ask:**
  - On staging, make the lesson fixture learner's content for `MAESTRO_LESSON_TUTOR_SLUG` (Nova) qualified for that learner's level, so effective availability returns `content.state` ≠ `unavailable`.
  - Make `scripts/ops/staging-fixture-controller-core.mts` verify this. The lesson fixture should fail its health check, not pass, when the tutor's content is unqualified, so the run stops at fixtures instead of 3 minutes into a flow.
- **Do not:** change the app to skip the gate. The gate is correct, fail-closed behaviour.

## 2. `onboarding-school-district-control`, `onboarding-school-external-only` — RESOLVED IN THE FRONTEND

- **Root cause:** Since backend commit `9f6499ffc`, `POST /api/parent/learners` requires an `Idempotency-Key` matching `/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/`; without it, the route returns `428 IDEMPOTENCY_KEY_REQUIRED`. The frontend `createLearner` client omitted the header.
- **Verification:** Reproduced on a fresh staging parent: the request returned 428 without the header and 200 with a valid key. Affiliation resolution through `/api/bff/identity` returned 200 for ZIP `10001`.
- **Fix:** The frontend now sends a required idempotency key and retains the key plus exact request body across uncertain outcomes, replaying that operation before allowing an edited draft to create a new one. Implemented on `devin/1793808636-learner-create-idempotency`.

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
