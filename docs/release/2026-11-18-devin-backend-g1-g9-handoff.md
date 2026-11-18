# Backend → Frontend (Devin) Contract & Payload Handoff — Learner Experience (G1–G9)

- **Audit Baseline (`main`)**: `bd1552a71bc83934d80a9a634fea9d1c72311aad`
- **Backend Branch**: `feat/backend-learner-experience-g1-g9`
- **Shared Contract Package**: `@aivo/tutor-surface-protocol` (`packages/tutor-surface-protocol/src/`)
- **Runtime State-Machine Package**: `@aivo/stage-runtime` (`packages/stage-runtime/src/`)

---

## 1. Shared Schemas, Parsers & V1/V2 Compatibility

All learner-surface wire contracts, Zod runtime parsers, V2→V1 projectors, deterministic ID builders, telemetry sanitizers, and synthetic handoff fixtures are exported from `@aivo/tutor-surface-protocol`:

| Module | Exported Contracts & Helpers | Notes for Web & React Native |
| --- | --- | --- |
| `src/today-v1.ts` | `TodayTasksV1Schema`, `TodayTasksV2Schema`, `TodayDiscoveryProjectionSchema`, `TodayItemAccessSchema`, `TodayItemOfflineSchema`, `TodayEnrichmentOfferSchema`, `TodayLearnerPreferencesSchema`, `projectTodayTasksV2ToV1` | `TodayTasksV1Schema` remains `.strict()` for legacy mobile builds and historic plans. Opt into V2 via `?schemaVersion=2` (or `Accept-Version: 2`) on Today/Mission endpoints. |
| `src/learner-recognition-v1.ts` | `CompletionReceiptV1Schema`, `CompletionReceiptV2Schema`, `LearnerRecognitionProjectionV1Schema`, `LearnerRecognitionProjectionV2Schema`, `GovernedEvidenceOutcomeSchema`, `AccommodationConstructTreatmentSchema`, `projectCompletionReceiptV2ToV1` | `POST /api/learning/lesson-shell/:sessionId/complete` returns both `learnerRecognition` (V1) and `learnerRecognitionV2` (V2). `GET .../recognition?schemaVersion=2` returns V2. |
| `src/learner-stage-v1.ts` | `UncertainRecognitionRecourseSchema`, `LearnerStageCapabilitiesSchema` | Represents non-punitive uncertain handwriting recognition (`draftRetained: true`, `marksWrong: false`) with explicit per-recourse scoring effect (`scored` vs `practice_only`). |
| `src/telemetry-v1.ts` | `ADMISSIBLE_TELEMETRY_FIELDS`, `FORBIDDEN_TELEMETRY_KEYS`, `LearnerJourneyTelemetryEventSchema`, `containsForbiddenTelemetryContent`, `sanitizeLearnerJourneyTelemetry` | Enforces zero leakage of learner free-text responses, raw ink strokes/SVG, audio/transcripts, answer keys, PII, and adult clinical notes on both clients. |
| `src/learner-journey-fixtures.ts` | Canonical synthetic fixtures covering G1–G9 (listed in §3 below) | Validated against strict Zod schemas in `packages/tutor-surface-protocol/src/__tests__/g1-g9-contracts.test.ts`. |

---

## 2. Durable Deterministic Replay & Occurrence Identifiers

Activation, completion, and retention replay keys MUST be derived from the same durable server-issued identifiers so retries across web, iOS, and Android settle idempotently:

1. **Task Occurrence ID (`occurrenceId`)** — `deriveTaskOccurrenceId({ tenantId, learnerId, planId, slotKey, targetKey, versionKey })`
   - Issued by Today (`TodayItemV2.occurrenceId`) and Mission (`taskOccurrenceId`).
   - Pass `taskOccurrenceId` when calling `POST /api/learning/lesson-shell/prepare` (or `POST /api/learn/lesson-shell/prepare`) so the launched `lesson_sessions` row binds immutably to that exact planned occurrence (`assignment` or `targeted` skill) and never cross-credits another task sharing the same tutor slug.
2. **Task Activation Command ID (`commandId`)** — `deriveTaskActivationCommandId({ tenantId, learnerId, occurrenceId, attemptOrdinal })`
   - Pass on prepare/launch retries to deduplicate rapid taps or reconnects.
3. **Completion Receipt ID (`completionId`)** — `deriveCompletionId(tenantId, learnerId, sessionId)`
   - Deterministic UUIDv5-shaped receipt identifier shared across `lesson-shell/:sessionId/complete`, `engagement-svc` recognition grants, `family-svc` celebration/highlights, and Today `TodayItemV2.completionId`.
