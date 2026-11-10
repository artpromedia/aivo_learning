# teaching-runtime/v1: backend for the teaching-first frontend

This answers the five backend contract requests in the teaching branch's
`docs/teaching-first-frontend.md` ("Backend contract requests"). Owner:
learning-svc (with the web in-process runtime kept in parity). Shared contract:
`packages/lesson-shell/src/teaching-runtime.ts`, exported from
`@aivo/lesson-shell` and `@aivo/lesson-shell/client`.

Nothing here is scored. Independent evidence still comes only from the lesson's
own server-scored steps.

## 1. Picture at lesson start + the learner's choice

**Prepare** (fresh) returns:

```json
"teachingVariant": { "variantId": "train_cargo", "source": "profile_interest", "chosenAt": null }
```

- `variantId` is one of `plain | train_cargo | orange | apple` (`TEACHING_VARIANT_IDS`).
- `source` is one of `profile_interest | learner_choice | plain`.
- The variant is chosen by tutor-svc's interest constraint engine (stop/pause,
  avoid and fatigue rules apply). It picks from a fixed slug list:
  `trains/train/vehicles → train_cargo`, `oranges/orange/fruit → orange`,
  `apples/apple → apple`. Anything else, an opt-out, or an unreachable engine
  gives `plain`. The request body can never choose the picture.
- A server-realized teaching program (Nova 3.NF.A.1) reports the context it
  actually served instead (`trains.* → train_cargo`, `oranges.* → orange`,
  `apples.* → apple`, `neutral.* → plain`).
- `teachingVariant` is `null` when the lesson offers no picture choice. Today
  only Nova lessons do (`TEACHING_PICTURE_TUTORS`).

**Learner choice** ("Change picture" / "Use plain"):

```
POST /lesson-shell/:sessionId/event
{ "eventType": "teaching_variant_chosen", "clientEventId": "…", "payload": { "variantId": "plain", "segmentId": "…" } }
```

The choice is saved on the session as `{ variantId, source: "learner_choice", chosenAt }`.
It is returned on every later resume.

## 2. Durable demonstration cursor

```
{ "eventType": "teaching_cursor", "stepId": "n4", "clientEventId": "…",
  "payload": { "segmentId": "seg-1", "stage": "model", "beat": 3, "variant": "orange" } }
```

- `stepId` is required and must be a step of this lesson (otherwise `409 unknown_step`).
- `stage` is a lowercase name (`/^[a-z][a-z_]{0,31}$/`), e.g. `model`, `guided`,
  `misconception`, `reteach`, `fresh`.
- `beat` is an integer 0–500. `variant` is optional.
- The latest cursor is kept on the session. Resume returns it as
  `teachingCursor: { stepId, segmentId, stage, beat, variant, at }`, so another
  device continues the demonstration instead of restarting it.

## 3. Help history (assistance ledger)

Client-postable, unscored, appended to `SHELL_EVENT_TYPES`:

| eventType | stepId | payload |
|---|---|---|
| `teaching_beat_viewed` | required | `segmentId?`, `beatId?`, `beat?`, `stage?` |
| `teaching_guided_attempt` | required | `segmentId?`, `taskId?`, `pickedCount` (int, required), `correct` (bool, required), `hintIndex?` (0–20) |
| `teaching_misconception_answered` | required | `segmentId?`, `claimId?`, `correct?` |
| `teaching_reteach_viewed` | required | `segmentId?`, `taskId?` |
| `teaching_skipped` | required | `segmentId?`, `stage?` |
| `speak_model_revealed` | required (a `speak` step) | `via?`: `hear_it` or `show_example` |

- A wrong type gives `400 invalid_teaching_payload` with `issues`.
- Unknown keys are dropped, and only the sanitized payload is stored.
- Each event is a durable `lesson_shell_events` row. It is written in the same
  transaction as the session update, and the session's per-step counts move
  only when that row is new. An outbox replay of the same `clientEventId`
  returns `replayed: true` and changes nothing.
- Resume returns `teachingAssistance: { [stepId]: { beatsViewed, guidedAttempts,
  guidedCorrect, maxGuidedHintIndex, misconceptionAnswered, reteachViewed,
  skipped, speakModelRevealed } }`.
- Every teaching event response also carries `teachingVariant`,
  `teachingCursor` and `teachingAssistance`.

## 4. Speak example revealed → modelled, never independent

`speak_model_revealed` on a speak step puts that step on the session's
exposure ledger (`state.adaptive.exposedItemIds`). That is the same ledger
"show me" uses. Any later answer to that step is recorded as
`practice: "guided"` with `practiceReason: "answer_exposed_by_support"`. If a
qualified scorer marks it correct, it gets only the ¼ "shown" credit. Its
`responseInterpretation` carries `modelRevealed: true`. This survives resume.

