# Homework Implementation Inventory — AIVO-LEARNING-ENTERPRISE-READY

Repo root: `/home/user/AIVO-LEARNING-ENTERPRISE-READY`. Date: 2026-08-25.

This is a historical inventory. The homework adapter's self-regulation
handoff and its feature flag were later retired; see
[`GATE-A.md`](../../homework-helper-2026-11-06/GATE-A.md).

## 1. Big picture — THREE parallel homework stacks

1. **tutor-svc stack (the one the apps actually use).** Web + mobile call tutor-svc
   `/api/tutors/homework/*`, which relays OCR/adapt/chat to **ai-svc** `/api/ai/homework/*`
   and persists `homework_assignments` / `homework_sessions` (Drizzle, `@aivo/db`).
2. **homework-svc stack (newer "self-regulation hub", ADR 0044 companion sessions).**
   Fastify service on port **3065** with its own `/api/homework-sessions` routes, a 4-step
   UNDERSTAND→PLAN→SOLVE→CHECK step engine, its own multi-provider OCR orchestrator, focus
   monitoring, and a `homework.session.completed` NATS event. Reached from ai-svc's adapter
   only behind flag `AIVO_FEATURE_SELF_REGULATION_HUB`; the web BFF consumes its completion
   event. **No web/mobile screen calls homework-svc directly today.**
3. **Lesson-shell "homework mode" (subject tutor stage).** `?mode=homework` on
   `/learner/stage/[tutorId]` runs the canonical Adaptive Lesson Shell with the
   `homework.guided-support.v2` template (`tutorSlug: "homework"`); intake detection via
   `detectHomeworkTutor` (`packages/lesson-shell/src/registry.ts:266`) and
   `selectLesson({mode:"homework"})` (`packages/lesson-shell/src/select.ts`).

## 2. Web routes / screens (apps/web)

| Route | File | Screen |
|---|---|---|
| `/learner/homework` | `apps/web/src/app/learner/(app)/homework/page.tsx` | renders `HomeworkIntakeClient` |
| `/learner/homework/[assignmentId]` | `apps/web/src/app/learner/(app)/homework/[assignmentId]/page.tsx` | renders `HomeworkSessionClient` |
| `/parent/learners/[learnerId]/homework` | `apps/web/src/app/parent/learners/[learnerId]/homework/page.tsx` | parent `HomeworkTab` (reads `api.listLessonRuns`, PIN-gate deep links) |
| `/learner/stage/[tutorId]?mode=homework` | `apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx` | tutor stage, `mode={mode === "homework" ? "homework" : "lesson"}` |
| BFF: `POST /api/lesson-shell/homework/intake` | `apps/web/src/app/api/lesson-shell/homework/intake/route.ts` | subject detection → `{tutorSlug, detectedSubject, confidence, banner}`; RBAC `authorize("learn:participate")` + `assertCanReadLearner`; mirrors learning-svc `/api/learning/lesson-shell/homework/intake` (`services/learning-svc/src/routes/lesson-shell.ts`) |

Key components (`apps/web/src/components/learner/`):
- **`HomeworkIntakeClient.tsx`** (export `HomeworkIntakeClient`) — homework-mode intake:
  camera input (`<input type="file" accept="image/*" capture="environment">`), gallery/PDF
  input (`UPLOAD_ACCEPT = "image/*,application/pdf"`, `MAX_UPLOAD_BYTES = 8MB`), subject
  chips (`SUBJECT_CHIPS`: math/reading/science/other), free-text detect via
  `lessonShellHomeworkIntake` (`apps/web/src/lib/api/lesson-shell`), then
  `router.push('/learner/stage/{tutorSlug}?mode=homework')`. Photo/PDF lane goes through
  `api.uploadHomework` → `/learner/homework/[assignmentId]`.
- **`HomeworkHelperClient.tsx`** (export `HomeworkHelperClient`) — legacy web mirror of the
  mobile Homework flow: photo/gallery/typed input → `api.uploadHomework`; handles the
  subscription-locked 403 (`SUBSCRIPTION_REQUIRED` / `details.locked`) with an
  "ask a grown-up" upgrade modal (`api.requestParentUpgrade`); `SUBJECT_TUTOR` map
  (math→nova, ela/reading→sage, writing→muse, science→spark, history→chrono, coding→pixel,
  social_studies→atlas, arts→cadence, speech→echo, general→nova).
