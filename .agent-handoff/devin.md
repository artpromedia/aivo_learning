# Devin Hand-off — Workstream D: Family Journey Reproduction, Root Cause & E2E Spec

Branch: `devin/journey-e2e` (branched from `main` at `3b5558ef`)

## 1. Local Stack Reproduction (Steps, Seed Data & Commands)

### Prerequisites
- Postgres 16 running on `127.0.0.1:5432` (`postgres:postgres`).
- Workspace dependencies installed and workspace packages built (gitignored `dist/`):
  ```bash
  pnpm install --frozen-lockfile
  pnpm --filter @aivo/audit-svc build
  (cd e2e && npm install --no-package-lock)
  (cd services/brain-svc && python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt)
  ```
- Real multi-service stack (`assessment-svc`, `family-svc`, `data-governance-svc`, `comms-svc`, `brain-svc`, `learning-svc`, `recommendation-svc`, AI stub, real Postgres `aivo_e2e_baseline_readiness` with `baseline-core@v2.0.0` / 321 reviewed items) is booted via `startBaselineStack({ goldenJourney: true, aiStub: true, extraEnv: { E2E_BANK: "v2" } })` in `e2e/utils/baseline-stack/client.ts` (same harness as `e2e/tests/family-golden-journey.e2e.spec.ts`).
- Web app Playwright browser journey is run via:
  ```bash
  CHROMIUM=$(find ~/.cache/ms-playwright -maxdepth 4 -name chrome -type f | head -n 1)
  (cd e2e && E2E_CHROMIUM_PATH="$CHROMIUM" npx playwright test --config=playwright.family-journey.config.ts)
  ```

### Reproduced Seed Data & Sequence
- Tenant: `508bac35-2572-40d9-af97-d6e289add3dc` (premium plan), parent user, learner **Jason** (`56774a28-d594-4714-9d31-9843b47fbb27`, user `e773f839-735d-484f-8e50-facaec13e809`, `grade_level = 6`), COPPA consent granted.
- Step 1: `POST /api/assessments/parent` → `200`.
- Step 2: `POST /api/baseline/:learnerId/start` → 32 `POST /api/baseline/:learnerId/respond` calls → `POST /api/baseline/:learnerId/finalize` → `200` (`adaptiveProfileId: e91dbf69-0060-41ff-abaf-9c4bad6311ca`).
- Step 3: Inspected `GET /internal/discovery/serving/:tenantId/:learnerId` and `GET /api/assessments/onboarding/:learnerId/projection` both **immediately after finalize** and **after full profile review + brain approval**:
  - `POST /api/assessments/learner/:learnerId/profile/revisions/:revisionId/acknowledge` (`decision: "approved"`) → `200`
  - `stack.drainAssessmentOutbox()` + `POST /api/brain/internal/clone-jobs/run-pass` → `200` (`claimed: 2`)
  - `POST /api/brain/:learnerId/approve` (`consent_given: true, rai_acknowledged: true`) → `200`
- Step 4: Inspected `GET /api/family/learner/day-context` as the learner and ran `allocateDayWorkload(...)`.

---

## 2. Root Cause: Why Today Still Shows "Start Discovery" After Discovery Completed

### Verdict
**Root cause is in `apps/web/src/server/services/adaptive-plan/discoveryReadiness.ts` (contract drift against `assessment-svc`'s `AdaptiveOnboardingProjectionV1`), NOT any of hypotheses (a), (c), or (d) — and a bug in how `discoveryReadiness.ts` handles both post-finalize `saved` (hypothesis b's waiting state) and post-approval `acknowledged` states.**

### Live Evidence (HTTP Responses & Postgres Rows)

#### After baseline finalize (before guardian profile review & brain approval)
- `GET /internal/discovery/serving/:tenantId/:learnerId` → `200`:
  ```json
  {"kind":"legacy"}
  ```
- `GET /api/assessments/onboarding/:learnerId/projection` → `200`:
  ```json
  {
    "currentStage": "profile_review",
    "nextAction": "review_profile",
    "baselineRun": {
      "state": "saved",
      "resolution": { "action": "review_profile", "blockerCodes": [] },
      "activeLearningPermitted": false
    },
    "activeBaselineSession": null,
    "readiness": { "canStart": true },
    "guardianReviewStatus": "pending",
    "brainTeachGateStatus": "no_brain"
  }
  ```

#### Even AFTER guardian profile review AND brain approval (all required stages `"complete"`)
- `GET /internal/discovery/serving/:tenantId/:learnerId` → `200`:
  ```json
  {"kind":"legacy"}
  ```
