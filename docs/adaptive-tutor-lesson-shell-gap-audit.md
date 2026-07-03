# Adaptive Tutor Lesson Shell — Gap Audit

> Audit date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Source of truth for the target experience: `design_handoff_lesson_shell/` (specs 00–05 + `lesson-data.js`).
> Companion doc for the Python-runtime scope decision: `docs/python-learning-runtime-gap-audit.md`.

## Root cause of the chat-only tutor experience

Tapping a tutor at `/learner/stage/[tutorId]` produced a generic chat screen because of a
**pipeline shape problem, not a missing pipeline**:

1. `TutorStageClient` starts a session with **no topic**
   (`apps/web/src/components/learner/TutorStageClient.tsx` → `useBeatRunner` →
   `api.startLessonSession(learnerId, tutorId, { topic: undefined })`).
2. `POST /api/learning/sessions` (`services/learning-svc/src/routes/sessions.ts`) performs **no
   lesson selection**: every use of `topic` falls back to `` `Introduction to ${subject}` `` —
   hence “Introduction to Mathematics”.
3. `buildStagePlan` (`services/learning-svc/src/services/stageplan-builder.ts`) wraps the
   AI-generated prose in **generic beats**: every teach beat carries the hardcoded prompt
   “Say or tap what stood out to you.” / “Ready to keep going?”, plus one un-graded
   “How did that feel?” check. There is no objective, warm-up, guided practice, adaptive
   practice, check-for-understanding, reflection, or exit ticket.
4. The web renderer (`TutorSurfaceRenderer.tsx`) supports only `choice_grid` and
   `voice_response`, both rendered as chat-ish inputs, and the screen shows a permanent
   composer + quick-reply chips + break card — i.e. a chat window.

Everything around that hole is real and battle-tested (entitlement gates, weekly usage ledger,
brain context fetch, mastery/gradebook/BKT/engagement rollups, parent co-view). The fix is to
replace the *content shape* (generic beats → structured adaptive lesson scripts) and the
*renderer* (chat screen → lesson shell), reusing the surrounding pipeline.

## Architecture decision (what the fix builds on)

- **`packages/lesson-shell`** (new, pure TS): the single engine — `Lesson`/`Step` schema from
  `specs/03-DATA-AND-API.md`, backend-authoritative tutor-shell registry for all 14 tutors
  (keyed by the canonical `TutorKey` from `@aivo/billing-entitlements` — no second identity
  list), versioned lesson-script templates seeded from `lesson-data.js`, lesson selection,
  render-profile composition (accommodation morphing), server-side scoring + hint ladder +
  adaptive continuation, durable shell state machine, and the `SessionSummary` builder.
- **learning-svc** (production backend): new `/api/learning/lesson-shell/*` routes — prepare /
  answer / event / pause / resume / complete / summary — reusing `resolveSessionAccess`,
  the usage ledger, brain-context fetch, and the existing completion rollup
  (mastery folds → gradebook → BKT observations → engagement → co-view).
- **apps/web first-party routes** (`/api/lesson-shell/*`): the same engine against the
  in-process PGlite backend — the repo’s established “real local fallback” (F-10) pattern used
  by `listTutorsForLearner` — so the default (service-less) topology and the black-box e2e
  suite exercise the full loop.
- **brain-svc (Python)**: new versioned tutor-adaptation endpoint deriving the
  `TutorAdaptationProfile` + learner-safe render profile from `brain_states`,
  `learner_profiles` (baseline) and assessment provenance. learning-svc uses it when
  configured, with the engine’s deterministic derivation as the documented fallback.
- **Homework is a mode, not a 15th tutor**: `/learner/homework` intake → detection → subject
  tutor shell in homework mode with guardrails (per `specs/02`).

## Gap table

Format: `Area | Route/API/Component | Expected Behavior | Current Behavior | Gap Type | Required Fix | Test Coverage | Status`

### A. Lesson structure & content