4. **Retention Replay Op ID (`opId`)** — `deriveRetentionReplayOpId({ tenantId, learnerId, checkId, attempt, choiceId })`
   - Pass as `opId` to `POST /api/learn/retention/checks/:checkId/respond`. Replaying the identical `(actor, checkId, choiceId)` returns `200` with `idempotentReplay: true`; reusing the same `opId` with a different `choiceId` or actor returns `409 Conflict` (`op_id_payload_conflict`).

---

## 3. Shared Synthetic Payload Fixtures (`@aivo/tutor-surface-protocol`)

Import directly from `@aivo/tutor-surface-protocol` (`packages/tutor-surface-protocol/src/learner-journey-fixtures.ts`) for Storybook, component tests, and paired web/mobile E2E harnesses:

- **`FIXTURE_DISCOVERY_HOLD_AWAITING_ADULT`**: `dayStatus: "awaiting_discovery"`, `discovery.status: "awaiting_adult"`, `discovery.launchAllowed: false`, `recoveryAction: "ask_adult"`. Graded lessons are withheld until adult consent/setup completes.
- **`FIXTURE_DISCOVERY_PAUSED_RESUMABLE`**: `discovery.status: "paused_resumable"`, `discovery.launchAllowed: true`, `primary.target: { kind: "discovery", sessionId: "disc-sess-001", action: "resume" }`.
- **`FIXTURE_PLAN_UNAVAILABLE`**: `availability: "unavailable"`, `dayStatus: "unavailable"`, `discovery.recoveryAction: "refresh_plan"` (distinguished from rest days).
- **`FIXTURE_PLAN_PARTIALLY_KNOWN`**: `availability: "partial"`, `dayStatus: "active"` — renders available concrete work while upstream optional sources recover.
- **`FIXTURE_PLAN_REST_DAY`**: `dayStatus: "rest_day"`, `dayCompleteConfirmed: true`, `restDayReason: "family_rest_day"`, with optional unscored `Calm Corner` reset available.
- **`FIXTURE_TWO_SAME_TUTOR_TASKS`**: Two `nova` tasks (`ccss-math.3.NF.A.3a` assignment completed + `ccss-math.3.G.A.1` targeted build still `"ready"`), proving per-`occurrenceId` settlement rather than tutor-slug conflation.
- **`FIXTURE_PLAN_DAY_COMPLETED_WITH_ENRICHMENT`**: `dayStatus: "day_complete"`, `dayCompleteConfirmed: true`, plus `enrichmentOffer` (`kind: "reading_chapter"`, `narrationAvailable: true`, `savedPosition`, `finishAnytime: true`, `affectsMastery: false`, `affectsDailyRequirement: false`).
- **`FIXTURE_ALTERNATIVE_INPUT_AND_OFFLINE_PENDING`**: `primary.access` (`preferredMode: "switch"`, `supportedModes: ["switch", "aac", "tap", "type"]`, `constructEffect: "preserves_construct"`, `source: "adult_floor"`) + `primary.offline` (`state: "pending_validation"`, `grantId`, `supportedActions`) + learner-safe `learnerPreferences` (zero clinical notes).
- **`FIXTURE_RECEIPT_QUALIFYING_MASTERY`**: `masteryStatus: "mastered"`, `evidenceOutcome: "mastered"`, `effortEligible: true`, `masteryCardEligible: true`.
- **`FIXTURE_RECEIPT_SUBCRITERION_PROGRESS_20_TO_21`**: `masteryStatus: "practice-completed"`, `evidenceOutcome: "progress"`, `effortEligible: true`, `masteryCardEligible: false` (prevents premature mastery cards on sub-criterion score bumps).
- **`FIXTURE_RECEIPT_PRACTICE_ONLY_ASSISTED`**: `masteryStatus: "practice-completed"`, `evidenceOutcome: "supported_practice"`, `accommodationTreatment: "construct_altering"`, `masteryCardEligible: false`.
- **`FIXTURE_RECEIPT_DELAYED_PENDING`**: `receipt.masteryStatus: "pending"`, `receipt.evidenceOutcome: "pending_evidence"`, `grant: "pending"`.
- **`FIXTURE_UNCERTAIN_INK_RECOURSE`**: `status: "uncertain"`, `draftRetained: true`, `marksWrong: false`, `allowedRecourses: ["confirm_interpreted", "correct_text", "typed_fallback", "switch_fallback", "rewrite_ink"]`.
- **`FIXTURE_DURABLE_REPLAY_IDS`**: Reference bundle of `occurrenceId`, `activationCommandId`, `completionId`, `retentionReplayOpId`, and V2→V1 projected views.