- `GET /api/assessments/onboarding/:learnerId/projection` → `200`:
  ```json
  {
    "currentStage": "brain_approval",
    "nextAction": "start_first_lesson",
    "baselineRun": {
      "state": "acknowledged",
      "resolution": { "action": "start_first_lesson", "blockerCodes": [] },
      "activeLearningPermitted": false
    },
    "activeBaselineSession": null,
    "readiness": { "canStart": true },
    "guardianReviewStatus": "acknowledged",
    "brainTeachGateStatus": "approved_current",
    "stages": [
      { "id": "add_learner", "status": "complete" },
      { "id": "parent_assessment", "status": "complete" },
      { "id": "contributors", "status": "complete" },
      { "id": "official_record", "status": "optional" },
      { "id": "baseline", "status": "complete" },
      { "id": "profile_review", "status": "complete" },
      { "id": "brain_approval", "status": "complete" }
    ]
  }
  ```

#### Postgres rows (`aivo_e2e_baseline_readiness`, learner `56774a28-d594-4714-9d31-9843b47fbb27`, tenant `508bac35-2572-40d9-af97-d6e289add3dc`)
- `adaptive_baseline_sessions`: `1` row — `id = b1ea919d-f866-43cd-8763-6c7b858fbde4`, `status = 'completed'`, `completed_at = 2026-12-04 07:17:00.999`
- `learner_adaptive_profiles`: `2` rows — latest `id = e91dbf69-0060-41ff-abaf-9c4bad6311ca`, `profile_version = 2`, `review_status = 'approved'`, `guardian_review_status = 'acknowledged'`
- `brain_states`: `1` row — `id = 1d86cdd0-e82d-4adf-9ae0-b39a2a8dafc1`, `version = 2`, `approval_status = 'approved'`, `learning_profile_revision_id = e91dbf69-0060-41ff-abaf-9c4bad6311ca`
- `discovery_player_runs`: `0` rows (hence `readDiscoveryServing` returns `{ kind: "legacy" }`)

### Hypothesis Verdict
- **(a) Legacy quiz `/onboarding/baseline` never creates an `assessment-svc` run — DISPROVED.** Navigating to `/onboarding/baseline?learnerId=...` issues an HTTP `307` redirect straight to `/onboarding/baseline-adaptive?learnerId=...`, which creates and finalizes a real `adaptive_baseline_sessions` row (`status = 'completed'`) in `assessment-svc`.
- **(b) Run completed, not finalized/released — PARTIAL SYMPTOM, ROOT CAUSE IS `discoveryReadiness.ts`.** Right after finalize (`state = "saved"`, `guardianReviewStatus = "pending"`), Today should show waiting copy (`"Your parent or teacher is reviewing your learning profile"`, `launchAllowed: false`), NOT `"Start Discovery"`. Worse, even **after** profile review AND brain approval (`state = "acknowledged"`, `brainTeachGateStatus = "approved_current"`, `nextAction = "start_first_lesson"`), Today **still** showed `"Start Discovery"` because:
  1. `assessment-svc`'s `OnboardingBaselineRunState` enum (`services/assessment-svc/src/services/onboarding-projection.ts:102-124`) uses `"saved"`, `"acknowledged"`, `"stale_review"`, `"responses_complete"`, `"finalize_blocked"`, `"running"`, `"paused"`, `"startable"` — **it never emits `"completed"`, `"in_progress"`, or `"awaiting_finalization"`**.
  2. `evaluateBaselineRun` (`services/assessment-svc/src/services/onboarding-projection.ts:390`) computes `activeLearningPermitted: rebaselinePending && brainGate === "approved_current"`, which is **`false`** on a completed first-run (`rebaselinePending === false`).
  3. `readiness.canStart` stays `true` (because prerequisites are satisfied and a rebaseline could be started).
  4. On base commit `3b5558ef`, `discoveryReadiness.ts:171-276` only checked `runState === "completed" && activePermitted`, `runState === "awaiting_finalization"`, `!canStart`, and `runState === "in_progress"`. Both `"saved"` and `"acknowledged"` fell all the way through to line 276 (`status: "learner_ready"`, `launchAllowed: true`) → `composer.ts:1012` rendered **"Start Discovery"** with `href: "/discovery"`.
- **(c) Wrong learner ID or tenant — DISPROVED.** `adaptive_baseline_sessions`, `learner_adaptive_profiles`, `brain_states`, and the learner session all use the exact same `learner_id` and `tenant_id`.
- **(d) Projection read failed and local fallback is stale — DISPROVED.** `GET /api/assessments/onboarding/:learnerId/projection` returned `200 OK` (and internal service token is honored by `assessment-svc`).