| Area | Route/API/Component | Expected Behavior | Current Behavior | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Lesson schema | (none) | `Lesson`/`Step` types per specs/03 (6 stages, 10 step kinds, hints, `brainWhy`, `masteryDelta`) | Only `StagePlanBeat` (`teach`/`interaction`) with generic prompts | Missing | Add `packages/lesson-shell` schema (Zod) + api-client wire types | Unit (schema round-trip, fixture validation) | Fixed |
| Lesson selection | `POST /api/learning/sessions` | Next lesson chosen from curriculum + mastery + brain + recent sessions | No selection; topic falls back to `Introduction to ${subject}` | Missing | `selectLesson()` in engine + wired into `lesson-shell/prepare` | Unit + integration | Fixed |
| Lesson composition | `stageplan-builder.ts` | Structured 6-stage script; render-profile morphing; no chat-prompt-only lessons | Generic “say what stood out” beats | Stubbed | `composeLesson()` in engine; templates seeded from `lesson-data.js`; script validation rejects chat-only lessons | Unit (morphing matrix) + integration | Fixed |
| Lesson templates (14 tutors) | (none) | Full 6-stage scripts for all 14 tutors + homework mode | Handoff ships deep scripts for 7 (nova, sage, echo, harmony, pixel, compass, homework); other 8 have warm-ups only | Partial implementation | Author full production scripts for spark, chrono, atlas, cadence, vigor, lingua, forge, muse following `specs/02` shell archetypes | Unit (every template validates; every tutor has ≥1 full script) | Fixed |
| Tutor shell registry | `GET /api/learning/lesson-shell/tutors` | Backend-authoritative registry: identity tokens, shell archetype, allowed activities, stages, brain-use | Four parallel tutor lists (billing-entitlements, brand, web lib, tutor-svc modes); none carries shell/pedagogy metadata | Partial implementation | `packages/lesson-shell/registry.ts` keyed by canonical `TutorKey`; alignment test against `TUTOR_CATALOG` | Unit (registry↔catalog alignment) | Fixed |

### B. Session runtime

| Area | Route/API/Component | Expected Behavior | Current Behavior | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Prepare + explicit states | `POST /api/learning/lesson-shell/prepare` | `ready / resume / baseline_required / missing_brain / empty_curriculum / subscription_needed / weekly_limit_reached / tutor_unavailable / learner_inactive` | Create-session 403s exist (quota/subscription/brain-approval/grade) but no baseline/missing-brain/curriculum states; failure default is a generic error or chat fallback | Partial implementation | New prepare route: full gate chain → typed status payload; never a bare chat prompt | Integration + e2e (scenarios C/E) | Fixed |
| Server-side scoring | `POST …/answer` | Hint ladder: right = full Δ; after hint/miss = ½; solve-together = ¼; wrong#1 reveals hint 1; wrong#2 = support mode; check-ins accepted unscored | Client computes `isCorrectResponse` locally; server stores telemetry only | Broken progress update | `scoreAnswer()` in engine, applied server-side in answer route; idempotent by `(stepId, clientEventId)` | Unit (ladder matrix) + integration | Fixed |
| Adaptive continuation | `POST …/answer` | Brain may replace remaining steps (harder/easier/extra guided) | None | Missing | `continueLesson()` in engine returns `replacementSteps` | Unit + integration | Fixed |
| Durable state machine | session rows | `not_started / in_progress / paused / completed / abandoned / blocked / expired_resume`; pause-aware clock; resume ≤ 7 days | `session_status` enum lacks paused; no resume offer; beat cursor only | Partial implementation | Shell state persisted in `sessionData.shellState` (paused/resume/expiry handled by engine); prepare returns `resume` | Unit (transitions) + integration + e2e | Fixed |
| Event log | `POST …/event` | Durable `lesson_events` (hint, read-aloud, break, chat, voice-fallback…) with indexes | `surface-telemetry` heartbeats only; no durable per-event log for lessons | Missing | New `lesson_shell_events` table (packages/db migration + web-local mirror), idempotent writes | Integration | Fixed |
| Breaks | `POST …/event` (break) | Pause session clock; count-only logging; never times out | “Take a break” navigates away to `/learner/calm` mid-lesson, losing the step | No-op button | Break overlay in shell + break events pause the pause-aware clock | Unit (clock) + e2e | Fixed |