An "I said it" tap stays participation only (0 credit), and is now labelled
`responseInterpretation.capture: "tap_attestation"`, never observed speech.
Other captures are `transcript`, `typed` and `none`.

## 5. Invalid resume links

When prepare names a `resumeSessionId` that cannot be resumed:

- **A client that opts in** (`acceptsStatuses` includes `"resume_unavailable"`)
  gets HTTP **409**:

  ```json
  { "error": "resume_unavailable", "code": "resume_unavailable",
    "resumeUnavailable": { "requestedSessionId": "…", "reason": "not_found", "recovery": { "action": "start_fresh" } } }
  ```

  Nothing is prepared. To start fresh, the client prepares again with
  `startFresh: true` and no `resumeSessionId`.
- **Any other client** keeps the earlier behaviour (a fresh lesson), but the
  `ready` response now says so:
  `resumeOutcome: { requestedSessionId, status: "not_resumed", reason }`.
- `reason` is one of `not_found | different_tutor | different_mode | completed | ended | expired`.
- Another learner's session, or an id that is not a UUID, is `not_found`. The
  refusal never confirms that someone else's session exists.
- It is a refusal code, not a `PrepareStatus`, so no existing status switch
  changes.

## Frontend wiring (after merging `devin/teaching-batch-1`)

- `useLessonSession` (shared by web and native) exposes `teaching` (the
  server's picture, cursor and help history) and `teachingEvent(type, stepId,
  payload)`. `teachingEvent` validates against the shared contract, applies
  the event locally at once, and sends it through the durable event outbox.
- **Web.** `teaching/ServerCursorBridge.tsx` wraps every studio:
  - it seeds the studio's sessionStorage cursor from the server before
    mount, and never overwrites what this tab already has;
  - it posts cursor moves, picture changes, reteach and skip.
  - `SpeakPanel` posts `speak_model_revealed`.
- **Native.** `ServerTeachingStudio` (in `lessonShell.tsx`):
  - it feeds the server picture and the cursor (`initialCursor`) into the
    studio and posts `onCursorChange` moves;
  - only the fraction and math-scene studios honour the cursor props so far;
  - `SpeakCard` posts the speak reveal.
- **Still open for the frontend:**
  - per-studio `teaching_beat_viewed`, `teaching_guided_attempt` and
    `teaching_misconception_answered`;
  - native cursor props in the other subject studios;
  - opting into `resume_unavailable`, which needs learner copy in the 10
    locales.

## Where it lives

| Piece | File |
|---|---|
| Contract, validation, ledger | `packages/lesson-shell/src/teaching-runtime.ts` |
| Event vocabulary, state, prepare fields | `packages/lesson-shell/src/types.ts` |
| Speech capture labels | `packages/lesson-shell/src/score.ts` |
| Picture decision | `services/learning-svc/src/services/teaching-personalization.ts` (`initialTeachingVariantFor`) |
| Prepare / resume / event routes | `services/learning-svc/src/routes/lesson-shell.ts` |
| Web in-process parity | `apps/web/src/app/api/lesson-shell/[sessionId]/event/route.ts` |

## Tests

- `packages/lesson-shell/tests/teaching-runtime.test.ts` (unit)
- `services/learning-svc/tests/teaching-runtime.integration.test.ts` (real Postgres, 4 cases)
- `apps/web/src/server/__tests__/teaching-runtime-web-local.test.ts` (PGlite)

Runs on 2026-11-09:

| Command | Result |
|---|---|
| learning-svc full test list, fresh migrated Postgres 16 | 1212 / 1212 passed, 0 failed, 0 skipped |
| `packages/lesson-shell` `vitest run` | 685 passed |
| apps/web `vitest run src/lib/lesson-shell src/components/learner/lesson-shell src/server/__tests__` | 298 files · 3112 passed, 6 skipped (real-Postgres suites without `DATABASE_URL`) |
| Typecheck: lesson-shell, learning-svc, web, mobile | clean |
| `db-certification check-manifest` | pass (new suite registered) |

## Not done here

- **Web prepare parity.** The web in-process prepare does not compute a
  starting picture or `resumeOutcome`; only its event route is in parity.
  Production prepare is learning-svc.
- **Picture variants for math-scene kinds and other subjects.** These are a
  content and frontend gap (see the frontend doc); the server vocabulary is
  four pictures.
- **Cross-session picture memory.** A learner's choice is saved per session,
  as requested. It does not change their interest profile.