---

## 4. Endpoint & Method / Status Ownership Matrix

### G1 — Discovery Readiness & Placement Gate
- **Web BFF / Direct Assessment**:
  - `GET /api/assessments/onboarding/:learnerId/projection` (`200` projection; `403` cross-learner/tenant denied)
  - `GET /api/assessments/onboarding/:learnerId/next-action` (`200` readiness state)
  - `POST /api/baseline/:learnerId/{start,respond,pause,finalize}` & `GET /api/baseline/:learnerId/finalization`
- **Today Integration**:
  - `GET /api/learn/plan/today?schemaVersion=2` inspects Discovery readiness before surfacing graded lessons. When policy requires Discovery, `primary.target` is `{ kind: "discovery", action: "start" | "resume" | "hold" }`, and `POST /api/learn/lesson-shell/prepare` rejects direct bypasses to unplaced graded targets (`409 discovery_required` / `awaiting_discovery`).
  - Account/sibling switch on a shared device MUST invalidate client query caches keyed by `(tenantId, learnerId)`.

### G2 — Today Plan, Immutable Task Occurrences & Day Complete
- **Web**: `GET /api/learn/plan/today` (`schemaVersion=1` default; `?schemaVersion=2` returns `TodayTasksV2VM` wrapped with existing composer metadata).
- **Native / Mission Fallback**: `GET /api/learning/learners/:learnerId/mission?schemaVersion=2&tz=<IANA>`.
- **Prepare / Complete Binding**:
  - Pass `taskOccurrenceId` in `POST /api/learning/lesson-shell/prepare` (and web `/api/learn/lesson-shell/prepare`).
  - Completion (`POST .../lesson-shell/:sessionId/complete`) settles only the bound `taskOccurrenceId` and pins civil-day attribution to the occurrence's `civilDay` even if the learner finishes after local midnight.

### G3 — Evidence-Aligned Mastery, Recognition & Path Skill Evidence
- **Lesson-Shell Complete & Receipt**:
  - `POST /api/learning/lesson-shell/:sessionId/complete` → `{ summary, learnerRecognition, learnerRecognitionV2, delivery }`
  - `GET /api/learning/lesson-shell/:sessionId/recognition?schemaVersion=2` → `LearnerRecognitionProjectionV2`
  - `GET /api/learning/lesson-shell/:sessionId/completion-receipt` → `{ sessionId, complete, delivery }`
- **Learner Path Per-Skill Evidence**:
  - `GET /api/learning/learners/:learnerId/adaptive/domains/:tutorSlug/skills?cursor=...&limit=...&state=...`
  - Authenticated learner (`self`) receives learner-safe state labels (`building_foundation`, `needs_different_tool`, `emerging`, `mastered_independent`, `not_assessed`), per-skill `source` (`lesson_evidence` vs `skill_catalogue`), and cursor paging, with all adult/IEP/grade-placement fields stripped.

### G5 — Delayed Skill Retention Checks
- `GET /api/learn/retention/checks/:checkId` → returns equivalent-form prompt/choices (never cloned verbatim when an equivalent form exists; `practice_only` when no reviewed equivalent form exists), prior attempt summary, explanation after response, and retry eligibility without leaking subsequent answer keys.
- `POST /api/learn/retention/checks/:checkId/respond` → body `{ opId, choiceId }`. Fully transactional across check update, scheduling, mastery fold, audit, and immutable `opId` receipt (`200` on success/idempotent replay, `400` invalid choice, `409` conflicting `opId` or concurrent distinct settlement).

### G6 — Learner Accessibility & Delivery Preferences
- `GET / PUT /api/learn/preferences` → persists across restarts, shared-device switches, and web/native (`preferredResponseMode`, `aacEnabled`, `quietCelebration`, `extraWaitTime`, `breakReminders`, `readAloud`, `reducedMotion`, `highContrast`, `largeText`, `dyslexiaFriendlyFont`). Learner responses never include `clinicalNotes` or adult rationale.
- Today items (`TodayItemV2.access`) emit resolved `supportedModes`, `preferredMode`, `readAloud`, `relaxablePacing`, and `constructEffect` (`preserves_construct` vs `alters_construct_practice_only`, e.g., read-aloud on a decoding item).