- **`HomeworkSessionClient.tsx`** (export `HomeworkSessionClient`) — working surface: starts
  a real tutor-svc session (`api.startHomeworkSession`), renders `adaptedProblems`
  (`problemText`/`problemNumber`/`problemChoices` accessors tolerate both adapted and raw
  OCR shapes), guided chat via `api.sendHomeworkMessage(sessionId, text, locale)`,
  "I'm all done" via `api.completeHomeworkSession(sessionId, {problemsAttempted})` →
  `xpEarned`. Test ids: `homework-session-root`, `homework-session-problems`,
  `homework-session-save-exit`.

Web API client (`apps/web/src/lib/api/index.ts:657-690`): `listHomework`, `uploadHomework`,
`startHomeworkSession`, `sendHomeworkMessage`, `completeHomeworkSession` — all via service
`"tutor"`; writes never fabricate success (fallback `TUTOR_SERVICE_UNCONFIGURED` /
ref `AIVO-TUTOR-503`).

Contracts (`apps/web/src/lib/contracts/types.ts:1033-1063`): `HomeworkAssignment`
`{id, subject, status, problemCount, adaptedCount?, detectedSubject?, createdAt}`,
`HomeworkProblem` (dual-shape: `problem_number|number`, `adapted|original|problem_text|text`,
`scaffolding`, `choices|extracted_choices`, `visual_supports`, `parent_guide`),
`HomeworkSessionStart` `{sessionId, assignmentId, tutorSku, subject, adaptedProblems}`,
`HomeworkChatMessage`.

## 3. Mobile screens (apps/mobile)

- **`apps/mobile/src/screens/Homework.tsx`** (export `Homework`) — intake: camera via
  `expo-image-picker` (`requestCameraPermissionsAsync`/`launchCameraAsync {base64, quality:0.6}`),
  library pick, typed text → `api.uploadHomework` → hand off to tutor stage with RouteIntent
  `canonicalPath: /learner/stage/{tutorId}?mode=homework` (`navIntent`, ADR 0021). Reads
  `api.listHomework`, `api.listLessonRuns`, `api.getLearnerEngagement`. Same `SUBJECT_TUTOR` map.
- **`apps/mobile/src/screens/HomeworkSession.tsx`** (exports `HomeworkSession`, internal
  `SessionBody`) — assignment-specific session (web parity P-06): consumes RouteIntent
  `homework-session` (address + consumed-once command), same tutor-svc API trio, per-problem
  done-checkboxes (`doneSet`) reported as `problemsCompleted` (more truthful than web),
  typed error recovery via `recoveryFor`/`statusFromResultEnvelope`
  (forbidden/not-found/server-error/offline), unsaved-changes guard
  (`useUnsavedChanges("homework-session", ...)`), **AIVO Focus** protection via
  `useProtectedSession({sessionType: "homework", ...})` (`@mobile/focus/useProtectedSession`).
  Test ids: `homework-session-root`, `-notfound`, `-processing`, `-ingest-failed`,
  `-problems`, `-save-exit`.
- State tests: `apps/mobile/src/__tests__/components/homework-session-states.test.tsx`.

Routing tokens: `packages/nav-registry/src/registry.ts:39-43` — nav id `"homework"`,
route `/learner/homework`, `mobileScreen: "homework"`, labels `learner.nav.homework` /
`mobile.nav.homework`, deepLink `/learner/homework`. `apps/mobile/src/routeParity.ts:44-48` —
`homework: {mobileScreen: "homework", component: "Homework"}`;
`"homework/[assignmentId]": {mobileScreen: "homework-session", component: "HomeworkSession"}`;
parent subview `"learners/[learnerId]/homework"` → `learner-detail` subview `homework`.
Maestro flows: `apps/mobile/.maestro/flows/deeplink-homework-assignment.yaml` (+ `-scheme`),
`deeplink-stage-homework-mode.yaml` (uses `MAESTRO_ASSIGNMENT_ID` READY seed).

