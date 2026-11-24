# Tutor Session State Machine & Scoring

The durable lesson-shell state machine: fields, transitions, idempotency, the pause-aware clock, the 7-day resume window, the event log, and the scoring ladder.

> Date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Code: `packages/lesson-shell/src/machine.ts` · `src/score.ts` · runtime: `services/learning-svc/src/routes/lesson-shell.ts` · tables: `packages/db/drizzle/0148_lesson_shell.sql`
> Companions: [adaptive-lesson-api](./adaptive-lesson-api.md) (wire contract) · [lesson-script-schema](./lesson-script-schema.md) · [tutor-entitlement-usage](./tutor-entitlement-usage.md)

The state machine is a set of **pure functions** over `LessonShellState`; the runtime owns persistence (state lives in `lesson_sessions.session_data.lessonShell.state`, web-local mirror in `web_lesson_shell_sessions`). Pure transitions mean retried requests are idempotent and the service and in-process backends behave identically.

## `LessonShellState` fields

| Field | Type | Meaning |
|---|---|---|
| `version` | `1` | State-shape version |
| `mode` | `"lesson" \| "homework"` | Session mode |
| `stepIndex` | `number` | Cursor into `lesson.steps` (first unanswered step) |
| `phase` | `"idle" \| "right" \| "wrong" \| "support"` | Presentation phase after the last answer |
| `attempts`, `hintLevel` | `number` | Per-*current-step* attempt count and stuck-ladder position — reset to 0 on advance |
| `hintsUsed` | `number` | Session-total hints (ladder auto-reveals + "I'm stuck" reveals) |
| `stars` | `number` | Session stars (1 per correct/gentle-accepted scored step) |
| `masteryStart`, `masteryEst` | `number` (0–100) | Mastery estimate at start / running estimate |
| `breaks` | `number` | Break count (count-only; durations never reach adults) |
| `paused`, `pausedAt` | `boolean`, ISO \| null | Clock paused (break or exit-and-save) |
| `activeMs`, `clockAt` | `number`, ISO | Accumulated active milliseconds; wall-clock anchor of the last tick |
| `confidenceStart`, `confidenceEnd` | `string \| null` | Verbatim check-in chip text (ready check-in / reflect-or-exit) |
| `outcomes` | `StepOutcome[]` | One record per advanced step: result, attempts, hintsUsed, deltas, response snapshot, `isCheck`, skillCode, answeredAt |
| `applied` | `Record<stepId, clientEventId>` | The idempotency ledger |
| `startedAt`, `completedAt` | ISO, ISO \| null | Session lifetime |

`initShellState` starts at step 0, `phase: "idle"`, `masteryStart = masteryEst =` the adaptation profile's subject mastery (default 50), clock anchored at now.

## Transitions