### C. Personalization (learning brain)

| Area | Route/API/Component | Expected Behavior | Current Behavior | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Adaptation profile | brain-svc | `TutorAdaptationProfile` (ability, mastery/confidence by skill, scaffolds, pacing, difficulty band) with provenance, versioned | Brain context snapshot is fetched but only `functioning_level_profile.level` is used | Broken learning brain integration | New brain-svc `GET /api/brain/{learner}/tutor-adaptation/{tutor}` (Python, versioned `adaptation-profile-v1`); deterministic engine fallback | pytest + unit + integration | Fixed |
| Render profile (learner-safe) | prepare payload | Flags only (`readAloudAuto, chunking, reducedChoices, largeText, visualsFirst, simplifiedCopy, breakReminders, confidenceGoal`); never diagnoses/IEP labels | Accommodations exist in `brain_states` but never reach the stage | Broken learning brain integration | `deriveRenderProfile()`; leak audit test asserts no clinical labels in payloads | Unit (leak audit) + e2e (scenario B) | Fixed |
| brainWhy transparency | shell canvas | “Why this?” chips with authored learner-safe copy | None | Missing | Composed per-step `brainWhy` from templates + adaptation | Unit | Fixed |
| Brain update after lesson | complete flow | Mastery evidence folds into brain state + BKT when meaningful | Exists for beat counts (`writeSessionMasteryToBrainState`, `emitMasteryObservations`) but never fed per-skill evidence | Partial implementation | Complete route feeds per-skill correctness from shell state into the existing folds | Integration | Fixed |
| Missing brain / baseline gates | prepare | `missing_brain` / `baseline_required` states (specs/04 #03–04) | Only “brain awaiting approval” message string | Missing | Gate chain checks brain presence + `learner_profiles.baselineCompletedAt` | Integration + e2e (scenario C) | Fixed |

### D. Frontend shell

| Area | Route/API/Component | Expected Behavior | Current Behavior | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Lesson shell screen | `/learner/stage/[tutorId]` | Header, 6-stage roadmap, canvas (prompt → visual → activity → feedback → hints → next), support rail (5 tools), talk bar, overlays | Chat screen: prompt bubble + chips + composer + break card | Broken tutor integration | New `LessonShellClient` + component set per specs/01; chat demoted to drawer | Component/unit + e2e | Fixed |
| Activity renderers | canvas | mcq, tap/select, order (tap-to-place), speak (mic + type fallback), teach (chunked), check-in, reflect, exit, intake | `choice_grid` + text inputs only | Missing | Step renderers for all kinds incl. visuals (bars / sentence / scene) | Unit + e2e | Fixed |
| Feedback & hints | canvas | Right/wrong/support banners; hint ladder; “another way”; no harsh failure language | Free-form AI reply bubble | Partial implementation | `FeedbackBanner` + `HintPanel` driven by server verdicts | Unit + e2e | Fixed |
| Chat assist | drawer | Contextual to current step; chips (explain again / example / why); homework guardrail banner | Chat is the whole screen | Broken tutor integration | `ChatDrawer` calling `tutorTurn` with step context | e2e (guardrail policy) | Fixed |
| System states | shell | All 14 states per specs/04 with learner-safe copy | 4 gates + generic error | Partial implementation | `LessonStateScreen` covering the full matrix | Unit (state map) + e2e | Fixed |
| Homework mode | `/learner/homework` | Intake → detection → subject tutor shell in homework mode with guardrails | Separate homework helper flow; stage knows nothing of homework | Missing | Intake screen → `prepare(mode: homework)` → homework script (intake-first, guardrails, submit plan) | Integration + e2e (scenario D) | Fixed |
| Dead placeholder strings | `messages/en.json` `learner.stage.t.*` | No dead demo lesson content | Canned per-tutor prompts unused by any component | Mock data | Remove `learner.stage.t.*` block (all locales) | i18n coverage test | Fixed |
| Hardcoded English | stage header/quota | All learner copy through i18n | “Beat X of Y”, “N minutes left this week”, quota card English inline | Missing (i18n) | New `learner.lesson.*` namespace in all 10 locales; legacy screen strings replaced by shell | i18n coverage test | Fixed |

### E. Entitlements, dashboards, persistence

| Area | Route/API/Component | Expected Behavior | Current Behavior | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Entitlement gates | prepare | Server-side plan/tutor/weekly-minutes enforcement with explicit states | Already enforced (`resolveSessionAccess`, ledger) for the legacy create path | Complete (reused) | Wire the same gates into prepare; map denials to shell states | Existing DB-backed tests + new integration + e2e (scenario E) | Fixed |
| Usage metering | answer/complete | Reserve → heartbeat → reconcile weekly pool | Exists (`reserveUsage`/heartbeat/`completeUsageForLessonSession`) | Complete (reused) | Answer route heartbeats; complete reconciles | Existing + integration | Fixed |
| Session summary | `GET …/summary` | One `SessionSummary` payload (specs/05) for parent/teacher/caregiver/therapist/district | Completion stores XP/quality only; parent modal shows time+focus | Missing | `buildSessionSummary()`; persisted at complete; summary read routes with `requireLearnerAccess`; parent dashboard card | Unit + integration + e2e (scenario A) | Fixed |
| Dashboard freshness | parent/teacher surfaces | Summaries appear after completion | Co-view push + session list exist; no summary card | Partial implementation | `LessonSummaryCard` on parent sessions view (web-local + service paths) | e2e | Fixed |
| Persistence & migrations | packages/db + web-local | Events + summaries durable; indexes on learner/tenant/session/status/time | `lesson_sessions` exists; no shell events/summaries | Missing | Migration `lesson_shell_events` + `lesson_session_summaries` (+ web-local mirror); no destructive changes | Migration CI + integration | Fixed |
| lessonrun audit | `scripts/check-lessonrun-audit.mjs` | New shell passes R1–R10 (real session, telemetry, checked completion) | Allowlists name `TutorStageClient`/`useBeatRunner` | Missing test | Update delegate allowlist to the new hook/component; keep rules green | `pnpm lessonrun:audit` | Fixed |

### F. Safety & accessibility

| Area | Route/API/Component | Expected Behavior | Current Behavior | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Learner-safe language | all shell copy | No clinical labels; struggle framed softly; limits celebrated | Mostly fine on gates; no lesson-level language system | Partial implementation | Copy per specs/04 tone rules; leak audit test | Unit | Fixed |
| Accessibility | shell | Real buttons, focus rings, `role="status"` feedback, progressbar semantics, ≥44px targets, no drag-only, reduced motion | Base screen acceptable; no lesson semantics | Partial implementation | Shell components implement specs/04 §2 annotations | Unit (a11y attributes) | Fixed |
| Voice fallback | speak steps | Voice unavailable → tap/type equivalents, never dead ends | Mic optional in composer only | Partial implementation | `speak` renderer with equal-status type path + `voice-unavailable` state | e2e | Fixed |

## Non-goals in this pass (explicitly out of scope, documented)

- **Mobile (Expo) shell port** — mobile keeps the legacy beat runner against the still-supported
  legacy endpoints; route parity is unaffected (no learner routes added/removed). Tracked as a
  follow-up in `docs/adaptive-tutor-lesson-shell.md`.
- **LLM-generated lesson scripts** — composition v1 is deterministic from authored templates
  (the design handoff’s own seed content). The composer interface is versioned so model-based
  generation can be added behind the same schema + validation.