Offline queue (`apps/mobile/src/lib/offline.ts`): exports `outbox` (`OfflineOutbox`),
`lessonCache`, `assessmentSubmitOutbox`, `brainCorrectionOutbox`, `iepCanonicalCache`,
`flushOutbox`/`startOutboxAutoFlush` (AppState 'active' triggers flush). **Consumers today:
TutorStage lesson completions, assessment submits, brain corrections — NO homework
upload/chat queueing.** `OutboxKind` union lives in `apps/web/src/lib/offline/offlineOutbox.ts`
(closed, web-owned). Homework upload offline = plain error, not queued.

## 4. Backend: tutor-svc (`services/tutor-svc/src/routes/homework.ts`)

Export `registerHomeworkRoutes(app, db)`. Routes (Fastify, schemas in
`services/tutor-svc/src/routes/schemas.ts`: `tutorsHomeworkUploadSchema`,
`getTutorsHomeworkLearnerByLearnerIdSchema`, `getTutorsHomeworkByAssignmentIdSchema`,
`tutorsHomeworkSessionStartSchema`, `getTutorsHomeworkSessionBySessionIdStateSchema`,
`tutorsHomeworkSessionBySessionIdMessageSchema`, `tutorsHomeworkSessionBySessionIdCompleteSchema`,
`getTutorsHomeworkParentByParentIdSchema`):

- `POST /api/tutors/homework/upload` — auth (`extractAuth`: Bearer or `access_token` cookie →
  `verifyJWT`), `verifyLearnerOwnership` (learner self via `sub`/`learnerId` claim, parent,
  tenant-scoped DISTRICT_ADMIN, PLATFORM_ADMIN), relays to ai-svc `/api/ai/homework/ocr`
  (header `X-Internal-Auth: INTERNAL_AI_TOKEN`), maps `detected_subject` →
  `SUBJECT_TO_SKU` (MATH→`ADDON_TUTOR_MATH`, ELA/SCIENCE/HISTORY/CODING likewise);
  **legacy per-SKU sub check `checkSubscription(tutorSubscriptions)`** → 403
  `{error:"Subscription required", locked:true, requiredSku, detectedSubject}`; then
  `/api/ai/homework/adapt` with `fetchBrainContext` brain context; inserts
  `homeworkAssignments` with `status: rawProblems.length>0 ? "READY" : "FAILED"`,
  `homeworkMode: functioningLevel`. Audit `TUTOR_HOMEWORK_SUBMITTED`.
- `GET /api/tutors/homework/learner/:learnerId` — last 20 assignments (summary shape).
- `GET /api/tutors/homework/:assignmentId` — full assignment (ownership check).
- `POST /api/tutors/homework/session/start` — **entitlement gate**:
  `checkLearnerSessionAccess({db, learnerId, tenantId, tutorKey: getTutorKeyForTutorSku(sku)})`
  from `services/tutor-svc/src/lib/entitlements.ts` (403 `sessionDenialPayload(gate.access)`);
  Free plan = ELA+Math within weekly pooled quota, metered via `meterTutorSessionStart`
  (`sourcePlatform: "homework_tutor"`, `@aivo/entitlement-runtime`); records brain provenance
  (`brainIdentityFrom`) + curriculum provenance (`fetchCurriculumContext`,
  `curriculumProvenanceColumns`, migration 0182); inserts `homeworkSessions`; flips
  assignment `IN_PROGRESS`; flag-gated problem-session ledger POST to problem-session-svc
  (`AIVO_FEATURE_PROBLEM_SESSION_LEDGER`, port 3061). Audit `TUTOR_HOMEWORK_SESSION_STARTED`.
- `GET /api/tutors/homework/session/:sessionId/state` — session + assignment + messages.
- `POST /api/tutors/homework/session/:sessionId/message` — appends user msg; flag-gated
  recognizer enrichment (`AIVO_FEATURE_ADVANCED_CONTENT_GENERATORS`): math →
  `math-recognizer-svc /api/math-recognizer/recognize` (port 3062), science →
  `science-solver-svc /api/science-solver/analyze` (3063), attach `analysis` metadata;
  brain + curriculum focus (`HOMEWORK_SUBJECT_TO_FOCUS`, `getActiveCurriculumFocus`
  fallback); relays to ai-svc `/api/ai/homework/chat`; flag-gated responsible-AI
  (`AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS` → `responsible-ai-svc /api/responsible-ai/evaluate`,
  warn mode); usage heartbeat `heartbeatUsageForLessonSession`. Audit
  `TUTOR_HOMEWORK_HINT_REQUESTED`.