| Trigger | Function(s) | Effect |
|---|---|---|
| Answer (advance) | `applyAnswer` | tick clock → capture confidence chips → append `StepOutcome` → `stepIndex+1` (or `completedAt` at the last step) → add stars/scaled mastery → reset `attempts`/`hintLevel` → record `applied[stepId] = clientEventId` |
| Answer (wrong #1) | `applyAnswer` (`advance: false`) | stay on the step: `phase: "wrong"`, `attempts+1`, `hintLevel ≥ 1`, `hintsUsed+1`; **not** written to `applied` — the retry with a new clientEventId scores normally |
| "I'm stuck" | `nextStuckSupport` + `recordHint` | reveal next hint → then `anotherWay` → then encouragement ("Guessing is learning!"); each *reveal* escalates `hintLevel` monotonically and increments `hintsUsed`; the encouragement stage does not |
| Break start / end | `startBreak` / `endBreak` | pause the clock, `breaks+1` / resume: re-anchor `clockAt` **without** adding the paused interval |
| Exit-and-save | `pauseForExit` | like a break but without incrementing `breaks`; session stays resumable |
| Resume | `resumeShell` | unpause and re-anchor the clock |
| Complete | runtime `/complete` | stamp `completedAt` (if absent), reconcile usage, roll up mastery, persist the summary — see [adaptive-lesson-api](./adaptive-lesson-api.md) |
| Abandon | runtime `/abandon` (or `startFresh` on prepare) | session row → `ABANDONED`; `lesson_abandoned` event |

Mastery scaling: authored `masteryDelta`s are scaled by `min(1, 15 / totalPossibleDelta)` so a clean full lesson moves the estimate ~10–15 points regardless of step count (`masteryScale`; scored steps without an authored delta count as 8).

### Adaptive continuation (runtime, not machine)

After an answer lands with **two or more** `support` (solve-together) outcomes in the session, `continueLesson` removes the remaining unanswered challenge practice items (practice steps whose `brainWhy` mentions "challenge") so a struggling learner reaches the check having practiced the core path. The trimmed tail returns as `replacementSteps` in the answer response, and a `difficulty_adjusted` event is logged. Deterministic; no-op when nothing would be dropped.

## Idempotency: `(stepId, clientEventId)`

Every answer carries a client-generated `clientEventId`. `applyAnswer` consults `state.applied`:

- exact `(stepId, clientEventId)` match → `duplicate: true`; the runtime replays a stored verdict (`duplicateAnswerResponse`: last outcome's result/delta, current stars/mastery, feedback "Already saved — nice work!") **without** re-scoring or double-awarding;
- an answer for an already-answered step with a *stale cursor* (offline retry after advance) also replays; an answer for a future step is rejected `409 step_out_of_order`;
- answers after completion replay the completed verdict.

The durable event log is retry-safe independently: a partial unique index on `(lesson_session_id, client_event_id)` plus `onConflictDoNothing` collapses replayed event POSTs to one row.

Covered by `packages/lesson-shell/tests/machine.test.ts` ("is idempotent per (stepId, clientEventId)") and the learning-svc integration test (replay must not double-award stars).

## The pause-aware clock (5-minute clamp)

`tickClock` advances `activeMs` by the wall-clock delta since `clockAt`, **clamped to 5 minutes per gap** — an open, unattended tab cannot inflate time-on-task (the clamp mirrors the usage-ledger heartbeat window, `MAX_HEARTBEAT_SECONDS = 300`). The clock never ticks while `paused` or after completion. Breaks pause it (`startBreak`) and resume re-anchors it (`endBreak`) so the paused interval is never counted. `activeMinutes` (used for the summary's `mins` and the completion `durationSeconds`) reports at least 1 minute.

## The 7-day resume window

`RESUME_WINDOW_DAYS = 7`. `isResumable(state, lesson, now)` requires: not completed, `stepIndex > 0` (real progress), `stepIndex < steps.length`, and `now − startedAt ≤ 7 days`. Prepare surfaces the newest resumable in-flight session for the (learner × tutor × mode) as `status: "resume"` with `{sessionId, stepIndex, lessonTitle, savedAt}`; `resumeSessionId` resumes it onto the exact saved step, `startFresh: true` archives it (`ABANDONED` + `lesson_abandoned{reason:"start_fresh"}`) and prepares anew. `/pause` responds with `resumableUntil = startedAt + 7 days`.

## Durable event log: `lesson_shell_events`

Append-only observability (never correctness — inserts are best-effort and cannot fail the learner): `id, lesson_session_id, tenant_id, learner_id, tutor_slug, event_type, step_id, payload jsonb, client_event_id, created_at`, indexed by session/time, learner/tenant/time, and type/time. The 19 `SHELL_EVENT_TYPES`:

```
lesson_started · stage_started · response_submitted · hint_requested ·
read_aloud_requested · explain_again_requested · another_way_requested ·
break_started · break_ended · voice_fallback_used · chat_message ·
answer_correct · answer_incorrect · scaffold_applied · difficulty_adjusted ·
lesson_completed · lesson_abandoned · lesson_paused · lesson_resumed
```

The runtime writes `lesson_started` (prepare), `response_submitted` + a verdict event (`answer_correct` / `answer_incorrect` / `scaffold_applied`) per answer, `difficulty_adjusted` on continuation, `lesson_paused/resumed/abandoned/completed` on lifecycle, and passes client support events (breaks, hints, read-aloud, chat, voice fallback) through `POST …/event`, which also applies the matching state transition (breaks pause the clock; `hint_requested` walks the stuck ladder and returns the support text).

## The scoring ladder (`scoreAnswer`)

Scored kinds: `mcq, guided, order, speak, exit`. `welcome, checkin, teach, reflect, intake` are always **accepted** unscored (check-ins feed the confidence signal, never correctness). Default full delta: 8 (12 when `isCheck`). The runtime passes `hintsUsed = max(state.hintLevel, request.hintsUsed)`.

| Situation | `result` | Mastery credit | Stars | Reveals | Advance |
|---|---|---|---|---|---|
| Correct, first try, no hints | `correct` | full `masteryDelta` | +1 | — | yes |
| Correct after any hint or prior miss | `correct` | **½** | +1 | — | yes |
| Correct on a `noHintPenalty` check ("show" steps), ≤1 hint, no prior miss | `correct` | **full** | +1 | — | yes |
| Wrong #1 | `incorrect` | 0 | 0 | auto-reveals `hints[0]` (or `anotherWay` if no hints) | **no** — retry the step |
| Wrong #2+ | `support` (solve-together) | **¼** | 0 | correct answer highlighted client-side; reveals next hint + `anotherWay` | yes |
| Speak attempt on a **gentle** tutor (Echo, Harmony, Vigor, Forge) that doesn't match | `accepted` | ½ | +1 | — | yes ("I heard a great try — let's say it together once more.") |
| Any activity on an **unscored_reflective** tutor (Muse) | `accepted` | 0 | 0 | — | yes |
| `exit` step with no `correct` choice (Echo/Harmony feelings exits) | `accepted` | 0 | 0 | — | yes (it's a check-in) |
| `move` step (the movement counter), any tutor and scoring mode, any count or none | `accepted` | 0 | 0 | — | yes (participation; the step's own "done" line only when the count reached the target) |

Speak matching is gentle everywhere: any non-empty transcript sharing a token with `micSeed` (or ≥3 tokens) counts as correct. Feedback strings come from fixed pools (`ENCOURAGE`, `TRY_AGAIN`, `WITH_SUPPORT`) picked deterministically by step id — retried requests produce identical feedback; wrong-answer copy never says "wrong/fail/incorrect".

Tests: `packages/lesson-shell/tests/score.test.ts` (full ladder matrix incl. noHintPenalty, order exactness, gentle speak, Muse, feelings exits, stuck ladder), `tests/machine.test.ts` (transitions, clock, clamp, resume window, confidence capture, mastery band), `services/learning-svc/tests/lesson-shell.test.ts` (server-authoritative ladder over HTTP, replay, pause→resume, completion idempotency).

## Canonical state-name mapping

The runtime's states are split across three layers (durable shell state, DB session status, prepare status) rather than one flat enum. For anyone auditing against the canonical vocabulary:

| Canonical state | Where it lives here |
|---|---|
| `not_started` | no session row yet (prepare not called) |
| `preparing` | inside the prepare gate chain (`tutor_prepare_started` → resolved); DB `CONTENT_GENERATING` on the legacy path |
| `ready` | `PrepareStatus "ready"` + DB `CONTENT_READY` |
| `in_progress` | DB `IN_PROGRESS` + shell `phase: "idle"` |
| `answered` | shell `phase: "right" \| "wrong" \| "support"` (per-answer presentation phase) |
| `paused` | `state.paused = true` via `pauseForExit` (session stays resumable) |
| `break` | `state.paused = true` via `startBreak` (+ `breaks` counter; `break_started/ended` events) |
| `completed` | `state.completedAt` + DB `COMPLETED` |
| `abandoned` | DB `ABANDONED` (`lesson_abandoned` event) |
| `blocked` | the denial `PrepareStatus`es: `subscription_needed`, `weekly_limit_reached`, `learner_inactive` (+ setup gates `baseline_required`, `missing_brain`, `empty_curriculum`) |
| `failed_safe` | `PrepareStatus "tutor_unavailable"` (composition failed loudly — explicit state, never a chat) and, mid-session, the deterministic fallback floor ([tutor-model-provider](./tutor-model-provider.md) §Deterministic fallback) |

The names differ; the semantics are covered. Renaming a shipped durable contract for vocabulary parity would churn every persisted session, so the mapping is documented instead.
