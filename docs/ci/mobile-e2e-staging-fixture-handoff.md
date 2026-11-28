---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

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

## Resolution (2026-11-04)

Each item was traced in code and confirmed against staging with a throwaway
parent account (never the CI fixture account; no controller verb was run).

### 1. Lesson content (`content_not_qualified`) — fixture now fails closed; the content gap is real

- The gate is correct. tutor-svc's D02 availability resolves the seed registry
  plus CMS-published packs for the learner's band; the Tutors screen sends the
  family learner detail's `gradeBand` (a label such as `Grade 4`). On staging:
  Nova at `Grade 4` / `g35` → `content.state: unavailable`, Nova at `K` /
  `Grade 2` → `available` (`math-k/1/2-fall-2026`). Every seeded Nova (math)
  pack is PreK–2 (`packages/content-pack/src/seeds`), no CMS math pack exists
  for grades 3–5, and `learner.alpha` is grades 3–5. Tutors with seeded 3–5
  packs are `chrono` (history-3-5) and `forge` (stem-engineering-3-5); neither
  is unlocked for a Pro learner whose only selected subject is music.
- `staging-fixture-controller-core.mts` now proves the contract's lesson tutor
  is startable for the lesson learner through the same two reads the app makes
  (learner detail → availability with that `gradeBand`). `unavailable` /
  `unsupported_band` fails `lesson_tutor.content_qualified` (the alias that
  publishes `MAESTRO_LESSON_TUTOR_SLUG`; fixture revision `r2026-11-04.1`) with
  postcondition `lesson-tutor.content-qualified`, so the run stops at fixtures
  with the gap named instead of three minutes into `learner-lesson-complete`.
  The alias↔env bridge selects that alias only for lanes whose flows read the
  slug, so the gap never reaches the deployment's web convergence subset
  (Deploy #1095 failed journey-evidence while the check lived inside
  `billing.pro_upgrade_subject`, which the web lane selects).
  `staging-fixture-health.mjs` makes the same check (7d-3).
- Still open, by design: making Nova qualified for grades 3–5 means content,
  not fixture data — author seeded `math-3/4/5-fall-2026` packs (the grade-2
  pack is ~840 lines with five-level adaptations, assets and the review chain)
  or publish reviewed CMS packs on staging. Until then the lesson lanes fail
  at the fixture gate, which is the honest state. The app gate and the flows
  are unchanged.

### 2. Onboarding add-learner — the client never sent the idempotency key

- `POST /api/parent/learners` has required an `Idempotency-Key` since
  `acaafe409` (2026-10-30, before `7714c218a`): identity-svc dedupes
  provisioning on it, and the BFF answers 428 `IDEMPOTENCY_KEY_REQUIRED`
  without one. `api.createLearner` (the shared client both the web onboarding
  page and the mobile Onboarding screen call) sent none, so every "Add a
  learner" failed before any service was reached. Confirmed on staging: the
  same POST without a key → 428; the ZIP step is fine (`76063` resolves to
  three districts, `multiple_candidates`).
- `createLearner` now mints one operation key per attempt
  (`mintOperationKey`, `crypto.randomUUID` with a guarded fallback for Hermes)
  and accepts a caller-supplied `idempotencyKey` for genuine duplicate submits
  of the same save. Unit test: `apps/web/src/lib/api/__tests__/create-learner-idempotency.test.ts`.

### 3. Session review — same id space, wrong window

- The parent Sessions screen does not read `/api/learning/sessions`; the
  shared client's `listSessions` reads family-svc
  `GET /api/family/learners/:id/sessions`, which lists the learner's **20
  most recent** `lesson_sessions` rows (newest first) as `ai_lesson` cards. The
  lesson-shell summaries route reports every completed session regardless of
  age, so the fixture kept bridging a completed session that newer lesson
  runs had pushed out of the window: real, complete, unreachable from the
  screen.
- `session.completed_alpha` now verifies the bridged id through BOTH reads
  (completed summary AND listed by the family sessions read) and, when the
  reused session has aged out, converge/preflight create one fresh completed
  session (newest, so it heads the list) instead of accreting a row per run;
  a listed one is reused untouched. Tests cover the aged-out, re-armed and
  idempotent paths.

### Verification

- `node --test scripts/__tests__/staging-fixture-controller.test.mjs` — 163/163 (two lane-scoping regressions added with `r2026-11-04.1`).
- `vitest apps/web/src/lib/api/__tests__/create-learner-idempotency.test.ts` — 3/3.
- Next exact-release lane: expect the onboarding and session-review flows to
  pass, and the lesson lanes to fail at `lesson-tutor.content-qualified` until
  grade 3–5 math content exists.