- `POST /api/tutors/homework/session/:sessionId/complete` — stats (`hintsUsed` = count of
  assistant messages), `completionQuality = completed/attempted` (fallback messages/10),
  `completeUsageForLessonSession`, assignment → `COMPLETED`, mastery write-back to
  learning-svc `POST /api/learning/gradebook/update` (skill `homework_{subject}`,
  `xpEarned = min(completed*10, 50)`, internal token headers). Audit
  `TUTOR_HOMEWORK_SESSION_COMPLETED`.
- `GET /api/tutors/homework/parent/:parentId` — per-child assignment digests. The parent's own
  list (`sub === parentId`). A `PLATFORM_ADMIN` / `DISTRICT_ADMIN` read is an audited
  drilldown: `x-support-reason` is required; a district admin must share the parent's tenant
  and is served only that district's unreleased learners; one `TUTOR_SUPPORT_ACCESS_READ` row
  is written per child served before any assignment is read (503 if it cannot be written).
  Every other caller, including a caregiver grant, co-parent seat or teacher link on one of
  the children, is refused (403).

Env: `AI_SVC_URL`, `BRAIN_SVC_URL`, `LEARNING_SVC_URL`, `INTERNAL_AI_TOKEN` (prod fail-fast),
`PROBLEM_SESSION_SVC_URL`, `MATH_RECOGNIZER_SVC_URL`, `SCIENCE_SOLVER_SVC_URL`,
`RESPONSIBLE_AI_SVC_URL`.

## 5. Backend: ai-svc (`services/ai-svc/src/ai_svc/`)

`routes/homework.py` — router prefix `/api/ai/homework`, guard `X-Internal-Auth`
(`INTERNAL_AI_TOKEN`, hmac.compare_digest):
- `POST /ocr` → `vision/ocr_processor.py` `process_ocr` (Gemini Vision primary, GPT-4o
  fallback via LiteLLM `VISION_MODEL_PRIORITY`; returns `ExtractedDocument` with
  `problems[] {number, problem_text, problem_type MCQ|SHORT_ANSWER|EQUATION|WORD_PROBLEM,
  extracted_choices, detected_equations_latex, student_answer}`, `detected_subject`).
- `POST /adapt` → `vision/homework_adapter.py` `adapt_homework` — functioning-level
  adaptations (STANDARD/SUPPORTED/LOW_VERBAL/NON_VERBAL/PRE_SYMBOLIC); flag-gated
  fire-and-forget forward to homework-svc `/api/homework-sessions`
  (`AIVO_FEATURE_SELF_REGULATION_HUB`, `HOMEWORK_SVC_URL` default :3065).
- `POST /chat` — `_HOMEWORK_AGENT_SYSTEM_PROMPT` (Socratic, "NEVER give direct answers",
  worked example after 2-3 hints — **prompt-level hint policy, not a coded ladder**);
  prompt-injection guard (`detect_prompt_injection`, deterministic `injection_redirect`),
  quality gate (`run_quality_gate`; safety/PII failures replaced by `safe_chat_fallback`),
  responsible-AI eval (catches `final_answer_before_attempt` — evaluator at
  `services/responsible-ai-svc/src/services/homework-integrity-evaluator.ts`,
  export `evaluateHomeworkIntegrity`), language directive re-appended after wrapper.
- `vision/subject_detector.py` — regex subject classifier, `VALID_SUBJECTS`
  {MATH, ELA, SCIENCE, HISTORY, CODING, OTHER}, `SUBJECT_TO_SKU`.
Tests: `services/ai-svc/tests/test_generate_homework_auth.py`, `test_homework_adapter_grade.py`.

## 6. Backend: homework-svc (`services/homework-svc/`, port 3065)

- `src/server.ts` `buildApp` — `registerEnterpriseAuthHook` (INTERNAL_SERVICE_KEY),
  rate limit 120/min, `registerConfiguredEngines(defaultOcrOrchestrator)`.