### Fix Applied (Owned File)
- **Edited**: `apps/web/src/server/services/adaptive-plan/discoveryReadiness.ts`
  - Maps `activePermitted === true` OR (`runState === "acknowledged"` with `brainTeachGateStatus === "approved_current"` / `resolution.action === "start_first_lesson"` / `nextAction === "start_first_lesson"`) → `status: "complete"`, `activeLearningPermitted: true`, `launchAllowed: false`.
  - Maps `runState` in `{"saved", "acknowledged", "stale_review"}` (awaiting guardian review or brain approval) → `status: "awaiting_adult"`, `blockerCode: "awaiting_guardian_approval"`, `launchAllowed: false` (so Today shows waiting copy, never `"Start Discovery"`).
  - Maps `runState === "responses_complete"` (and `activeBaselineSession.status === "awaiting_finalization"`) → `status: "awaiting_server"`, `recoveryAction: "retry_finalization"`.
  - Maps `runState === "finalize_blocked"` / `"consent_required"` / `"blocked"` / `"evidence_syncing"` → `status: "awaiting_adult"`.
  - Maps `runState` in `{"running", "paused", "in_progress"}` → `status: "paused_resumable"`, reading `activeBaselineSession.sessionId` and `activeBaselineSession.itemsAnswered` (matching `assessment-svc`'s real field names).
- **Unit tests added**: `apps/web/src/server/services/adaptive-plan/__tests__/discoveryReadiness.test.ts` (6 tests covering `saved`, `acknowledged + approved_current`, `acknowledged + pending_review`, `responses_complete`, `paused`, `startable`).
- **Verification**: `pnpm --filter @aivo/web exec vitest run src/server/services/adaptive-plan/__tests__/discoveryReadiness.test.ts src/server/services/adaptive-plan/__tests__/composer.test.ts` → **24 passed (24)**.
- **Optional follow-up for lead** (not edited, outside our ownership): `services/assessment-svc/src/services/onboarding-projection.ts:390` sets `activeLearningPermitted: rebaselinePending && brainGate === "approved_current"`. Consider setting `activeLearningPermitted: brainGate === "approved_current"` (or `(rebaselinePending || (revision != null && guardianReviewStatus === "acknowledged")) && brainGate === "approved_current"`) so upstream also reports `activeLearningPermitted: true` after first-run brain approval.

---

## 3. Today Banners Diagnosis ("Today's plan may be incomplete" & "A grown-up will help choose what comes first")

Note: `readDayContext()` (`apps/web/src/server/services/adaptive-plan/dayContext.ts:31`) fetches from **`family-svc`** (`GET /api/family/learner/day-context`), not `learning-svc`.

### Live Evidence
- `GET /api/family/learner/day-context` for brand-new learner Jason returned `200`:
  ```json
  {
    "version": "learner-day-context/v1",
    "learnerId": "56774a28-d594-4714-9d31-9843b47fbb27",
    "timezone": "UTC",
    "timezoneSource": "unavailable",
    "availableMinutes": null,
    "restDays": [],
    "offlineDays": [],
    "truncated": false,
    "assignments": [],
    "completed": [],
    "completedAssignments": [],
    "projectWork": []
  }
  ```
- Postgres rows: `holiday_learning_preferences` has `0` rows for the learner; `users.timezone` is `NULL`.
- `allocateDayWorkload(...)` returned:
  ```json
  {
    "availableMinutes": null,
    "requiredIds": ["discovery:baseline"],
    "deferred": [{ "id": "discovery:baseline", "reason": "capacity_unknown" }],
    "conflict": {
      "kind": "adult_reprioritization_required",
      "requiredKnownMinutes": 10,
      "unknownRequiredDurations": 0
    }
  }
  ```

### Why Each Banner Appears & Whether It Is Expected
1. **"Today's plan may be incomplete"** (`TodayScreen.tsx:218`, `plan.workloadSourceState !== "live"`):
   - `composer.ts:2351-2355` sets `workloadSourceState: "partial"` whenever `dayContext.timezoneSource === "unavailable"`.
   - `packages/db/src/learner-calendar.ts:28-32` returns `timezoneSource: "unavailable"` whenever neither `holiday_learning_preferences.timezone` nor `users.timezone` is set — which is true for **every brand-new learner**.
2. **"A grown-up will help choose what comes first"** (`TodayScreen.tsx:233`, `plan.workload?.conflict`):
   - `packages/aivo-intelligence-contracts/src/civil-day.ts:133-169` (`allocateDayWorkload`) defers `discovery:baseline` (`required: true`, `minutes: 10`) with `reason: "capacity_unknown"` whenever `availableMinutes === null` (true for every brand-new learner with no `holiday_learning_preferences` row).
   - Line 162 treats **any** deferred required item — including `"capacity_unknown"` — as `conflict: { kind: "adult_reprioritization_required" }`, even though no capacity overflow occurred and there is only one 10-minute Discovery item.
3. **Is this expected for a brand-new learner? NO — both are false-positive product bugs.**
   - **Proposed fix for lead**:
     - Capture browser/parent timezone during family signup or learner creation (`users.timezone` / `holiday_learning_preferences.timezone`), or treat an unconfigured brand-new calendar without a `holiday_learning_preferences` row distinctly from a degraded upstream read (`apps/web/src/server/services/adaptive-plan/composer.ts:2351-2355`).
     - In `packages/aivo-intelligence-contracts/src/civil-day.ts:133-169`, when `availableMinutes === null` (no adult daily cap configured), do not defer required onboarding items as `capacity_unknown` / `adult_reprioritization_required` — or exclude `capacity_unknown` from triggering the adult-reprioritization conflict banner when no daily budget has been set.

---

## 4. Playwright Family Journey Spec & Base-Commit Failures

### Files Added
- `e2e/playwright.family-journey.config.ts`
- `e2e/tests/learner-journeys/family-onboarding-to-today.spec.ts`

### Typecheck
- `cd e2e && npm run typecheck` → **OK** (`tsc --noEmit` + `typecheck-guards.mjs` pass).

### Base-Commit Run Results (`3b5558ef` behavior, assertions unweakened)
Command:
```bash
CHROMIUM=$(find ~/.cache/ms-playwright -maxdepth 4 -name chrome -type f | head -n 1)
(cd e2e && E2E_CHROMIUM_PATH="$CHROMIUM" npx playwright test --config=playwright.family-journey.config.ts)
```

| Test | Result | Exact Assertion & Failure Reason |
|---|---|---|
| **1. parent assessment submit → `/onboarding/contributors` → invite teacher → continue** | **FAIL (expected)** | `expect(page).toHaveURL(/\/onboarding\/contributors/)` failed. In web-only mode without `ASSESSMENT_SVC_URL`, `POST /api/assessments/:id/submit` returned `200` with `syncStatus: "sync_failed"` (holding on `/onboarding/assessment` with `"Saved, but not synced yet"`). With `assessment-svc` running (production), `apps/web/src/app/onboarding/assessment/page.tsx:100` hard-codes `router.push("/onboarding/setup?...")` instead of `/onboarding/contributors`, so `/onboarding/contributors` ("Who should contribute?") is never reached. |
| **2. child PIN sign-in → Today primary card → Start lands on rendered page (status < 400, no 404)** | **PASS in web-only / FAIL with `assessment-svc` (expected)** | In web-only mode (no `ASSESSMENT_SVC_URL` and no `brain_states` row), `resolveLocalDiscoveryState` (`discoveryReadiness.ts:496`) returns `awaiting_adult` (`launchAllowed: false`), so `discovery:baseline` has no Start button and the only actionable item is `reset:calm` (`/learner/calm`, `200`). With `assessment-svc` running (production/staging), `composer.ts:1036` emits `href: "/discovery"` for `"Start Discovery"`, which returns **HTTP 404** (`Page not found`). |
| **3. child Discovery (`/onboarding/baseline`) → profile review & brain approval → child PIN → Today → Start** | **PASS in web-only** | Confirmed `GET /onboarding/baseline?learnerId=...` issues `307` → `/onboarding/baseline-adaptive?learnerId=...`, child PIN login succeeds, and Today loads. With `assessment-svc` running on base commit `3b5558ef`, Today still offers `"Start Discovery"` (`href: "/discovery"`, `404`) after completion because of the `discoveryReadiness.ts` bug fixed in Section 2. |
| **4. signed-in learner visiting unknown URL → 404 → "Go home" returns to `/learner`** | **FAIL (expected)** | `expect(page).toHaveURL(/\/learner\/?$/)` failed — **Received `"http://127.0.0.1:3105/"`**. `apps/web/src/app/not-found.tsx:13` hard-codes `actionHref="/"`, sending the signed-in child to the public marketing page instead of `/learner`. |

---

## 5. Production / Staging Check (Step 4)
No production or staging credentials or access were provisioned in this session, so no production/staging projection call was attempted.

## 6. Owned / Touched Files Check
Only owned files were created or modified:
- `apps/web/src/server/services/adaptive-plan/discoveryReadiness.ts`
- `apps/web/src/server/services/adaptive-plan/__tests__/discoveryReadiness.test.ts`
- `e2e/playwright.family-journey.config.ts`
- `e2e/tests/learner-journeys/family-onboarding-to-today.spec.ts`
- `.agent-handoff/devin.md`

No forbidden files (`composer.ts`, `not-found.tsx`, `apps/web/src/app/onboarding/**`, `apps/mobile/**`, `AdaptiveBaselineRunner.tsx`, `ChoiceGrid.tsx`, `.github/**`, `docker-compose*`) were modified.