### G7 — Authoritative Scratch-Pad Handwriting, Recourse & Review
- `POST /api/learning/scratch-pad/sessions` (bind `lessonSessionId` + `beatId` / `lessonStepId`)
- `POST /api/learning/scratch-pad/sessions/:id/strokes` (supports ink & eraser strokes; replay-safe by `strokeId`)
- `POST /api/learning/scratch-pad/sessions/:id/autosave` (`expectedRevision` optimistic concurrency → `409 revision_conflict` on stale revision)
- `POST /api/learning/scratch-pad/sessions/:id/submit` (issues monotonic `artifactRevision`)
- `POST /api/learning/scratch-pad/sessions/:id/recognize` → returns `status: "recognized" | "uncertain" | "unavailable"`. On `"uncertain"` or `"unavailable"`, retains draft (`draftRetained: true`, `marksWrong: false`) and returns `recourse` (`UncertainRecognitionRecourse`).
- `POST /api/learning/scratch-pad/sessions/:id/confirm` → body `{ recognitionId, resolutionMode, confirmedValue? }` issues HMAC-signed `attemptReceipt` (`{ scratchPadSessionId, recognitionId, artifactRevision, receiptDigest }`).
- Pass `scratchPad: attemptReceipt` to `POST /api/learning/lesson-shell/:sessionId/answer`. When `scoringConstruct === "handwriting_strokes_required"` and `resolutionMode` is `typed_fallback` or `switch_fallback`, the step completes as valid participation (`countsTowardMastery: false`) without claiming handwriting mastery.
- `GET /api/learning/scratch-pad/sessions/:id/review` → authorized learner/adult review of submitted work, selected answer, and correction provenance (403 for unauthorized adults; zero leakage of subsequent step answer keys).

### G8 — Earned Offline Availability & Single-Settlement Reconciliation
- `GET /api/learning/offline/catalog?learnerId=...&platform=ios|android|web` (advertises exact platform capabilities; web advertises `limited_web` online-assisted actions rather than claiming full native offline execution).
- `POST /api/learning/offline/grants` (pass `taskOccurrenceId` to bind the device-bound grant to Today's occurrence)
- `GET /api/learning/offline/grants/:grantId/manifest` & `.../assets/:assetPath` (`Range` resumable bytes + SHA-256 verification)
- `POST /api/learning/offline/grants/:grantId/ready` (requires device verification of all required asset digests)
- `POST /api/learning/offline/grants/:grantId/contact` → standing check (`eligible` vs ineligible `occurrence_already_settled`, `grant_revoked`, `grant_expired`, `content_recalled`, `account_relationship_ended`)
- `POST /api/learning/offline/grants/:grantId/reconcile` & `.../complete` → if the bound `taskOccurrenceId` was already settled online (or the grant expired/recalled), learner work is preserved (`outcome: "preserved_unscored"`, `academicCreditAwarded: false`) and zero duplicate mastery/reward events are emitted.

### G9 — Post-Completion Quiet Optional Enrichment
- Embedded directly on `TodayTasksV2VM.enrichmentOffer` once `dayCompleteConfirmed === true` (and `null` beforehand or when entitlement/rights/grade coverage is absent).
- Dedicated routes (web BFF `/api/learn/enrichment...` and service `/api/learning/learners/:learnerId/enrichment...`):
  - `GET .../enrichment?subject=<optionalSubjectKey>` → returns reading chapter / project offer or learner-requested subject availability (`available`, `unavailable_entitlement`, `unavailable_grade_coverage`, `unknown_subject`).
  - `POST .../enrichment/:contentId/progress` → saves cross-device `savedPosition` (`chapter | page | step | milestone`, `index`).
  - `POST .../enrichment/:contentId/done` → `{ declined?: boolean }` finishes or declines immediately with `affectsMastery: false`, `affectsDailyRequirement: false`, `penaltyApplied: false`.

---

## 5. Telemetry Admissibility Contract (Both Clients)

Before emitting any client analytics, RUM breadcrumb, OpenTelemetry span attribute, or crash attachment, pass the event through `sanitizeLearnerJourneyTelemetry(event)` (`@aivo/tutor-surface-protocol`):

- **Admissible fields ONLY**: `schema`, `surface`, `runtime`, `eventKind`, `occurrenceId`, `commandId`, `completionId`, `checkId`, `grantId`, `deviceClass`, `network`, `inputMode`, `evidenceOutcome`, `result`, `elapsedMs` (auto-bucketed to 10ms).
- **Strictly forbidden keys** (rejected at depth by `containsForbiddenTelemetryContent`): `text`, `answerText`, `value`, `responseText`, `transcript`, `audio`, `audioBase64`, `strokes`, `strokesJson`, `vectorJson`, `previewSvg`, `ink`, `interpretedValue`, `interpretedCandidate`, `expected`, `clinicalNotes`, `adultNotes`, `iepNotes`, `learnerName`, `firstName`, `lastName`, `email`, `phone`.