- `src/routes/homework-sessions.ts` — export `registerHomeworkSessionRoutes(app, db, eventPublisher)`:
  - `POST /api/homework-sessions` (learnerId+subject; optional `profile`, and
    **Classroom Sync ADR 0044** `sourceItemId` → `resolveSourceContext` over
    `externalLearnerAssignments`/`externalClassworkItems`/`externalContentAlignments` →
    persisted `sourceContext` with `mode: "authoritative"|"supplemental"`; queue entry →
    `SELECTED` in `learnerInstructionalQueue`). Audit `HOMEWORK_SESSION_STARTED`.
  - `POST /:id/step` — `nextStep` on step state machine.
  - `POST /:id/answer` — per-problem `{problemId, correct, skill?}` grading seam →
    mastery signals. Audit `HOMEWORK_ANSWER_RECORDED`.
  - `POST /:id/focus-check` — `observeFocus` + `recommendSelfRegulationPrompt`.
  - `POST /:id/complete` — publishes `homework.session.completed`
    (subject `aivo.events.homework.session.completed` via `@aivo/events` `subjectFor`;
    payload `HomeworkSessionCompletedPayload {sessionId, learnerId, subject,
    problemsAttempted, problemsCorrect, masteryUpdates, completionQuality, xpEarned,
    durationSeconds}` — `packages/events/src/index.ts:325`). Default publisher is in-memory
    (`InMemoryHomeworkEventPublisher`); NATS via `HOMEWORK_EVENTS_NATS_URL`.
    **Only consumer: web BFF durable consumer `homework-mastery-writeback`**
    (`apps/web/src/server/services/homework/homeworkEvents.ts` — exports
    `applyHomeworkMastery`, `registerHomeworkMasteryConsumer`; writes web-local
    `brain_states.masteryLevels`, publishes `MASTERY_UPDATED` + `XP_EARNED`, FERPA audit).
  - `GET /learner/:learnerId/recent`.
  - Test seams: `clearHomeworkSessionsForTest`, `getHomeworkSessionForTest`,
    `setProblemsForTest`, `createSessionForTest`.
- `src/routes/uploads.ts` — export `registerUploadRoutes(app, provider, db)`:
  `POST /api/homework-sessions/:id/upload` and `/:id/extract` (session-anchored access).
- `src/services/homework-step-engine.ts` — **state machine**: `HomeworkStep =
  "understand"|"plan"|"solve"|"check"|"complete"`, `STEP_ORDER`, `initialStepState`,
  `nextStep`, `isFinalAnswerGuardSatisfied` (no final answer before SOLVE), `summarizeProgress`.
- `src/services/ocr/orchestrator.ts` — `MultiProviderOcrOrchestrator`
  (implements `HomeworkOcrProvider.extract`), engine registry with capability
  `"printed"|"handwritten"`, confidence failover (`minConfidence` 0.5), deterministic
  post-processing (`normalizeMath`/`extractMathExpressions` in `ocr/latex.ts`,
  `detectSubject` in `ocr/subject-detect.ts`, `splitIntoProblems`). Export
  `defaultOcrOrchestrator` (ships with NO engines). Engines:
  `ocr/engines/google-vision.ts` (`GOOGLE_VISION_API_KEY`), `textract.ts` (AWS creds),
  `tesseract.ts` (`TESSERACT_LANG`), wired by `ocr/engines/index.ts`
  `registerConfiguredEngines` (env-driven `isAvailable`).
- `src/services/homework-profile-adapter.ts` (`adaptHomeworkForProfile`, `HomeworkProfile`),
  `focus-monitor.ts` (`observeFocus`, `FocusSignals`), `self-regulation-recommender.ts`.
- `src/lib/session-store.ts` — `HomeworkSessionRecord` (incl. `sourceContext`, `problems[]`
  with `attempted`/`correct`), persistence to `homework_assignments`+`homework_sessions`
  (`persistHomeworkSessionStart/State`, `loadHomeworkSessionState`, `listHomeworkSessionStates`).
- `src/lib/learner-access.ts` — `requireLearnerAccess`, `readClaims`; roles: learner self,
  parent, tenant-scoped TEACHER/CAREGIVER/THERAPIST/DISTRICT_ADMIN/SPED_LEAD/ADMIN, PLATFORM_ADMIN.
