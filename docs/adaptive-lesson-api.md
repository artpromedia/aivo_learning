# Adaptive Lesson Shell — API Contract

Every lesson-shell route (learning-svc + the in-process web mirrors), with request/response shapes from the real schemas, auth expectations, and the brain-svc adaptation contract.

> Date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Contracts: `packages/lesson-shell/src/types.ts` · service: `services/learning-svc/src/routes/lesson-shell.ts` · mirrors: `apps/web/src/app/api/lesson-shell/**` · client: `apps/web/src/lib/api/lesson-shell.ts`
> Companions: [tutor-session-state-machine](./tutor-session-state-machine.md) · [tutor-entitlement-usage](./tutor-entitlement-usage.md) · [lesson-script-schema](./lesson-script-schema.md)

## Transports & auth

| Backend | Base path | Auth | Envelope |
|---|---|---|---|
| learning-svc (production) | `/api/learning/lesson-shell/*` (via web BFF: `/api/bff/learning/api/learning/lesson-shell/*`) | Bearer JWT whose `tenantId` matches the learner's tenant (`requireLearnerAccess`; `PLATFORM_ADMIN` bypasses the tenant match), or internal service headers (`x-internal-service` + `x-service-token`). Unauthenticated → 401 before learner-id resolution (no enumeration). | bare JSON payloads |
| apps/web in-process mirror | `/api/lesson-shell/*` | web session, `authorize("learn:participate")` + `assertCanReadLearner` | `{ "status": "success", "data": … }` / `{ "status": "error", "error": … }` |

The client (`lib/api/lesson-shell.ts`) calls the BFF path first and falls back to the mirror only on setup-degrade codes (`SERVICE_UNCONFIGURED`, `SERVICE_UNREACHABLE`, `SVC_502/503`); it tolerates both envelope styles. **Same engine on both paths — the mirror is never a fixture.**

Route table (each has a same-shape mirror at `/api/lesson-shell/…`):

| Method + path | operationId | Purpose |
|---|---|---|
| `GET /api/learning/lesson-shell/tutors` | `listLessonShellTutors` | Registry: 14 shells + homework mode |
| `POST /api/learning/lesson-shell/homework/intake` | `lessonShellHomeworkIntake` | Deterministic subject detection |
| `POST /api/learning/lesson-shell/prepare` | `prepareLessonShellSession` | Gate chain → composed lesson or explicit state |
| `POST /api/learning/lesson-shell/:sessionId/answer` | `answerLessonShellStep` | Server-side scoring (idempotent) |
| `POST /api/learning/lesson-shell/:sessionId/event` | `recordLessonShellEvent` | Support-tool events (breaks, hints, …) |
| `POST /api/learning/lesson-shell/:sessionId/pause` | `pauseLessonShellSession` | Save a resumable partial session |
| `POST /api/learning/lesson-shell/:sessionId/abandon` | `abandonLessonShellSession` | Archive a partial session |
| `POST /api/learning/lesson-shell/:sessionId/complete` | `completeLessonShellSession` | Reconcile usage, roll up mastery, persist summary |
| `GET /api/learning/lesson-shell/:sessionId` | `getLessonShellSession` | Script + durable state |
| `GET /api/learning/lesson-shell/:sessionId/summary` | `getLessonShellSummary` | One-payload summary |
| `GET /api/learning/lesson-shell/summaries/:learnerId` | `listLessonShellSummaries` | Recent summaries for dashboards |

---

## `GET …/tutors`

```jsonc
{ "tutors": [ /* 14 × TutorShellDefinition, catalog order */ ], "homework": { "slug": "homework", "shell": "Homework desk", … } }
```

## `POST …/homework/intake`

Request `{ "learnerId": "…", "subject": "math"?, "text": "Circle the bigger fraction: 1/3 or 1/4"? }` →

```jsonc
{ "tutorSlug": "nova", "detectedSubject": "Math", "confidence": "keyword",   // "chip" | "keyword" | "fallback"
  "banner": "Math · matches Nova's shelf" }                                  // client i18n prepends "Found it: "
```

## `POST …/prepare`

Request: `{ "learnerId": "…", "tutorSlug": "nova", "mode": "lesson"|"homework"?, "resumeSessionId": "…"?, "startFresh": true? }`. Unknown slug → `404 { "error": "Unknown tutor" }` (never a fallback chat).

Response is a `PrepareLessonResponse`; `status` is one of the nine `PREPARE_STATUSES`:

| Status | Meaning (gate) | Extra fields |
|---|---|---|
| `ready` | lesson composed (or resumed onto the saved step) | `sessionId`, `lesson`, `stepIndex`, `renderProfile`, `shellState`, `usage?` |
| `resume` | a resumable in-flight session exists (≤7 days) | `resume: { sessionId, stepIndex, lessonTitle, savedAt }` |
| `missing_brain` | no `brain_states` row, or not parent-approved | `stateContext.reason: "no_brain_state" \| "pending_parent_approval"` |
| `baseline_required` | lesson mode without a completed baseline (homework mode skips this gate) | `stateContext.subject` |
| `empty_curriculum` | no resolvable grade, or no template for the tutor | `stateContext.reason: "grade_unresolvable" \| "no_lesson_available"` |
| `subscription_needed` | entitlement denial (non-quota) | `stateContext: { reason, planId, remainingSeconds, resetsAt, recommendedPlanId, upgradeAction }` |
| `weekly_limit_reached` | Free weekly pool exhausted | same `stateContext` incl. `resetsAt` |
| `tutor_unavailable` | composition failed server-side | `stateContext.reason: "composition_failed"` |
| `learner_inactive` | learner row missing | — |

Every response carries the `tutor` identity block (`TutorShellIdentity`: slug/name/emoji/subject/color/tint/border/promise/shell — homework mode returns the homework-desk frame with the subject tutor's name/emoji/subject). `ready` example (abbreviated; `lesson` conforms to [lesson-script-schema](./lesson-script-schema.md)):

```jsonc
{
  "status": "ready",
  "sessionId": "9f4…",
  "tutor": { "slug": "nova", "name": "Nova", "emoji": "🔢", "subject": "Math", "color": "#7C3AED",
             "tint": "#F5F3FF", "border": "#DDD6FE", "promise": "We take math one small step at a time.",
             "shell": "Math workspace" },
  "lesson": { "title": "Comparing fractions", "objective": "…", "why": "…", "already": ["Equal parts", "…"],
              "byEnd": "…", "skillCode": "3.NF.d — Compare fractions", "steps": [ /* six-stage script */ ],
              "nextUp": "…", "homeworkTie": null },
  "stepIndex": 0,
  "renderProfile": { "readAloudAuto": false, "chunking": false, "reducedChoices": false, "largeText": false,
                     "visualsFirst": false, "simplifiedCopy": false, "breakReminders": false,
                     "confidenceGoal": false, "voiceSupport": true, "extraWaitTime": false,
                     "supports": [], "brainLine": "I picked this because you're ready for the next step." },
  "shellState": { "stars": 0, "masteryEst": 62, "masteryStart": 62, "hintsUsed": 0, "breaks": 0, "mode": "lesson" },
  "usage": { "usageLimited": true, "remainingSeconds": 3600, "weeklyLimitSeconds": 3600,
             "resetsAt": "2026-07-06T00:00:00.000Z" }        // null on unlimited plans
}
```

## `POST …/:sessionId/answer`

Body (`answerRequestSchema`): `{ "stepId": "n3", "response": {…}, "hintsUsed": 0, "clientMs"?: 4200, "inputMode": "tap"|"type"|"voice", "clientEventId": "uuid" }`. Response payload shapes: `{choiceIndex}` (mcq/guided/exit/checkin), `{order: number[]}`, `{transcript}` or `{text}` (speak), `{acknowledged: true}` (welcome/teach/reflect).

Response (`AnswerResponse`) — first-try correct:

```jsonc
{ "result": "correct", "feedback": "Yes! 1/2 means 1 out of 2 equal parts.",
  "revealHint": null, "revealAnotherWay": null,
  "masteryDelta": 8, "starsDelta": 1, "masteryEst": 64, "stars": 1,
  "advance": true, "nextStepIndex": 3, "replacementSteps": null, "completed": false,
  "usage": { "remainingSeconds": 3540, "exhausted": false } }   // null when unmetered
```

Wrong #1: `{ "result": "incorrect", "advance": false, "revealHint": "<hints[0]>", "feedback": "Good try — let's look again.", "nextStepIndex": <same index> }`. Wrong #2: `{ "result": "support", "advance": true, "revealAnotherWay": "…", "masteryDelta": <¼ credit> }`. Unscored steps: `"result": "accepted"`. `replacementSteps` non-null = adaptive continuation: the client replaces `steps[stepIndex+1..]` ([tutor-session-state-machine](./tutor-session-state-machine.md)).

Errors: `400 invalid_answer` (Zod issues), `404 Session not found` / `unknown_step`, `409 not_a_lesson_shell_session` / `step_out_of_order { expectedStepId }`. Replays of an applied `(stepId, clientEventId)` — and any answer after completion — return `200` with the stored verdict (`feedback: "Already saved — nice work!"`, no re-scoring).

## `POST …/:sessionId/event`

Body (`shellEventRequestSchema`): `{ "eventType": <one of 19 SHELL_EVENT_TYPES>, "stepId"?: "n5", "payload": {}, "clientEventId": "uuid" }`. Event types are listed in [tutor-session-state-machine](./tutor-session-state-machine.md) §Event log. `break_started`/`break_ended` pause/resume the clock; `hint_requested` walks the stuck ladder and answers with the support text:

```jsonc
{ "accepted": true,
  "support": { "kind": "hint" | "another_way" | "encourage", "text": "1/2 means the whole is cut into 2 equal parts." },
  "shellState": { "stars": 1, "masteryEst": 64, "masteryStart": 62, "hintsUsed": 1, "breaks": 0, "mode": "lesson" } }
```

Durable log writes are deduped by `(lesson_session_id, client_event_id)`. `400 invalid_event` on schema failure.

## `POST …/:sessionId/pause` · `/abandon`

Pause: `{}` → `{ "accepted": true, "resumableUntil": "<startedAt + 7 days>" }` (also logs `lesson_paused`). Abandon: `{}` → `{ "accepted": true }`; the session row becomes `ABANDONED`.

## `POST …/:sessionId/complete`

`{}` → runs the completion rollup once (idempotent — a second call returns the same payload without re-folding) and answers:

```jsonc
{ "sessionId": "9f4…", "status": "COMPLETED",
  "summary": {                       // SessionSummary (specs/05 §1) — one payload, five audiences
    "learnerId": "…", "learner": "Maya Shell",
    "tutorSlug": "nova", "tutorName": "Nova", "subject": "Math",
    "lesson": "Comparing fractions", "skillCode": "3.NF.d — Compare fractions",
    "completed": true, "date": "2026-07-03T…", "mins": 12,
    "hintsUsed": 2, "breaks": 1, "stars": 6,
    "masteryFrom": 62, "masteryTo": 74,
    "confidence": { "start": "Sort of", "end": "Got it" },     // verbatim check-in chips
    "flagsUsed": ["Got 2 of 2 show-what-you-know checks right", "Used 2 hints",
                  "Took 1 break and came back", "Explained thinking out loud"],
    "supportsActive": ["Read aloud", "Smaller steps"],          // support names, never clinical labels
    "nextUp": "…", "homeworkTie": null } }
```

Side effects on first completion: usage reconcile → session row `COMPLETED` (`durationSeconds` from the pause-aware clock, `masteryAfter`, `xpEarned = stars × 10`) → brain mastery fold (`writeSessionMasteryToBrainState` with per-step correctness) → web mastery store → BKT observations + recommendation signals (`emitMasteryObservations` / `emitMasterySignals`) → engagement rollup → one `lesson_session_summaries` row (`onConflictDoNothing`) → `lesson_completed` event + co-view publish.

## Reads

- `GET …/:sessionId` → `{ sessionId, status, tutorSlug, mode, lesson, renderProfile, stepIndex, shellState, startedAt, completedAt }` (409 for non-shell sessions).
- `GET …/:sessionId/summary` → `{ sessionId, summary, createdAt }` (404 until completed).
- `GET …/summaries/:learnerId` → up to 20 newest `{ sessionId, tutorSlug, subject, summary, createdAt }` — the feed behind the parent/teacher/caregiver/therapist summary cards (`LessonShellSummariesSection`).

---

## brain-svc: `GET /api/brain/{learner_id}/tutor-adaptation/{tutor_slug}`

The `adaptation-profile-v1` model learning-svc calls during prepare (3s timeout → deterministic engine fallback; see [learning-brain-tutor-adaptation](./learning-brain-tutor-adaptation.md)). Auth: brain-svc `require_auth` — learning-svc calls with `X-Service-Token`; non-parent human reads record a FERPA disclosure (ADR 0042 §5).

`200` → the full camelCase `TutorAdaptationProfile` (server-side only — the learner client never sees it):

```jsonc
{ "learnerTenantId": "…", "tutorSlug": "nova", "subject": "Math",
  "gradeLevel": "3", "targetGradeLevel": "3",
  "currentAbilityLevel": "on_grade", "difficultyBand": "on_grade",
  "masteryBySkill": { "math": 62 }, "confidenceBySkill": {},
  "strengths": [], "needs": [],
  "accommodations": ["read_aloud", "chunking"],                 // machine tokens, server-consumed
  "preferredScaffolds": ["worked_example"], "pacing": "moderate",
  "renderProfile": { /* 10 flags + supports[] + brainLine — the ONLY part forwarded to learners */ },
  "provenance": { "model": { "name": "adaptation-profile", "version": "1" },
                  "brainStateVersion": 4, "baselineAssessmentId": null,
                  "baselineCompletedAt": "2026-06-20T…", "informantAssessments": ["parent"] } }
```

`404` — unknown tutor slug, or the learner has no brain state (learning-svc gates brain absence itself as `missing_brain` before/independently of this call).