- Boot: `src/index.ts` (PORT/`HOMEWORK_PORT` 3065; `assertServiceProductionEnv` DATABASE_URL,
  INTERNAL_SERVICE_TOKEN, INTERNAL_SERVICE_KEY; `assertBootEnv(bootEnvContract)`).

## 7. DB schema (`packages/db/src/schema/homework.ts`)

- `homework_assignments`: subject, `extractedProblems`/`adaptedProblems` jsonb,
  `homeworkMode` (`homeworkModeEnum` = functioning level), `status`
  (`homeworkStatusEnum`, default **PROCESSING**; used values PROCESSING/READY/IN_PROGRESS/
  COMPLETED/FAILED), `detectedSubject`, `subjectConfidence`.
- `homework_sessions`: `homeworkAssignmentId`, `tutorSku`, `messages` jsonb,
  `runtimeState` jsonb, `completionQuality`, `problemsAttempted/Completed`, **`hintsUsed`**,
  `durationSeconds`, brain provenance (`brainStateId`, `brainVersion`,
  `brainApprovalStatus`, `profileRevisionId` — migration 0178), curriculum provenance
  (`curriculumSource`, `curriculumProvenance`, `curriculumVersionId`, `curriculumUnitId`,
  `curriculumObjectiveIds` — migration 0182), `startedAt`/`endedAt`.
- Migration `0051_homework_idempotency.sql`.

## 8. State machines (existing vs designed)

**Implemented:**
- Assignment status: `PROCESSING → READY | FAILED`; `READY → IN_PROGRESS → COMPLETED`
  (tutor-svc writes).
- homework-svc step engine: `understand → plan → solve → check → complete` (+
  `isFinalAnswerGuardSatisfied` gate).
- Lesson-shell machine (`packages/lesson-shell/src/machine.ts`): per-step `hintLevel`,
  `hintsUsed` (`recordHint(state, now, nextHintLevel)`; wrong answer #1 auto-reveals
  `hints[0]`); phases via `applyAnswer`; `hintsUsed` capped 0..9 in summary schema;
  struggle diagnosis `"hint_dependent" | "concept_gap" | "modality_mismatch"`
  (`packages/lesson-shell/src/types.ts:352`).
- problem-session-svc (`services/problem-session-svc/src/services/problem-session-store.ts`):
  session `status: "active"|"completed"|"abandoned"`; attempts carry `hintCount`,
  `eraserCount`, `toolChangeCount`; source union includes `"homework"`.

**Design-only (NOT in code):** `design_handoff_aivo_redesign/README.md` W3 specifies the
homework **item** state machine `not_seen→viewed→attempted→completed /
completed_with_help / skipped / saved_for_later` and **session** machine
`capturing→reviewing→planned→in_progress⇄paused→summarized` — a repo-wide grep finds no
implementation of those tokens.

## 9. Hint ladder — 7-rung status

- **Spec (design handoff, `design_handoff_aivo_redesign/README.md` line 56 + W3 canvas
  `W3 Homework Helper.dc.html`):** "Hint ladders: lesson = 4 rungs; homework = 7 rungs
  (restate → what's known → what's asked → representation → first step → worked example →
  review attempt). Direct answers never." W3 = 16 screens: capture (6 modes) → review
  (pages, OCR confirm, recognition error) → plan → one-problem workspace (7-rung ladder,
  contextual chat, live scratchpad, break) → truthful completion; plus
  camera/permission/offline/subscription states.
- **Implementation reality:** NO 7-rung ladder exists anywhere. Search for
  `hintLadder|hint_ladder|rung` in app/service code only hits the tutor-svc **agent
  degradation ladder** (`AgentLadder` in `services/tutor-svc/src/agent/orchestrator.ts` —
  latency/failure rungs, unrelated to hints). Existing hint mechanics:
  (a) lesson-shell templates carry `hints: string[]` capped at **≤3 per step**
  (`packages/lesson-shell/src/types.ts:126`) + `anotherWay` reteach — effectively the
  "4-rung lesson" ladder; (b) ai-svc homework chat enforces hint progression **only via
  system prompt** ("worked example after 2-3 hints"); (c) tutor-svc counts
  `hintsUsed` = assistant message count. The 7-rung homework ladder is greenfield.

## 10. Entitlement checks

- Route-level gate (session start): `checkLearnerSessionAccess` /
  `sessionDenialPayload` / `meterTutorSessionStart` in
  `services/tutor-svc/src/lib/entitlements.ts`, built on `@aivo/billing-entitlements`
  (`evaluateTutorEntitlement`, `getTutorKeyForTutorSku`, `isTutorSku`,
  `SUBJECT_TO_SKU` → `ADDON_TUTOR_{MATH,ELA,SCIENCE,HISTORY,CODING}`) and
  `@aivo/entitlement-runtime` (`resolveTutorSessionAccess`, `reserve`,
  `heartbeatUsageForLessonSession`, `completeUsageForLessonSession`). Free tier: ELA+Math
  within weekly pooled seconds; escape hatch `AIVO_ALLOW_UNGATED_TUTORS`;
  `AIVO_PAST_DUE_GRACE_POLICY`.
- Upload-level legacy gate: `checkSubscription` against `tutorSubscriptions` rows
  (per-SKU, owner = parent or caller) → 403 `{locked:true, requiredSku}` consumed by both
  web clients (upgrade modal / "ask a grown-up").
- Mobile Focus entitlement: `useProtectedSession` engages only when policy protects
  `"homework"` and entitlement grants.

## 11. Camera / upload flows

- Web: hidden `<input type="file" capture="environment">` (camera), gallery input, PDF
  accepted only in `HomeworkIntakeClient` (8MB cap); base64 via FileReader
  (`readAsBase64`) → JSON `{learnerId, imageBase64, mimeType}` (no multipart).
- Mobile: `expo-image-picker` camera/library with `base64: true, quality: 0.6`;
  permission-denied → inline error strings (`t("cameraAccess")`/`t("photoAccess")`).
- No chunked/resumable upload, no client-side OCR, no offline queue for uploads.

## 12. E2E / fixtures / audit

- Maestro: `deeplink-homework-assignment[.scheme].yaml`, `deeplink-stage-homework-mode.yaml`;
  staging fixture controller (`scripts/ops/staging-fixture-controller.mts`,
  `scripts/e2e/staging-fixture-health.mjs`) seeds `MAESTRO_ASSIGNMENT_ID` READY assignment;
  tutor-svc fixture helper `services/tutor-svc/src/routes/test-helpers.ts` +
  `tests/homework-fixture-helper.test.ts`.
- Web BFF test: `apps/web/src/server/__tests__/homework-mastery-chain.test.ts`.
- Audit events: `TUTOR_HOMEWORK_SUBMITTED`, `TUTOR_HOMEWORK_SESSION_STARTED`,
  `TUTOR_HOMEWORK_HINT_REQUESTED`, `TUTOR_HOMEWORK_SESSION_COMPLETED` (tutor-svc);
  `HOMEWORK_SESSION_STARTED`, `HOMEWORK_ANSWER_RECORDED`, `HOMEWORK_UPLOAD_RECEIVED`
  (homework-svc `src/lib/audit.ts` `emitHomeworkAudit`).

## 13. Gaps most relevant to a W3 redesign build

1. 7-rung homework hint ladder: spec only; no code. Closest seams: lesson-shell
   `hints[]`/`recordHint` (caps at 3) and ai-svc prompt.
2. W3 item/session state machines (not_seen…saved_for_later; capturing…summarized): spec only.
3. One-problem workspace with scratchpad/break: problem-session-svc has snapshots
   (`ink|diagram|annotation|text|answer`) + `hintCount` per attempt, but nothing homework-UI
   wires it (ledger POST is flag-gated fire-and-forget).
4. OCR review/confirm screen (pages, OCR confirm, recognition error): missing — upload jumps
   straight to READY/FAILED.
5. Offline homework capture queue: missing (outbox exists but closed to homework kinds).
6. homework-svc (4-step engine, focus, companion sessions) has no first-party UI; two
   session stores (tutor-svc `homework_sessions` vs homework-svc records over the same
   tables) must be reconciled for any new build.
