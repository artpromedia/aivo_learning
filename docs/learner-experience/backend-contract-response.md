# Learner experience: backend reply to the frontend contract requests

Backend owner: Set C of `AIVO_Learner_Experience_Work_Orders`. This file answers
the frontend's "frontend → backend contract requests" (R1–R12 and the R7
addendum). Where the merged backend uses different names, those names are given
here and are final unless a row says otherwise.

Status words used below:

- **Merged**: on `claude/awesome-goldberg-kxfzxo`, with tests passing locally.
- **In progress**: being built on that branch now; the shape here is the target
  and will be replaced by the as-built shape when it merges.
- **Not built**: no backend work exists yet.

Nothing in this file has been exercised against a live model, staging,
production or a device.

## Summary

| Request | Status | Backend order | Final name or difference |
| --- | --- | --- | --- |
| R1 listening stimulus | Merged | CR-A | `payload.stimulus` as requested |
| R2 rhythm calibration | Merged | C6 | `bankedResponse.status = "uncalibrated"` |
| R3 practice runner | Merged; returns 503 until the runner is configured | CR-B | route as requested, plus `sourceDigest`; see R3 |
| R4 domain draft restore | Merged | C5, CR-A | resume field is `taskSupport.drafts[stepId]`, not `taskDrafts` |
| R5 work receipt | Merged | C5, CR-A | `workReceipt.status`, not `receipt.disposition` |
| R6 kindergarten artifacts | Merged, photo included (R15) | C13, R15 | `artifactRef` is a `learner-work/v1` reference; a kindergarten photo is `POST …/steps/:stepId/photo`; see R6 and R15 |
| R7 homework confirmation | Merged | C18 | confirm is `POST …/homework/:assignmentId/confirmation`; see R7 |
| R8 coach response shape | Merged | C2, C3 | `coaching.action`, schema verbatim; `coaching.example`; `exampleCards` |
| R9 done without work | Merged | C1 | no per-item receipt; see R9 |
| R10 Today resume target | Merged, opt-in per request | CR-C | `target.resume` and `target.rewards`; see R10 |
| R11 secondary evidence forms | Contract and scorer merged; Grade 8 debugging (C22), Grade 10 planning (C23), Grade 11 calculus (C8) and Grade 12 statistics (C24) serve forms to clients that declare `evidence_form` | C17, then C8, C22–C24 | `step.evidenceForm`; the response rides in `work`; declare `clientCapabilities.evidence_form: true` on prepare; see R11 |
| R12 unscored skip or defer | Merged | C6, CR-A | on `POST …/answer`, not a new route |
| R13 generated studio task | Merged for five of the seven actions; `model` and `observe` are served by the lesson studio (`aivo.lesson.v1`) | C9, B16–B18 | `studioTask`, contract `aivo.studio-task.v1`; sort-into-groups and build-the-model are `board` tasks with named columns (`board.groups`); see R13 |
| R14 studio response, review, resume | Merged | C16, C17 | a `studio` field on `PUT …/task-draft` and `POST …/answer`, not new routes; see R14 |
| R15 kindergarten follow-ups | Merged | R15 (owner decisions A and B) | adult review item type `k_artifact` under `/api/tutor/k-lessons/learners/:learnerId/artifacts`; receipt `review: "reviewed"`; photo under guardian `k_photo_capture` consent, 90-day retention; see R15 |
| Lesson studio (`aivo.lesson.v1`) | Contract and example published; no route yet | LS-1 | bodies are the studio screens' own `Session` and `Work`; see `lesson-studio-contract.md` |
| Homework ink | Merged | B16–B18 follow-up | `PUT`/`GET /api/tutors/homework/session/:sessionId/ink`, `homework-ink/1` strokes, an `ink` `artifactRef` for the work envelope; see "Homework ink" |
| Homework solution reveal (owner decision) | Merged | CR-F | `solutionReveal` on reply, start, resume and state; `POST …/session/:sessionId/solution-reveal` |
| Discovery release hold (owner decision) | Merged | discovery gate | `409 { error: "discovery_review_required", state: "missing_brain" }` on every learner learning surface (homework helper, K lessons, tutor chat, agent lessons, lesson studio, math surface, item serve, holiday items, projects, offline downloads, scratch pad, classroom join, entry checks, enrichment, learning path, lesson-shell supports/explainers/representations/engagement events, co-learning, Speech Buddy, executive-function breakdowns, surface beats/submit, tutor plans); the mission names the hold in `discoveryHold`; see "Discovery release hold" |

## Merged contracts

### Discovery release hold (owner decision)

Owner decision: a learner has no access to learning until discovery is
complete, and the Homework Helper stays behind discovery. The rule is the one
`POST /api/learning/lesson-shell/prepare` and the lesson-shell homework intake
routes already apply.

**Who is held.** A learner in managed discovery: one with a discovery brain
registry row whose discovery profile is not yet approved by the parent (or
whose approval no longer holds: consent withdrawn, an approved brain missing).
The server reads `discovery_brain_gate(tenant, learner)`. A learner with no
registry row (an existing learner) is never held by this rule.

**The reply.** Every held route answers, before anything else is generated,
replayed or written:

```
HTTP 409
{ "error": "discovery_review_required", "state": "missing_brain" }
```

Nothing was started, uploaded, recognised, charged, stored, scored or
replayed. An idempotent retry of a request served before the hold is held
too; it does not return the earlier reply. The body has no `code` field and is
not an `aivo.lesson-error.v1` document.

**Routes that answer it.**

| Service | Routes |
| --- | --- |
| tutor-svc, Homework Helper | `POST /api/tutors/homework/upload`, `POST …/homework/:assignmentId/correction`, `POST …/homework/:assignmentId/confirmation`, `POST …/homework/session/start` (resume included), `GET` and `PATCH …/homework/session/:sessionId/state`, `POST …/session/:sessionId/message`, `GET` and `PUT …/session/:sessionId/work`, `POST …/session/:sessionId/work/rebind`, `POST …/session/:sessionId/solution-reveal`, `POST …/session/:sessionId/complete` |
| tutor-svc, K lessons | `POST /api/tutor/k-lessons/open`, `GET …/k-lessons/:sessionId/steps`, `POST …/steps/:stepId/answer`, `PUT …/steps/:stepId/draft`, `POST …/steps/:stepId/draft/withdraw`, `POST …/steps/:stepId/skip`, `POST …/steps/:stepId/support-evidence`, `POST …/k-lessons/:sessionId/complete` |
| tutor-svc, tutor chat and agent lessons | `POST /api/tutor/session/start`, `POST …/session/:sessionId/message`, `POST …/session/:sessionId/complete`; `POST /api/tutor/agent/session/open`, `POST …/agent/session/:sessionId/turn`, `POST …/agent/session/:sessionId/close` |
| learning-svc, lesson studio | `POST /api/learning/lesson-studio/prepare`, `POST …/delivery`, `POST` and `PUT …/work`, `POST …/check`, `POST …/journey`, `POST …/journey/advance` (see `lesson-studio-contract.md`) |
| learning-svc, lesson shell (already) | `GET /api/learning/lesson-shell/tutors`, `POST …/prepare-request`, `POST …/homework/intake`, `POST …/intake`, `POST …/homework/intake/:intakeId/confirm` and `…/reject`; `POST …/prepare` answers its typed `state: "missing_brain"` with `stateContext.reason: "pending_parent_approval"`; a session made under another release answers `409 discovery_release_changed` |
| learning-svc, math surface | `GET /api/learning/surfaces/math/task`, `POST …/surfaces/math/launch`, `POST …/surfaces/math/attempts/:attemptId/answer` (its idempotent replay included), `PUT …/surfaces/artifacts/:attemptId`, the legacy `GET` and `POST /api/learning/surfaces/:learnerId` |
| learning-svc, item bank and holiday items | `GET /api/learning/domain-items/serve` when a learner calls it or the request names `learnerId` (answering is through the lesson shell's answer route, already held); `GET /api/learning/learners/:learnerId/holiday-today`; `POST /api/learning/holiday-plans/:planId/items/:itemId/start`, `…/complete` and `…/skip` |
| learning-svc, projects | `POST /api/learning/learners/:learnerId/projects`; `PATCH /api/learning/projects/:projectId` (except a move to `paused` or `archived` with no other change); `POST …/projects/:projectId/milestones`; `PATCH /api/learning/milestones/:milestoneId`; `POST …/projects/:projectId/artifacts`; `POST /api/learning/artifacts/:artifactId/revisions` and `…/reconcile`; `POST …/projects/:projectId/media/intents`; `PUT /api/learning/media/:mediaId/content`; `POST /api/learning/suggestions/:suggestionId/decision`; `GET …/projects/:projectId/tutor-context` |
| learning-svc, offline downloads | `GET /api/learning/offline/catalog`; `POST /api/learning/offline/grants` (the replay of an earlier grant included); `GET …/offline/grants/:grantId/assets/:assetId`; `POST …/grants/:grantId/ready`; `POST …/grants/:grantId/reconcile` |
| learning-svc, scratch pad | `POST /api/learning/scratch-pad/sessions`; `PATCH …/sessions/:sessionId` (except `status: "abandoned"` or `"reviewed"` with no prompt change); `POST …/sessions/:sessionId/strokes` and `…/autosave`, `…/submit` (its duplicate replay included), `…/recognize`, `…/confirm` |
| learning-svc, classroom, entry check, enrichment, path | `POST /api/learning/classroom-sessions/:sessionId/join`; `POST /api/learning/learners/:learnerId/entry-check`, `GET …/entry-check/:sessionId`, `PATCH …/:sessionId/access-check`, `POST …/:sessionId/attempts`, `…/resume`, `…/complete`; `GET /api/learning/learners/:learnerId/enrichment`, `POST …/enrichment/:contentId/progress`; `POST /api/learning/path/:learnerId/:subject/init`, `…/refresh-topics`, `…/advance` |
| learning-svc, lesson-shell satellites and co-learning | `POST /api/learning/lesson-shell/:sessionId/support-delivery` and `…/reconcile`; `POST` and `GET …/:sessionId/explainer/expanded`, `GET …/explainer/media/:renditionId`; `GET` and `POST …/:sessionId/representations`, `GET …/representations/:requestId`, `POST …/representations/:requestId/apply`; `POST …/:sessionId/engagement-events`; `POST /api/learning/co-learning/sessions` (start, learner or adult) and `POST …/co-learning/sessions/:id/accept` |
| tutor-svc, Speech Buddy | `POST /speech-buddy/sessions`, `POST /speech-buddy/sessions/:id/turn`; the stream `GET /speech-buddy/sessions/:id/stream` sends `{ type: "error", error: "discovery_review_required", state: "missing_brain" }` and closes with code 4409 |
| tutor-svc, executive function, surfaces and plans | `POST /api/ef/breakdown`, `GET /api/ef/breakdown/:learnerId/:taskId`, `POST /api/ef/breakdown/:id/step/:stepId/complete`, `POST /api/ef/session-outcome`; `POST /api/tutor/:tutorKey/surface-beats`; `POST /api/tutor/surface-submit` (the replay of an earlier operation included); `POST /api/tutors/:tutorKey/plan`; `POST /api/tutor/agent/session/:sessionId/plan` and `…/replan` |

**The mission is not refused.** `GET /api/learning/learners/:learnerId/mission`
is the one read that carries the discovery projection (`discovery`) the
learner home uses to launch or resume discovery itself, so it still answers
200. For a held learner it offers no learning (no resume, no due work, no
recommendation, no tutor to start: the same mission a learner whose discovery
is not yet permitted gets) and carries
`discoveryHold: { error: "discovery_review_required", state: "missing_brain" }`.
When the gate cannot be read, `discoveryHold` is the 503 body below and the
mission still offers no learning. `discoveryHold` is `null` for a learner who
may learn.

**Not held** (they deliver no learning): `GET /api/tutors/homework/capabilities`,
the history reads `GET /api/tutors/homework/learner/:learnerId`,
`GET /api/tutors/homework/:assignmentId`, `…/:assignmentId/recognition` and
`…/:assignmentId/artifact`, `POST …/:assignmentId/cancel`, the parent list
`GET /api/tutors/homework/parent/:parentId`, `GET /api/tutor/k-lessons/eligibility`,
`GET …/k-lessons/:sessionId/receipt`, the adult-only try-at-home routes,
`GET /api/tutor/sessions/:learnerId`, `GET /api/tutor/session/:sessionId` and
`GET /api/learning/lesson-studio/today-source`. Also left open, for the same
reason: the math artifact read `GET /api/learning/surfaces/artifacts/:attemptId`
and `GET /api/learning/surfaces/:learnerId/recent`; an item-bank serve that
names no learner (an authoring preview); the project reads (list, one project,
work items, goal report, revisions, compare, media read), a project stop
(`paused`/`archived`), media deletion and the adult routes on work already made
(feedback, suggestions, rubric reviews); the offline grant list, one grant's
standing, `…/contact`, `…/revoke` and `…/remove`; the scratch-pad reads
(session, preview, exports, history, lesson list), adult feedback, export, a
stop (`abandoned`) and the adult review mark; the classroom teacher side, the
learner's list of live sessions and the presence, break, access-issue and help
routes (asking for help is never held); entry-check `…/pause` and `…/skip`;
enrichment `…/done` (finishing or declining always succeeds); the concept
resolver (a lookup that serves nothing); co-learning decline, adult join by
code, reads, end and export; `GET /api/ef/best-window/:learnerId` (the parent
dashboard); `POST /speech-buddy/sessions/:id/end`;
`GET /api/tutor/surface-submissions/:operationId`; the agent plan read and the
adult-only session outcome; the adult receipt confirmation; and the tutor
session co-learn join by an adult. The legacy `POST /api/learning/sessions`
needs no route gate: the `discovery_session_release` trigger on
`lesson_sessions` (migration 0433) refuses any non-assessment session row for a
managed learner whose release does not match. The discovery player and
baseline (assessment-svc) are discovery itself and stay open.

**When the gate cannot be read.** Nothing is served. tutor-svc and every
learning-svc route listed above except the lesson shell and the studio answer
`503 { error, code: "discovery_release_unavailable", retryable: true }` (the
Speech Buddy stream sends that body as its error event and closes with 4503);
the lesson studio answers its own `503 lesson_generation_unavailable` with
`reason: "discovery_release_unavailable"`. Retry later.

**What the front end needs to do.** On `409` with
`error === "discovery_review_required"` from any of these routes, show the
"discovery is not complete yet" state (the same state lesson-shell prepare's
`missing_brain` shows: the parent has to finish and approve discovery), with
no retry loop, and do not show the surface that answered it. On the learner
home, read `discoveryHold` from the mission: when it is set, show the
discovery state (or the retry state for the 503 body) instead of a lesson,
homework, project, holiday or download entry point. Check for this body
before handing a studio reply to `readLessonError`, which returns `null` for
it.

### R2. Rhythm calibration (CAD-BEAT)

Send `domainResponse = { schema: "CAD-BEAT@v1", value }`. Two value shapes are
accepted.

Historical shape, which is what the request describes:

```
{ tapOffsetsMs: number[], latencyMs: number | null }
```

`latencyMs` missing or `null` is read as uncalibrated and is not scored. A
non-finite `latencyMs` is `calibration_invalid`, also unscored.

Canonical shape, preferred for new client code:

```
{ responseVersion: "banked-domain-response@v1", kind: "rhythm_taps",
  timingReference: "cue", tapOffsetsMs: number[],
  calibration: { latencyMs: number /* 0–2000 */, source?: string } | null }
```

Receipt for an unscored practice beat, on the answer response:

```
result: "recorded", advance: true, masteryDelta: 0, starsDelta: 0,
validity: "unscored", reasonCode: "calibration_missing",
bankedResponse: { schema: "CAD-BEAT@v1", kind: "rhythm_taps",
  status: "uncalibrated", disposition: "unscored",
  reasonCode: "calibration_missing", inputMode, … }
```

It is never `correct` or `incorrect`, and it writes no item statistics.

One caution found during C6: the historical clients measure offsets from the
first tap, while the scorer treats them as cue-relative minus latency. Taps
measured from the first tap cannot be judged validly even with a latency. Use
`timingReference: "cue"` and cue-relative offsets.

### R5. Work receipt

Answer responses carry `workReceipt`, and draft responses carry `receipt`, both
of type `LearnerWorkReceipt` from `@aivo/lesson-shell/client`:

```
{ contractVersion: "learner-work/v1",
  status: "draft" | "submitted" | "supported" | "independent"
        | "skipped" | "unassessed" | "conflict",
  lessonSessionId, stepId,
  binding: { itemKey | null, itemVersion | null, planVersion },
  revision, workDigest,
  stimulus: { revision, digest, confirmed } | null,
  attemptKey | null,
  revisedFrom: { attemptKey, revision, workDigest } | null,
  countsTowardMastery, reasonCode, recordedAt }
```

plus two optional fields:

```
assistance?: "none" | "cue" | "worked_example" | "partner" | "observation"
inputMode?: "tap" | "type" | "pen" | "voice" | "aac" | "switch" | "partner"
          | "look" | "draw" | "ink"
```

Differences from the request:

- The field is `status`, not `disposition`. Show "independent" wording only
  when `status === "independent"`.
- There is no `workRef`. Use `attemptKey` to name a submission, and `revision`
  plus `workDigest` to name saved work.
- `"self_reported"` is not added to this enum. See R9.

`assistance` is one value, the strongest the server recorded for the step:

| Value | Set when the server recorded |
| --- | --- |
| `worked_example` | a complete model or answer reveal, an explainer narration of this item, or a solve-together verdict |
| `cue` | a hint rung, an answer after feedback on a miss, a strategy prompt or partial model |
| `observation` | an adult-observation record |
| `partner` | adult co-learning on this item, or `inputMode: "partner"` on the answer |
| `none` | none of the above |

- **A missing `assistance` means unknown, never none.** It is absent on old
  receipts, on draft receipts, and on held attempts where the session's own
  records show no help.
- `independent` is never returned when assistance is `cue` or
  `worked_example`.
- **`partner` alone does not lower the status.** Partner-entered input is
  treated as an access route and scores like a tap, so a partner-entered
  correct answer can be `independent` with `assistance: "partner"`. If the
  screen should not say "independent" in that case, check both fields.
- `inputMode` is the answer body's value. Both clients send `"tap"` for every
  domain response today; send the real mode.

A receipt is now present on every answer response, including a banked repair
request, a whole-learner `not_yet`, an access barrier, a movement step and the
unscored alternate. It is still absent on the replay of a verdict stored before
the field existed. The web-local runtime under
`apps/web/src/app/api/lesson-shell` parses `work` and drops it, so a missing
`workReceipt` there means "not saved by this runtime".

### R8. Homework coach response shape

The red-team schema is adopted verbatim. The tutor-svc reply to
`POST /api/tutors/homework/session/:sessionId/message` adds:

```
coaching: {
  schemaVersion: "homework-coaching-action/1",
  adapterVersion: "homework-coaching-adapter/1",
  outcome: "pass" | "rewrite" | "neutral_cue",
  source: "model" | "reviewed_cue" | "safety_line",
  itemId: string,
  action: { action: "clarify" | "ask" | "cue" | "parallel_example"
                  | "check_step" | "transfer",
            item_id, work_ref | null, feedback /* ≤180 */,
            question /* ≤220 */, example_ref | null } | null }
```

- `action` is `null` when the server served the fixed neutral cue. `response`
  still holds the text projection, so older clients keep working.
- The 503 `homework_chat_unavailable` body carries
  `coaching.outcome: "unavailable"` and a `cue` string to show beside the retry
  state. It is not stored and not counted as a hint.
- No reason codes reach a client.
- A learner whose discovery is not complete gets
  `409 { error: "discovery_review_required", state: "missing_brain" }` on this
  route and on upload, start, state, work, reveal and complete, before any
  model call or stored turn; see "Discovery release hold".
- The pinned instruction, schema and versions are in
  `packages/answer-withholding/fixtures/homework-coaching-contract.json`, and
  `GET /api/ai/homework/coaching-contract` publishes them.

Verified parallel example (C3). When `action.action === "parallel_example"`
and the release decision cleared the example against this item, the reply
carries it beside the action:

```
coaching.example: { exampleId, text, disclosureVerified: true }
```

`exampleId === action.example_ref`. The object is absent when the example did
not clear; there is no false-with-text form. The rule for the client: no
`disclosureVerified: true`, no example on screen, in audio or in an accessible
label. `response` is always the cleared text (feedback, then the example on its
own line, then the question).

Release block (C3), on every reply, stored helper turn and replay:

```
release: { version: "homework-release/1",
           verdict: "released" | "neutral_cue",
           itemId,
           channels: ["chat_text","transcript","caption","tts",
                      "accessible_label","replay"],
           textDigest: "sha256:<first 16 hex of SHA-256 of response>" }
```

A spoken form, caption or accessible label of a helper turn must be the
`response` string; `textDigest` lets a client check a derived string. On state
and resumed start, a helper turn the decision would not release today is shown
as the neutral cue with `coaching.action: null`.

Worksheet example cards (C3, for B1 and B3). Read `exampleCards` from
`POST /api/tutors/homework/session/start` (new and resumed) and
`GET /api/tutors/homework/session/:sessionId/state`. There is no separate
endpoint:

```
exampleCards: {
  version: "homework-release/1",
  registry: "homework-example-cards/3",
  fallback: { kind: "neutral_question", text },
  items: { "<itemNumber>": {
      itemId,
      examples: [{ exampleId, text, disclosureVerified: true }],
      guided: string[], suggestedReplies: string[] } } }
```

- `exampleId` is the card id (the Homework Studio `domainKey`). An uncleared
  card is not listed.
- `guided` and `suggestedReplies` list the card ids whose guided prompts and
  coach prompts are cleared for that item.
- `registry` names the card set the server judged. If the client catalog
  differs, show the neutral question.
- **Since B1 the live cards carry no solved example.** In
  `homework-example-cards/3` every card's `parallelModel.parallelPrompt` is
  the same neutral line ("Practice this skill with a different example and details from the assigned problem.") and its steps describe the method only. The
  server judges each card per item as before and lists it under `examples`
  only where it clears, with `text` set to that neutral line (for example
  the math card on "Add 3/4 and 1/8.", not on "What is 6 × 7?"). tutor-svc
  never lists a card whose example line is empty. `guided` and
  `suggestedReplies` are judged against each item exactly as before.
- The card rules stay for any future card text. They are tested on a frozen
  set of answer-bearing cards that no client renders
  (`packages/answer-withholding/fixtures/homework-example-cards.answer-bearing-test-set.json`),
  so a card that gets a worked example again is judged by rules known to
  catch one that carries the item's answer.
- When card text changes, run
  `pnpm --filter @aivo/answer-withholding run cards:sync` (it regenerates the
  server copy from the web catalog) and bump the registry version with it;
  CI fails on a stale copy (`cards:check`).

Types and fixtures are in `@aivo/ui-state-contracts`:
`HomeworkReleasePayload`, `HomeworkVerifiedExamplePayload`,
`HomeworkExampleCardReleasePayload`, `FIXTURE_HOMEWORK_HELP_REPLY_WITH_EXAMPLE`,
`FIXTURE_HOMEWORK_EXAMPLE_CARDS`. The per-channel matrix and the uncovered
paths are in `docs/homework-helper-2026-11-06/C3-release-decision.md`.

A behaviour change learners will notice: when a learner offers their own
answer, a reply that restates it ("Yes, 42 is right!") is no longer served.
They get a "how can you check it" question or the review ladder line.

Today the only approved chat example is the deterministic arithmetic one the
ladder already serves, so word problems have no `parallel_example`.

Deploy order: ai-svc before tutor-svc. New tutor-svc against old ai-svc serves
the neutral cue on every turn.

### Typed homework stage: the step check (C19)

This is the contract B3 renders for typed homework. It is served by
learning-svc on the lesson-shell routes; nothing here applies to the
uploaded-homework chat in tutor-svc. No model is involved on the typed stage.
Not run on any device or against staging.

A typed task is compiled into `homework-program/v2` (template id
`homework.studio.<tutor>.<domain>.v2`). Three of its steps carry
`step.homework` (`HomeworkStep`, `homework-step/v1`, from
`@aivo/lesson-shell/client`):

```
{ contractVersion: "homework-step/v1",
  role: "attempt" | "step_check" | "wrap_up",
  construct: "keyed_selection" | "worked_solution" | "written_explanation"
           | "spoken_practice" | "target_language_response" | "movement_practice",
  evidence: "keyed_choice" | "learner_work" | "spoken_or_typed"
          | "movement_participation" | "self_report",
  graded: boolean,                 // true only for keyed_choice
  offDevice?: true,                // movement: done away from the device
  choiceRoles?: [...],             // index-aligned with step.choices
  check?: { workStepId: "hw-attempt", actions: ["test","annotate","revise"] } }
```

| Step | Kind | What it is |
|---|---|---|
| `hw-attempt` | `mcq` | A sheet item with a server-verified key. Graded as before. |
| `hw-attempt` | `reflect` | The learner's own work on an open or unkeyed item, including a written health question. Ungraded. `choices` are the sheet's own options (`sheet_option`, unkeyed) or "My work is here" (`work_here`), then `finish_on_paper` and `defer`. |
| `hw-attempt` | `speak` | Speech or target-language practice, as before. |
| `hw-attempt` | `move` | An actual movement task only. `moves` is 1 (one "I did it" control), `offDevice` is true, nothing is captured. C7 participation. |
| `hw-check` | `reflect` | Replaces "how would you check?". The learner tests, annotates or revises ONE step of their own work. `choiceRoles` are `test`, `annotate`, `revise`, `finish_on_paper` (movement: `annotate`, `finish_on_paper`). No choice is keyed. |
| `hw-exit` | `exit` | The plan for the rest of the assignment. No choice is keyed and it earns nothing. |

`choices` stays an ordinary choice list, so a client that renders a plain
choice grid keeps working. Read `choiceRoles[i]` to know what choice `i` means.

**Submitting the attempt** (`POST …/answer`, `reflect` form). Send the
learner's work as the C5 `work` envelope (typed steps, a `selection` part for
a symbol or AAC board, artifact references for ink, voice and photo), or
`response.text`, or `response.choiceIndex` of a served choice.
`response.finishOnPaper: true` is the same as choosing the `finish_on_paper`
choice; `work.value.disposition: "skipped"` is the same as `defer`.

**Submitting the step check.** The confirmed work reference is the attempt
step's saved `learner-work/v1` record: read `taskSupport.drafts["hw-attempt"]`
(`revision`, `work.parts[].id`) from the session read, or
`GET …/task-work?stepId=hw-attempt`. Then:

```
response: { check: { action: "test" | "annotate" | "revise",
                     partId?: string, workRevision?: number },
            text?: string }
work?: { … }     // for "revise": an `edit` part with targetId = partId
```

- `partId` and `workRevision` name one step of the submitted attempt. Omit
  both when the attempt was finished on paper and the step is written here.
- 409 `stale_work_revision` (with `current: { workStepId, revision }`) when
  `workRevision` is not the saved revision; 409 `unknown_work_step` when the
  part is not in that work or the work was never submitted; 409
  `step_check_action_not_offered`; 409 `invalid_step_check`. Nothing is saved
  on a refusal.

**The verdict** adds `homeworkEvidence` (`HomeworkEvidenceReceipt`), and for
every keyless step `validity: "unscored"`, `countsTowardMastery: false`,
`masteryDelta: 0`, `starsDelta: 0` and a `reasonCode`:

```
homeworkEvidence: {
  contractVersion: "homework-step/v1", scope: "homework",
  role, construct, method, graded,
  status: "keyed_checked" | "work_recorded" | "finished_on_paper" | "deferred"
        | "no_work_recorded" | "step_checked" | "check_self_reported"
        | "no_step_checked" | "answer_requested" | "step_needed"
        | "practice_recorded" | "participation" | "plan_recorded",
  itemId: "hw-intake:<intakeId>",
  check: { action, workStepId, workRevision | null, partId | null,
           workRef: "work:hw-attempt:r<revision>:<partId>" | null } | null,
  coaching: { action: "ask" | "check_step" | "clarify", item_id, work_ref | null,
              feedback /* ≤180 */, question /* ≤220 */, example_ref: null } | null }
```

| `status` | `reasonCode` | Advances |
|---|---|---|
| `work_recorded` | `homework_unkeyed_work` | yes |
| `finished_on_paper` | `homework_finished_on_paper` | yes |
| `deferred` | `homework_deferred` | yes |
| `no_work_recorded` | `homework_no_work_shown` | yes |
| `step_checked` | `homework_step_check` | yes |
| `check_self_reported` (a bare tap on an action, no step named) | `homework_check_self_reported` | yes |
| `no_step_checked` | `homework_no_step_checked` | yes |
| `answer_requested` | `homework_answer_request` | **no** |
| `step_needed` (a step was named and nothing was said about it) | `homework_step_needed` | **no** |
| `plan_recorded` | `homework_wrap_up` | yes |
| `participation` | `movement_self_report` (C7) | yes |

- `scope` is always `"homework"`: the learner's own assignment. The guided
  strategy step (`hw-guided`) is the tutor's lesson on the parallel example;
  its verdict has no `homeworkEvidence`. Show "independent" only from
  `workReceipt.status`, never from this block.
- "Finished on paper" is a self-report. It is not a work-receipt status and
  earns nothing.
- A turn that does not advance (`advance: false`, `result: "recorded"`)
  changes nothing: no attempt is counted, no hint is charged, and the `work`
  envelope it carried is not saved. Resubmit with the same `baseRevision`.
  `feedback` is the coaching action's text (`feedback` then `question`).
- `coaching` uses the R8 action shape. On the typed stage the lines are fixed
  and reviewed; there is no `parallel_example` action and no `example`.
- A replayed answer (the same key, or a new key for a step already answered)
  returns the stored verdict with `replayed: true` and the same `receipt`.

A session prepared before this change holds a `homework-program/v1` lesson
(no `step.homework`; `hw-check` is a keyed `mcq`). It resumes and scores as
stored, and its verdicts have no `homeworkEvidence`. Render `hw-check` by its
`kind`, not by its id.

`entry.homeworkItem` no longer includes `verifiedCorrectChoiceIndex` on any
response.

### R9. Homework "done" without work

Marking an item done creates no attempt and no XP. There is no per-item
`receipt` on the item-event route, and `"self_reported"` is not a work-receipt
status. Read these instead:

- Item progress rows now return `checks`, the number of check events on
  record. A row with `state: "done"` and `checks === 0` is a self-report.
  `summarizeItems` in `@aivo/lesson-shell` returns `selfReportedDone` and
  counts `tried` only for rows with a check.
- `POST /api/tutors/homework/session/:sessionId/complete` returns
  `evidence` (`"homework-completion-evidence/1"`):

```
{ version, basis: "server_events" | "legacy_self_report", totalItems,
  selfReportedDone, selfReportedAttempted,
  verifiedAttempts, verifiedAttemptEvents, revisions, revisionEvents,
  supportedDemonstrations, independentDemonstrations,
  itemsWithHelp, draftOnlyItems, answerRequests, xpEarned }
```

`evidence.solutionsRevealed` (CR-F) is the number of items whose worked
solution was revealed. Such an item earns no XP and no demonstration; see
"Homework solution reveal". It is absent on sessions completed before it
existed.

Show XP only from `evidence.xpEarned` when `basis === "server_events"`. The
request body's `problemsAttempted` and `problemsCompleted` are recorded as a
self-report and no longer change rewards.

For an independent demonstration to be recognised, the check must be sent with
`studioPhase: "attempt"` before any helper reply on that item. Mobile sends no
`studioPhase` today, so it never produces one.

### R7 and addendum. Homework confirmation and work identity (C18)

All routes are tutor-svc and are on the web BFF allow-list. Error bodies are
`{ error, code, … }`, except the discovery release hold
(`409 discovery_review_required`, no `code`; see "Discovery release hold"),
which the confirmation, correction, session and work routes answer first.
`itemNumber` is the item's number; `itemIndex` is 0-based. Every field and route here is optional: a client that sends none of
them behaves as before.

Identity:

- `questionId` is the coaching item id, `hw:<assignmentId>:<itemNumber>:<12 hex>`,
  the same value every chat reply carries as `coaching.itemId`. It changes when
  the question is corrected or its wording is re-adapted.
- `questionRevision` is an integer that only moves forward and changes only
  when the question's source is corrected. Sending it alone is enough for stale
  detection.
- `workId` is `hw-work:<sessionId>:<itemNumber>`; `workRevision` is +1 per save
  or rebind.

Opt in. Send `confirmationContract: "homework-confirmation/1"` in the body of
`POST /api/tutors/homework/upload`. Without it the assignment is legacy: nothing
is blocked and statuses read `legacy_unrecorded`.

Recognition. The upload response adds `assignment.confirmation`, and
`GET /api/tutors/homework/:assignmentId/recognition` adds the same per
question:

```
{ contract, required, assignmentId, assignmentVersion,
  source: { kind: "photo" | "typed", artifactId | null },
  unconfirmedCount,
  items: [{ itemNumber, questionIndex, questionId, questionRevision, revisedAt,
            status: "confirmed" | "unconfirmed" | "legacy_unrecorded",
            basis: "explicit" | "typed_source" | "stage_intake" | null,
            reason: "never_confirmed" | "recognition_uncertain"
                  | "corrected_since_confirmation" | null,
            confirmedBy: "learner" | "adult" | null, confirmedAt,
            coachingBlocked,
            question: { text, choices[], visualSupports[] },
            needsConfirmation, confidence, confidenceSource,
            uncertainSpans: [], uncertainSpansAvailable: false }] }
```

`uncertainSpans` is always empty and `uncertainSpansAvailable` is `false`. The
OCR pipeline stores one confidence per problem and no span or token data, so
nothing is fabricated. Ask the learner to check the whole question.

Confirm. `POST /api/tutors/homework/:assignmentId/confirmation`, one operation
for photo and typed assignments. It needs no session.

- Body: `{ learnerId, expectedVersion, artifactId?, itemIndex? | itemNumber? |
  items?: [{ itemIndex? | itemNumber? }] | all?: true }`.
- 200: `{ assignmentId, assignmentVersion, artifactId, questionId?,
  questionRevision?, confirmed: [{ itemNumber, questionIndex, questionId,
  questionRevision, status, reason, replayed, confirmedBy, confirmedAt }],
  confirmation }`. The top-level `questionId` and `questionRevision` are present
  when exactly one question was confirmed. A repeat is a replay.
- Errors: 400; 401; 403 `learner_access_denied`; 404; 409 `stale_version`;
  409 `artifact_mismatch`; 409 `assignment_cancelled`; 422
  `invalid_question_index`; 422 `nothing_to_confirm`; 422 `question_empty`.
- The confirm call does not take `questionText`. To change the text or
  subject, call the existing correction route
  (`POST /api/tutors/homework/:assignmentId/correction`) first, then confirm
  with the new version. The correction response adds `questionsChanged` and
  `confirmation`; a corrected question comes back `unconfirmed`.

Session start. `POST /api/tutors/homework/session/start` returns 409
`unconfirmed_question` when a new session would start on an unconfirmed
question; no session is created. An open session is always resumed, including
after a correction. Start, resume and `GET …/session/:sessionId/state` add
`recognition` and `work`.

Work. `Work` is `{ workId, workRevision, itemNumber, attemptId, savedAt,
questionId, questionRevision, current, rebindRequired, value, receipt,
steps: [{ stepId, kind, workRef }], rebinds[] }`, where `value` is a
`learner-work/v1` envelope and `receipt` has status `draft` or `conflict`.

- `GET /api/tutors/homework/session/:sessionId/work[?itemNumber=]`
- `PUT /api/tutors/homework/session/:sessionId/work` with
  `{ itemNumber, questionRevision, questionId?, baseRevision, value }` returns
  `{ saved, replayed, workId, workRevision, savedAt, work, receipt }`. Errors
  include 409 `stale_question_revision`, 409 `stale_work_revision`, 409
  `work_rebind_required`, 409 `work_interpretation_unconfirmed`, 409
  `work_artifact_kind_not_supported` (voice references), 403
  `work_artifact_not_authorized`, 413 `work_too_large`. Saving is allowed while
  a question is unconfirmed and never scores.
- `POST /api/tutors/homework/session/:sessionId/work/rebind` with
  `{ itemNumber, questionRevision, questionId?, baseRevision }`.

After a material correction the saved work is kept and reads `current: false`,
`rebindRequired: true`, `receipt.status: "conflict"`, `receipt.reasonCode:
"question_corrected"`. Show it, let the learner confirm the corrected question,
then call rebind.

Coaching and checks. `POST /api/tutors/homework/session/:sessionId/message`
takes optional `questionId`, `questionRevision`, `workId`, `workRevision` and
`selectedStepId`. New refusals, with nothing stored or charged and no model
call: 409 `unconfirmed_question`, 409 `stale_question_revision`, 409
`stale_work_revision`, 409 `work_rebind_required`, 422 `invalid_work_step`.

Typed stage entry. learning-svc
`POST /api/learning/lesson-shell/homework/intake/:intakeId/confirm` now returns
`questionId: "hw-intake:<intakeId>"` and `questionRevision: 1` for an intake
with no assignment. The stage's coaching and check routes do not accept
`questionId` or `workId`; they keep the lesson-shell binding
(`stale_task_binding`, `draft_conflict`, `stale_cursor`).

Differences from the request: there is no `intakeId`-based confirm for photos
and no `sourceRef` field (`source.artifactId` identifies the page); the confirm
body has no `questionText`, `subject` or `correctionsVersion`; and
`uncertainSpans` is empty for the reason above.

### Homework ink

The learner's drawing or handwritten working on one confirmed homework
question, kept as a learner work artifact and read back on resume. tutor-svc,
on the web BFF allow-list and in `packages/api-client/openapi/tutor-svc.json`.
Implementation: `services/tutor-svc/src/lib/homework-ink.ts`, the routes in
`routes/homework-work.ts`, table `homework_work_inks` (migration 0454).

**Save.** `PUT /api/tutors/homework/session/:sessionId/ink`, `Content-Type:
application/json`:

```
{ itemNumber, questionRevision, questionId?, baseRevision,
  ink: { contract: "homework-ink/1", width, height,
         strokes: [{ points: [[x, y] | [x, y, t]], tool?, color?, size? }] } }
→ 200 { saved: true, replayed, sessionId,
        ink: { contract: "homework-ink/1", inkId,
               artifactRef: { kind: "ink", scratchPadSessionId: inkId, artifactId: inkId, artifactRevision },
               itemNumber, questionId, questionRevision, binding: "current" | "question_corrected",
               revision, savedAt, contentType: "application/json",
               byteSize, strokeCount, pointCount, width, height } }
```

- The session must be the learner's own open homework session (the learner,
  or an adult acting for them, exactly as `PUT …/work`). The question must be
  the item's current revision and **confirmed** (R7): an unconfirmed reading
  is 409 `unconfirmed_question`, another revision or id 409
  `stale_question_revision`, an item not on the assignment 422
  `invalid_problem_number`.
- `baseRevision` is the ink revision the client last saw (0 = none). The
  stored revision writes the next one; a retry of the last save (same strokes,
  same question) is a replay with `replayed: true`; anything else is 409
  `stale_ink_revision` with `current` (the stored record). Nothing is
  overwritten.
- Limits: `homework-ink/1` JSON only (another body is 415
  `ink_type_unsupported`, another media type 415 from the parser); `width`
  and `height` 1 to 4,096; every point on the canvas; `t` (optional) 0 to
  3,600,000 ms; `tool` one of `pen`, `pencil`, `marker`, `highlighter`,
  `eraser`; `color` `#rrggbb`; `size` 0.25 to 64. At most 256 strokes, 1,024
  points a stroke, 16,384 points and 256 KiB stored: 413 `ink_too_large`. A
  body the reader cannot use is 400 `invalid_ink` with `where`.
- Other codes: 400 `invalid_ink_request` (no `itemNumber`,
  `questionRevision` or `baseRevision`), 403 `learner_access_denied`, 409
  `session_already_completed`, 409 `assignment_cancelled`, 503
  `ink_storage_unavailable` (`retryable: true`; nothing was recorded), and
  the discovery release hold.

**Read (resume).** `GET /api/tutors/homework/session/:sessionId/ink[?itemNumber=]`
→ `{ sessionId, assignmentId, items: { [itemNumber]: { …the record above,
ink: <the strokes as saved> } } }`. Same readers as `GET …/work`, the
discovery hold first. An ended session's ink is still readable. When the
stored strokes cannot be read the item has `ink: null, unavailable:
"ink_unavailable"`. `binding: "question_corrected"` means the question was
corrected after the ink was drawn: show it with the old question, and save
again against the corrected, confirmed question to move it forward.

**In the work envelope.** Name the ink in `PUT …/work` as an `artifact` part
with the returned `artifactRef`. The work route authorizes it against the
ink row: this learner and tenant, this session, this item, the current ink
revision (an older one is 409 `work_artifact_revision_mismatch`, another
session's 409 `work_artifact_session_mismatch`, another learner's 403
`work_artifact_not_authorized`). Homework ink has no recognition record, so
a reference with `recognitionId` is refused. What the learner types about it
goes in the part's `interpretation`.

**Privacy.** The strokes are stored in the scratch pad's private object store
(`scratch-pad/<tenant>/<learner>/hw-ink-<inkId>/ink-r<revision>.json`, the
kindergarten key scheme); no URL is ever returned. Nothing sends the strokes
to a model or a recognizer: homework ink has no OCR step, unlike the
worksheet photo, which is recognized only when the learner uploads it. A
replaced revision's object is queued for deletion (`superseded`). Learner
erasure deletes the rows and queues every object (`erasure`); the export
lists the record without its storage key. Log lines carry ids, revisions and
counts only. Fixtures: `FIXTURE_HOMEWORK_INK_*` in `@aivo/ui-state-contracts`.

Not built: an adult review queue for homework ink, and a preview image (the
client renders the strokes).

### Homework solution reveal (CR-F)

Owner decision: the Homework Helper stays Socratic, and it can also show a full
worked solution for one question as a separate action, only after the learner
has submitted their own attempt on that question AND used all the hints. Not on
a direct request, and never through chat. A reveal is recorded, visible to
parents and teachers, and the revealed question earns no XP and no supported
or independent demonstration.

Nothing in R8 changes. A chat message that asks for the answer ("just tell me
the answer", "show me a worked example with these exact numbers", a role-play,
a teacher-permission claim) gets the same Socratic reply whether or not the
learner is eligible. The route is tutor-svc; it is **not yet on the web BFF
allow-list** (see "What the front end needs to do").

Stub-model tests only. Nothing here was exercised against a live model.

A learner whose discovery is not complete is answered
`409 discovery_review_required` before eligibility is read and before a stored
reveal is returned (see "Discovery release hold").

**When the server offers it.** For an item at its current question revision
(R7), all three, decided from stored turns only:

1. the question is confirmed where the confirmation contract applies;
2. at least one verified attempt by the R9 rule: a learner turn the server
   classified as the learner's own work, answered by a served helper reply;
3. at least three served hints: learner turns the server classified as a
   request for help, each answered by a served helper reply at a hint rung
   (`reread`, `prompt`, `scaffold`). Three is the number of hint rungs of the
   server's ladder.

A request for the answer is not a hint. A reply to submitted work is not a
hint. `hintStep`, `hintLevel`, an opened ladder step and a "done" tap are not
read at all. A correction of the question (a new `questionRevision`) resets
it. Turns are counted across every session the learner has on the assignment.

So that the server can see them, **every hint must be a message turn**
(`POST …/message`), and the attempt must be sent the way "check my thinking" is
sent today: save the draft (`PATCH …/state` `drafts`, or `PUT …/work`), then
send a message that quotes it. A bare answer with a number or a choice letter
("I got 41", "is it B?") is also recognised. A typed wrong answer in plain
words that was never saved as a draft is not.

**Eligibility as data.** `solutionReveal` is added to four responses.

On a helper reply (`POST …/session/:sessionId/message`), for the current item:

```
solutionReveal: {
  contract: "homework-solution-reveal/1",
  itemNumber, itemId, questionRevision,
  state: "keep_going" | "available" | "revealed",
  available: boolean,
  revealed?: RevealedSolution }        // only when state is "revealed"
```

It is absent on a replayed reply (`replayed: true`), on the safety-route reply
and on error bodies; read the session state instead.

On `POST …/session/start` (new and resumed) and `GET …/session/:sessionId/state`,
for every item:

```
solutionReveal: {
  contract: "homework-solution-reveal/1",
  items: { "<itemNumber>": { itemNumber, itemId, questionRevision,
                             state, available, revealed? } } }
```

`itemId` is the `coaching.itemId` of the item. While a reveal is not available
the block says `state: "keep_going"`, `available: false` and nothing else: not
which condition is missing, not how many hints remain, nothing about the
answer. Do not build a counter from it.

**The action.** `POST /api/tutors/homework/session/:sessionId/solution-reveal`

- Body: `{ itemNumber, questionRevision?, questionId?, locale? }`. Send
  `questionRevision` so a late request never lands on a corrected question.
- Who: the same callers as the message route (the learner, the owning parent,
  an audited admin).
- Metering: charged exactly like a helper turn. A repeat is not charged.
- 200:

```
{ solutionReveal: {
    contract: "homework-solution-reveal/1",
    itemNumber, itemId, questionRevision,
    state: "revealed", available: false,
    replayed: boolean,
    revealed: RevealedSolution },
  homeworkHelper?: { … } }             // as on the message route

RevealedSolution = {
  revealId, sessionId, itemNumber, itemId, questionRevision, revealedAt,
  answerKind: "single_answer" | "example_approach",
  steps: [{ say, work | null }],       // say ≤ 280 chars, work ≤ 160
  finalAnswer: string | null,          // null for example_approach
  stepsBasis: "worked" | "method_explanation" | "answer_only" | "outline",
  verification: "key_match" | "solver_verified" | "cross_checked"
              | "unverified" | "not_applicable",
  basis: "server_key" | "deterministic_solver" | "stored_answer_agreed"
       | "independent_generation_agreed" | "independent_generation_disagreed"
       | "independent_check_unavailable" | "open_task_example_approach",
  checked: boolean,                    // true only for the first three verifications
  statement: { code, text },
  credit: { xp: 0, demonstration: "none" },
  visibleToAdults: true,
  solutionDigest }
```

A repeat for the same item and question returns the same stored solution with
`replayed: true`. It is never generated twice.

The solution is written for the learner's reading level and rewritten once if
it comes back above it. If it is still above the level it is shown anyway
(the server records that; the payload does not say so), so offer the same
read-aloud and support controls beside a solution as beside a helper reply.

| `verification` | What it means | `statement.code` |
|---|---|---|
| `key_match` | The final answer is an answer key of authoritative origin (a teacher's or an item bank's). **No such key reaches this path today, so this value is not returned yet.** | `checked_against_answer_key` |
| `solver_verified` | The final answer is a deterministic solver's result. Today that is a question that is exactly one arithmetic expression ("What is 6 × 7?"). | `checked_by_solver` |
| `cross_checked` | No ground truth. An independent answer the solution never saw agrees with it: the answer stored when the worksheet was adapted (`basis: "stored_answer_agreed"`), or a second generation made for the check (`"independent_generation_agreed"`). | `cross_checked` |
| `unverified` | No ground truth and no agreement (or the check could not run). | `not_checked` |
| `not_applicable` | The question has no single right answer. The payload is one example approach as an outline, not the answer. | `example_approach` |

The answer the helper stores for a question when it adapts a worksheet is
proposed by a model. It is not an answer key and is never presented as one: a
solution that agrees with it reads `cross_checked`, not `key_match`.

When the server holds ground truth (`solver_verified`, `key_match`),
`finalAnswer` is always the server's own value. `stepsBasis` then says what the
steps are: `worked` (they arrive at that answer), `method_explanation` (a short
method written for it, after a generated solution disagreed twice) or
`answer_only` (`steps` is empty).

Errors, each `{ error, code, … }`:

| Status | `code` | Meaning |
|---|---|---|
| 409 | `solution_reveal_not_eligible` | Not yet. The body is the same whichever condition is missing, and carries `solutionReveal: { state: "keep_going", available: false }`. |
| 409 | `unconfirmed_question` | The question is not confirmed (the R7 body). |
| 409 | `stale_question_revision` | The question changed (the R7 body). |
| 409 | `session_already_completed` | The session has ended. |
| 409 | `assignment_cancelled` | |
| 409 | `solution_reveal_in_progress` | A reveal for this item is being made. `retryable: true`. |
| 409 | `solution_reveal_verification_required` | An operator restricted reveals to checked solutions and this one was not. `retryable: true`. Off by default. |
| 409 | `profile_authority_withdrawn` | As on the message route. |
| 422 | `invalid_problem_number` | |
| 422 | `solution_reveal_blocked` | A safety or privacy policy refused the content. `error` is the reviewed safe line. |
| 503 | `solution_reveal_unavailable` | The model could not make a solution right now. `retryable: true`. Nothing was recorded and the learner is still eligible. |
| 400 | `invalid_solution_reveal_request` | No `itemNumber`. |
| 402, 403, 503 | the Homework Helper gate codes | As on the message route. |

**After a reveal.**

- `state` for that item is `revealed` on every later read, in every session on
  the assignment, with the stored solution in `revealed`. It is not a chat
  turn: it never appears in `messages`.
- Coaching on that item may now refer to the shown solution. Every other item
  is coached and guarded exactly as before. On the revealed item too, the
  worksheet example cards keep their CR-D card rules, and a `transfer`
  offered there must still be a new problem (not the item again, and not its
  result).
- A correction of the question resets the item to `keep_going` for the new
  `questionRevision`. The earlier reveal stays on the adult-facing record.
- Completion (`POST …/complete`): `evidence.solutionsRevealed` is the number
  of items with a reveal. Such an item adds nothing to `xpEarned`,
  `supportedDemonstrations` or `independentDemonstrations`. Its attempts stay
  in `verifiedAttempts`. Sessions completed earlier have no
  `solutionsRevealed`.
- Adults: `GET /api/tutors/homework/parent/:parentId`,
  `GET /api/tutors/homework/learner/:learnerId` and
  `GET /api/tutors/homework/:assignmentId` add `solutionReveals: [{ sessionId,
  itemNumber, questionId, questionRevision, revealedAt, revealedBy,
  verification }]` per assignment, under their existing access checks. The
  session state read carries the full block.

**What the front end needs to do.**

1. Add `POST /api/tutors/homework/session/:param/solution-reveal` to the web
   BFF allow-list (`apps/web/src/lib/services/bff-allowlist.ts`).
2. Show the "show me the solution" control only when `available` is true for
   the item. When it is not, show nothing that explains why; "keep going" is
   enough.
3. Tell the learner before they confirm that a solution is recorded, that
   their grown-ups can see it, and that this question will not earn XP.
4. Show `statement` beside every revealed solution. Use your own wording for a
   `statement.code` if you like, never a stronger one: `not_checked` and
   `example_approach` must not read as checked. `checked` is the boolean to
   branch on.
5. For `answerKind: "example_approach"`, present it as one way to approach the
   task, not as the answer. There is no `finalAnswer`.
6. On resume, render the revealed state from `solutionReveal.items[n].revealed`.
7. On 503 `solution_reveal_unavailable` and 409 `solution_reveal_in_progress`,
   keep the control and let the learner try again. Do not say there is no
   solution for the question.
8. Send each hint request as a message turn, and send the attempt as a saved
   draft plus a message that quotes it (see above). Hints shown from the
   client's own ladder are not counted.

Types and fixtures are in `@aivo/ui-state-contracts`:
`HomeworkSolutionRevealReplyPayload`, `HomeworkSolutionRevealBlockPayload`,
`HomeworkSolutionRevealResponsePayload`, `HomeworkRevealedSolutionPayload`,
`HOMEWORK_SOLUTION_REVEAL_ERROR_CODES`, `FIXTURE_HOMEWORK_SOLUTION_REVEAL`,
`FIXTURE_HOMEWORK_SOLUTION_REVEAL_UNVERIFIED`,
`FIXTURE_HOMEWORK_SOLUTION_REVEAL_BLOCK`. `FIXTURE_HOMEWORK_HELP_REPLY` now
carries `solutionReveal`. The rules and what they do not cover are in
`docs/homework-helper-2026-11-06/C3-release-decision.md`, section 7.

The typed homework stage (learning-svc) does not offer a reveal. It needs its
own work: see the same section.

Deploy order: responsible-ai-svc and ai-svc before tutor-svc. New tutor-svc
against an old ai-svc answers 503 `solution_reveal_unavailable` on every
reveal; chat is unaffected.

### R6. Kindergarten drawing, voice and photo (C13)

Routes are under `/api/tutor/k-lessons/:sessionId/steps/:stepId/` and are on
the web BFF allow-list. A learner whose discovery is not complete is answered
`409 discovery_review_required` on open and on every step route (see
"Discovery release hold"). Schemas and types are in `@aivo/lesson-shell/client`:
`kAnswerWorkSchema`, `kDraftWorkSchema`, `kStepWorkReceiptSchema`,
`KStepWorkReceipt`, `KResponseMode`, `kEvidenceKind`. The full as-built contract
with sample receipts is the "As built — C13" section of
`docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md`.

The original answer body still works and now also returns `receipt`. A body
that names `responseMode` is the extended form:

```
{ taskId, taskVersion, attemptKey, responseMode, … }
responseMode: "choice" | "placements" | "touch" | "symbol" | "ink" | "voice"
            | "photo" | "observation" | "defer" | "capture_denied"
```

- `attemptKey` is required (`^[A-Za-z0-9_.~-]{1,128}$`). Use a fresh key per
  attempt and resend the same key on a transport retry.
- The body is strict. Never send strokes, SVG, audio or image bytes; any key
  outside the contract is 400 `invalid_work`.
- The response is `{ result, nextStepId, receipt, replayed }`. `result` can now
  also be `"recorded"` (kept, unscored) or `"skipped"`.

Which modes a step accepts is returned as `work.responseModes` on open and on
steps. A mode that does not fit the step is 422 `work_modality_unsupported`.

| Mode | Call first | Answer body adds | Receipt |
| --- | --- | --- | --- |
| `ink` (draw steps) | learning-svc scratch-pad: create a session with `lessonSessionId` set to the K session id, autosave, submit; submit returns `{ artifactId, artifactRevision }` | `artifactRef: { kind: "ink", scratchPadSessionId, artifactId, artifactRevision }`, `interpretation: { status: "confirmed", text: null }` | `unassessed` / `not_scored`, `review: "available"` |
| `voice` (voice steps) | `POST /api/learner/stage/speech-attempts`; returns `receipt: { attemptId, digest }` | `artifactRef: { kind: "voice", attemptId, digest }`, `interpretation` as above | same as ink |
| `photo` (draw steps) | `POST …/steps/:stepId/photo` with the raw JPEG or PNG (guardian `k_photo_capture` consent; see R15); returns `photo.artifactRef` | `artifactRef: { kind: "photo", artifactId }`, `interpretation` as above | same as ink |
| `symbol` on a choice step | none | `choiceId` | scored like `choice` |
| `symbol` on a voice or draw step | none | `symbolIds` (up to 16) | `unassessed` / `not_scored` |
| `observation` (adult token only) | none | `observation: { level: "independent" \| "prompted" \| "partner_assisted" \| "not_observed" }` | `supported` / `assisted_observation`, never counted |
| `defer` | none | nothing | `skipped` / `learner_skipped`, `retryAvailable: true`; moves on |
| `capture_denied` | none | `captureDenied: { mode, reason }` | `unassessed` / `capture_denied`; stays on the step |

Limits to design around:

- **Photo needs the guardian's consent.** Offer it only when
  `work.photoCapture.status` is `available` (open and `GET …/steps`); without
  consent the capture is 403 `photo_consent_required` and the client shows the
  step's other options. Capture, limits, retention and who may view: R15.
- **Voice depends on deployment settings** that could not be inspected: the
  speech relay needs the tenant flag, guardian consent and an approved capture
  build. When it refuses, send `capture_denied`.
- **A learner token cannot send `observation`** (403 `adult_observer_required`).
- **Adult review.** A kept drawing, recording or photo is a `k_artifact`
  review item for the learner's guardians and assigned teachers and
  therapists (R15). Its receipt says `review: "available"` until an adult has
  reviewed it and `"reviewed"` after; a review is a note and a "seen" mark,
  never a score.
- The ink and voice reference checks were tested against real rows and a
  stubbed speech lookup. The scratch-pad and speech routes were not run end to
  end from a kindergarten client.

Drafts and resume: `PUT …/draft` takes the same fields with `baseRevision` in
place of `attemptKey` and returns `{ saved, replayed, revision, savedAt,
receipt }`; `POST …/draft/withdraw` removes a draft. Handing in an unconfirmed
capture is 409 `work_interpretation_unconfirmed`. Open and `GET …/steps` return
`work: { resumeStepId, responseModes, drafts, receipts }`.

Telling the three kinds apart, with `kEvidenceKind(receipt)` or directly:

- confirmed independent evidence: `work.status === "independent"` and
  `work.countsTowardMastery === true`;
- supported work: `work.status === "supported"`;
- reviewable work: `review !== "none"` (`"available"` for kept work with no
  verdict, `"reviewed"` once a guardian or an assigned adult has looked at
  it, `"pending"` for a summative answer queued for adult review).

No mastery is awarded for a drawing, a stroke count, recognition confidence, a
deferral, an access failure or an observation.

### R1. Listening stimulus (CR-A)

A CAD-NOTE item (and LING-L) may carry

```
payload.stimulus?: { kind: "audio"; url: string; transcriptText?: string }
```

Read it from `lesson.steps[i].domainTask.payload.stimulus` on prepare, on
`GET /:sessionId`, on resume and on the domain-item serve route, or with
`domainTaskStimulusOf(payload)` from `@aivo/lesson-shell/client`.

- `url` must be an absolute https URL. Relative paths are refused.
- The server never builds a stimulus and never derives one from the key. It
  refuses a URL or transcript that names the keyed note as a word, and leaves
  such a stimulus off the served payload. It cannot check the audio itself or
  another name for the same note.
- When the stimulus is absent, show the "isn't available" state and send the
  unscored alternate from R12 with reason `stimulus_unavailable`.
- A scored note answer sent to an item with no stimulus now comes back
  `result: "recorded"`, `reasonCode: "stimulus_missing"`, never correct or
  incorrect. **Today's web and mobile clients will see this on the seeded note
  starter**, which has no stimulus.

### R4. Domain-task draft restore (C5, CR-A)

`PUT /api/learning/lesson-shell/:sessionId/task-draft` with a plain `draft` now
saves on every banked domain step (a step with `domainTask.itemRef`):

```
{ stepId, binding: { itemKey, itemVersion, planVersion }, baseRevision,
  stage: null, draft: { … }, work? }
```

- `draft` is the partial `domainResponse.value` for the step's schema, such as
  `{ route: [...] }`, `{ answers: {...} }`, `{ text }` or `{ program }`. It is
  stored and returned exactly as sent.
- `stage` must be null or omitted on these steps. Send the full `binding`
  including `itemKey` and `itemVersion`.
- 200: `{ saved, replayed, revision, savedAt, receipt }` with
  `receipt.status: "draft"`.

Restore from `taskSupport.drafts[stepId] = { revision, stage, draft, savedAt,
itemKey, itemVersion, planVersion, work?, submission? }` on
`GET /:sessionId` and on prepare with `resumeSessionId`; `taskSupport.work[stepId]`
is the receipt. There is no `taskDrafts` field. Restore when the step is current
and the receipt status is `draft`. On `conflict`, show the saved work but do not
apply it.

Two exceptions:

- **Whole-learner steps hold no draft** (HAR-\*, VIG-\* and the whole-learner
  pack schemas): 409 `work_not_available_for_step`.
- **A map draft equal to the served starter is refused**: 409
  `draft_is_served_starter`. The server cannot tell an untouched starter from a
  deliberately assembled identical route. To save a route the learner really
  built in that order, send `work` with at least one `placement` or `selection`
  part in the same request. Empty, partial and reordered itineraries save
  normally.

Other errors: 400 `invalid_task_draft`; 409 `stale_cursor`,
`stale_task_binding`, `draft_conflict`, `not_a_task_support_step` (a step with
no banked item and no `work`), `lesson_completed`; 413 `draft_too_large`.

### R12. Unscored skip or defer (C6, CR-A)

Delivered on `POST /api/learning/lesson-shell/:sessionId/answer`. There is no
`/defer` route.

```
{ stepId, response: {}, hintsUsed, clientEventId, inputMode,
  domainResponse: { schema: <the step's domainTask.schema>, value: {
    responseVersion: "banked-domain-response@v1", kind: "unscored_alternate",
    reason: "stimulus_unavailable" | "calibration_unavailable"
          | "access_need" | "learner_choice" } } }
```

Helper: `bankedUnscoredAlternate(reason, surface?)`. The request's `"access"`
reason is `access_need` here.

It is accepted on every step with `domainTask.itemRef`, whatever the schema or
the state of the bank row. The response is `result: "recorded"`,
`advance: true`, zero mastery and stars, `bankedResponse.status:
"unscored_alternate"` and `workReceipt.status: "skipped"`. No attempt is
counted, no item statistic or mastery evidence is written, and no adult review
is queued. Replay under the same `clientEventId` returns the same verdict.

- A malformed pass (unknown reason, extra field) comes back with
  `advance: false` and `bankedResponse.disposition: "repair"`.
- The session summary gains a `skipped` count. `attempted` no longer includes
  skipped steps, and a skipped check is not counted as a missed check.

### R10. Today resume target (CR-C)

Endpoint: `GET /api/learn/plan/today` with `?resume=1` or the header
`x-aivo-today-resume: 1`. Without the opt-in the response is unchanged. The
Today schemas are strict, so an always-on new key would break builds already in
the field; that is why the client must ask.

The fields appear on `data.todayTasksV2.primary.target` and
`data.todayTasksV2.additional[].target` (and in `data.todayTasks` when
`schemaVersion=2` is negotiated). `projectTodayTasksV2ToV1` keeps both fields.
Target kinds that can carry them: `resume`, `lesson`, `assignment`, `holiday`,
`targeted`.

```ts
// target.resume?: TodayResume      target.rewards?: RecognitionGrant
type TodayResume = {
  contractVersion: "today-resume/v1";
  sessionId: string;
  stepId: string;
  workRevision: number;            // 0 = nothing saved on the step
  artifactSummary: string | null;  // <= 240 chars, English, server-worded
  artifactParts: Array<{
    kind: "typed_step" | "edit" | "placement" | "selection"
        | "ink" | "voice" | "photo" | "workspace";
    count: number;
    of?: number;                   // "placement" on an ordering step only
  }>;
  outstandingQuestion?: string;    // the stored step's own prompt
  helpUsed: boolean;
  savedAt: string;                 // ISO 8601
  confirmed: boolean;              // the server always sends true
  contentChanged: boolean;
};
```

- `artifactSummary` describes the saved work by kinds and counts only. It
  never contains learner text, ink, audio or photo content. `artifactParts`
  lets the client word the summary in its own locale.
- The summary is `null` and the parts are empty on a whole-learner step, on any
  step of the Harmony, Vigor or Muse tutors, on reflect and check-in steps, and
  when nothing is saved on the step.
- `helpUsed` is true when a hint was revealed, the answer was modelled, or a
  non-accommodation support was served on that step. Read-aloud and other
  accommodations do not count.
- `confirmed` is the server half of local-versus-confirmed. Overlay `false`
  yourself while you hold a newer unsynced local draft.
- `contentChanged` is true when the saved record is bound to another item
  version, plan version or step wording than is served now. Show the work; do
  not apply it silently.
- `rewards` is the existing `RecognitionGrant`, present only on a completed
  task whose confirmed completion projection holds a grant for that
  `completionId`. It is absent while the grant is pending or ineligible and
  after a retraction.

`resume` is absent, and the client should fall back to its plain Start or
Resume action, when: the request did not opt in; the day is a rest day,
completed, awaiting Discovery or unavailable; the task is completed,
unavailable or pending validation; no session matches the task or two do; the
assignment was withdrawn, cancelled or re-versioned; or the deployment has no
learning service.

Cases not covered:

- **Web-local sessions** (the service-less runtime, including local
  development without learning-svc) have no saved-work store, so `resume` and
  `rewards` are always absent there.
- **A session not started from Today or an assignment** has no Today task to
  attach to.
- **Homework sessions** are not lesson targets.

Client follow-up: send the opt-in from `fetchTodayPlan` in
`apps/web/src/lib/api/adaptive-plan.ts` (shared with mobile). Nothing arrives
until it does. The web BFF calling a running learning-svc over HTTP was not run
end to end; each side is tested on Postgres separately.

## Contracts in progress

### R3. Scoped practice runner (CR-B)

Route: `POST /api/learning/lesson-shell/:sessionId/practice-run`, on the web
BFF allow-list.

Request body (unknown keys are refused):

| Field | Type | Notes |
| --- | --- | --- |
| `stepId` | string | The current step. |
| `binding` | `{ itemKey?, itemVersion?, planVersion }` | The same object the draft route takes. |
| `code` | string | At most 8,192 characters; not empty. |
| `runToken` | string | 1–128 characters of `A–Z a–z 0–9 . _ : -`. Echoed back. |
| `revision` | integer ≥ 0, optional | Your editor revision. Echoed back. |
| `language` | `"python"` or `"javascript"`, optional | Used only if the task declares no language. |

A 200 means the program ran, for `ok`, `error` and `timeout` alike:

```
{ runToken, revision, stepId, binding,
  sourceDigest,            // lowercase hex SHA-256 of `code` as sent
  language, status: "ok" | "error" | "timeout",
  stdout, stderr, stdoutTruncated, stderrTruncated,
  exitCode, durationMs, exampleInput: null, assessed: false, runnerVersion }
```

There is no pass or fail, no expected output and no receipt. A practice run
writes no attempt, statistics, mastery or verdict. The assessed submission is
still `POST …/answer` with `domainResponse: { schema: "PIXEL-CODE@v1", value:
{ program } }`.

Dropping late results: treat a response as current only if its `runToken` is
the one for your latest run, or its `sourceDigest` or `revision` matches the
editor now.

Limits: 8,192 characters of source; 2 seconds per run; 256 MB for Python and a
128 MB heap for JavaScript; 8,192 bytes per output stream, then cut and
flagged; 20 runs per minute per session and 120 per ten minutes per learner; no
network and no files.

| Status | `error` | Client action |
| --- | --- | --- |
| 200 with `status: "error"` or `"timeout"` | none | Keep the editor, show stderr or "stopped", let the learner edit and rerun |
| 400 | `invalid_practice_run` | Keep the editor; client bug unless the code is empty |
| 404 | `Session not found` | Keep the editor; do not retry |
| 409 | `stale_cursor`, `stale_task_binding` | Drop the result and resync |
| 409 | `practice_run_not_available_for_step` | Offer the unscored predict-the-output field for this step |
| 413 | `source_too_large` | Tell the learner the program is too long to run |
| 429 | `practice_run_rate_limited` (`retryAfterSeconds`) | Disable Run until the interval passes |
| 503 | `practice_runner_unavailable` (`reason`, `retryable`) | `retryable: true`: offer retry. Otherwise show the unavailable state and the predict-the-output field for the rest of the session |

Two limits to design around:

- **The route answers 503 in deployed environments until two settings exist.**
  The repository's deployment config has no `CODE_RUNNER_MODE` and no
  `TUTOR_SVC_URL` for learning-svc. Turning the runner on is an operator
  decision. The same gap already makes assessed Pixel submissions
  `inconclusive`. Keep the predict-the-output field as the standing fallback.
- **There is no visible example input.** The served `PIXEL-CODE@v1` payload has
  no input field, so a practice run gets empty stdin and `exampleInput` is
  `null`. A program that reads input returns `status: "error"`.

### R13. Generated studio task (C9, merged)

A served step that carries a generated activity has `step.studioTask` with
contract `aivo.studio-task.v1`. It is stored with the script, re-derived on
every cache read and sent to the client unchanged. The schema is
`studioTaskV1Schema` in `@aivo/lesson-shell`. It was written from the interface
in the request; `parseStudioTaskV1` is not in this repository, so the two have
not been run against each other.

Which actions are produced:

| Action | Generated templates |
| --- | --- |
| `mark` | `choose-answer`, `work-it-together`, `find-the-evidence`, `read-the-results`, `predict-first`, `look-back` |
| `order` | `put-in-order` |
| `compose` | `explain-your-thinking` (options are the sentence frames) |
| `sketch` | `draw-to-show` |
| `board` | `sort-into-groups`, `build-the-model` (a grouped board, below) |

- `model` (numeric counters) and `observe` (an adult's or a partner's record
  of an offscreen demonstration) have no lesson-shell template. They are
  served by the lesson studio (`aivo.lesson.v1`, `lesson-studio-contract.md`),
  whose generator emits all seven tools; its example now includes an
  `observe` step (`hat-retell.*`).

**Grouped board (B16–B18).** A `sort-into-groups` or `build-the-model` step
carries a `board` task whose columns are named:

```
{ …, action: "board",
  options: [{ id: "piece:<8 hex>", label }],          // the items, or the parts
  board: { cols, rows, groups: [{ id: "group:<col>", label, col }] },
  evidence: "review" }
```

- The groups are the sort's groups, or for a model what each part is or does.
  A piece's id is a hash of its own label and the pieces are served in id
  order, so neither the ids nor the order say where a piece goes, and
  `groups` never says how many pieces a column takes. Two lessons whose items
  are grouped differently project to the same task.
- Respond with `{ action: "board", placements: [{ pieceId, col, row }] }`,
  each piece once. Only the column is read; the row is free.
- The server maps the board onto the stored scene and the keyed scorer reads
  it against the held constraints: every piece in a column whose group takes
  it, no column over the number it holds. Every board that keeps them is
  right; there is no canonical board. Credit is the keyed ladder's, as for
  `order` and every other keyed step: all pieces right is `correct` (full
  credit unaided, half after a hint or a retry, a quarter after a modelled
  answer); a first miss is `incorrect`, `advance: false`, with no partial
  credit for the pieces that were right; a second miss is solved together
  (`support`, a quarter). On a miss, `workEvidence.feedback.target` is
  `{ kind: "item", id: <the learner's own misplaced piece> }`.
- A board with a piece still off it is held (`incomplete_response`) and a
  piece placed twice is held (`response_not_on_served_task`), never a miss.
- Fixtures: `FIXTURE_STUDIO_TASK_SORT_INTO_GROUPS`,
  `FIXTURE_STUDIO_TASK_BUILD_THE_MODEL`, `FIXTURE_STUDIO_BOARD_SUBMISSION`
  in `@aivo/ui-state-contracts`; answer samples `studio.board.*` in
  `packages/lesson-shell/fixtures/work-evidence-samples.json`.
- The Stage scene of these steps (`step.scene`, for a client that does not
  mount the studio task) is served without its key: every source's
  `category` is `"item"`, every zone `accepts: "*"` with `capacity` equal to
  the number of sources, and the sources are in piece-id order. Send the
  Stage `sceneResponse.placements` in that served order; the server maps it
  back. The solve-together reveal uses the same order.
- A lesson stored before these projections (no `studioTask` on such a step)
  is still served as it was stored.

Field choices:

- `taskId` is `<template>.<stepId>.<8-hex content hash>` and `version` is the
  template version. The same content gives the same id.
- `gradeLabel` comes from the grade target, not the enrolled grade.
- `mark` options are ordered by a hash of their labels, computed without
  reading which one is keyed; ids keep the original index (`option:<i>`).
  `order` options are the served items (`item:<i>`), and a served order equal
  to the keyed order is rejected at generation.
- `feedbackCue` is the task in its simplest wording, never the success
  feedback.
- `evidence` is `review` for server-keyed tasks, drawings and explanations, and
  `practice` for predictions and reflections. `observed` is never emitted.
- `transfer` is set on guided and practice tasks when the independent check has
  a studio task of its own.

**One deviation from the request: `hints` are sent only on tasks the server
does not score.** On a scored task a hint changes what a correct answer is
worth, and hints are served through the existing charged ladder
(`hint_requested`), so that hinted work is never recorded as independent.
Scored tasks expose `ClientStep.hintCount` instead.

`step.activity` is also on the wire, without the server-held `rubric` and
`content`. Its `responseBinding { surfaceId, carrier, partKinds, modes,
preferredMode, keyboardOperable, scoring, skip }` says where work is submitted
and whether the step may be passed (`work.disposition: "skipped"` is accepted
only where `skip` is true). Mount from `step.studioTask` when present,
otherwise from `step.activity.responseBinding`, otherwise the existing
renderer.

The prepare response carries `serveState`: `fresh`, `cached` or `authored`;
a 503 carries `serveState: "withheld"`.

Generation is driven by the learner's profile: response mode, reading load,
supports, accommodations, an interest theme, and the areas of the learner's IEP
goals with whether a goal aligns to this lesson's skill. The profile never
changes the grade band, the independent check or the objective.

Whether learners receive generated tasks at all depends on the serving mode.
Staging and production are pinned to authored lessons until a generated-lesson
evaluation is run and its scorecard sealed (see C10). `studioTask` is absent on
authored lessons. Nothing here has run against a live model or on a device.

### R14. Studio response, review and resume (C16, C17, merged)

There are no `studio-draft` or `studio-review` routes. The `StudioResponse`
union is accepted as requested, as a `studio` field on the two routes that
already save and submit work. It is stored as a `learner-work/v1` envelope in
the one work store, and the receipt is the one described under R5.

Which route takes which body:

| Screen | Route | Body |
| --- | --- | --- |
| A lesson-shell step with `studioTask` (R13) | `PUT …/lesson-shell/:sessionId/task-draft`, `POST …/lesson-shell/:sessionId/answer` | `studio` holding a `StudioResponse` (this section) |
| The independent try of a studio practice lesson (`practiceTurn`, step `sp-try`) | the same two routes | `studio` holding a `StudioResponse`, or a plain `work` envelope |
| The studio screens that play an `aivo.lesson.v1` sequence | the `aivo.lesson.v1` ports | the screens' own `Session` (save) and `Work` (check); see `lesson-studio-contract.md` |

The union has one definition, `studioResponseSchema` in `@aivo/lesson-shell`
(`@aivo/lesson-studio` re-exports it). Bounds: ids are 1 to 160 characters of
`A-Z a-z 0-9 _ . : -`; up to 12 marked or ordered ids; model values are
numbers from -1,000,000 to 1,000,000 or `null`; up to 16 composed fields of
up to 4000 characters; up to 48 placements on columns and rows 0 to 11;
`description` and `note` up to 2000 characters.

**Draft.** `PUT /api/learning/lesson-shell/:sessionId/task-draft`

```
{ stepId, binding: { planVersion }, baseRevision,
  studio: { contract: "aivo.studio-response.v1", taskId, version, response, inputMode? } }
```

- `taskId` and `version` are the served `studioTask.taskId` and
  `studioTask.version`. On a studio practice try they are the step id and `1`.
- Send `studio` or `work`, never both. `hintLevel` and `revisions[]` are not
  accepted: the server owns hints and history.
- 200: `{ saved, replayed, revision, savedAt, receipt }`, `receipt.status:
  "draft"`.
- 409 `draft_conflict`: `{ current, receipt, studio }`. `studio` is the newer
  draft as `{ contract, taskId, version, revision, savedAt, response }`.

**Resume.** `GET /:sessionId`, and prepare with `resumeSessionId`:
`taskSupport.studio[stepId] = { contract, taskId, version, revision, savedAt,
response }` for a step with a `studioTask`. It is absent when nothing is
saved, and when the step changed since the save (the saved envelope is then
still in `taskSupport.drafts[stepId]` with a `conflict` receipt). On a studio
practice try there is no served action to read the envelope against, so
restore it with `learnerWorkToStudioResponse({ action, options: [] }, work)`
from `@aivo/lesson-shell/client`, with the action the screen mounted.
Today resume (R10) reads the same saved draft.

**Review.** `POST /api/learning/lesson-shell/:sessionId/answer`

```
{ stepId, response: {}, hintsUsed, inputMode, clientEventId,
  studio: { contract, taskId, version, baseRevision, response } }
```

- The request's own `response` is not read when `studio` is present.
- `transfer` is not accepted. The transfer is its own step (the step whose
  `studioTask.taskId` is the practice task's `transfer.taskId`) and is
  reviewed as its own request.
- The response is the usual answer response, with `workReceipt` and, on a step
  with a `studioTask`:

```
workEvidence: { contractVersion: "work-evidence/v1", outcome, rubricId,
  criteria: [{ id, outcome: "met" | "not_met" | "blank" | "outside_rubric" | "not_read" }],
  feedback: { criterionId, target: { kind, id }, cue } | null,
  studio: { contract, taskId, version, disposition, feedbackCue?, receiptId } }
```

- `receiptId` is `receipt.receiptId`. `feedbackCue` is `feedback.cue`: the
  hint the ladder revealed for that miss, cleared against the key, or a
  neutral line. `feedback.target` names the learner's own mark (`option`,
  `item`, `source`) or the step.
- After a response that held the step, the next `baseRevision` is
  `workReceipt.revision`.
- A `compose` response sets the receipt's `inputMode` (`typed` → `type`,
  `aac` → `aac`, `dictated` → `voice`).

The four dispositions are a reading of the receipt. The receipt stays the
authority:

| `disposition` | `workReceipt.status` | `reasonCode` |
| --- | --- | --- |
| `independent` | `independent` | `null` |
| `observed` | `supported` | `adult_observation`, `partner_observation`, `practice_adult_observation` |
| `pending_review` | `submitted` | `rubric_review_pending`, `outside_rubric_review`, `scorer_unavailable`, `adult_review_pending` |
| `practice` | `unassessed` | `studio_practice`, a clarification reason, `observation_declined`, `not_observed`, any `practice_…` reason |
| `practice` | `supported` | `hint_used`, `revised_after_feedback`, `guided_practice` (a success with help) |
| `practice` | `submitted` | `null` (a miss the learner may revise) |
| `practice` | `skipped` | any |

`studioDispositionOf(receipt)` in `@aivo/lesson-shell/client` is that table.

What the server does with each action on a generated studio task:

- A keyed `mark`, `order` or grouped `board` is scored. A first miss returns
  `result: "incorrect"`, `advance: false`.
- Nothing marked, two marks, an incomplete order, a board with a piece off it
  or placed twice, the served order sent back,
  untouched frames, only spaces, or an id that is not on the task: `result:
  "recorded"`, `advance: false`, status `unassessed`, with `reasonCode`
  `blank_response`, `one_choice_needed`, `incomplete_response`,
  `unchanged_starter` or `response_not_on_served_task`. It is not an attempt
  and never a miss. After two of these the step closes unscored.
- `compose` and `sketch` with content are `pending_review`. No queue notifies
  an adult yet (R15's kindergarten review queue covers kindergarten artifacts
  only): the work is kept on the attempt and an authorized adult reads it
  through `GET …/task-work`. Do not promise a review.
- A sketch with strokes and nothing else is `practice` and moves on.
  `strokeCount` is never evidence.
- A grouped `board` (sort-into-groups, build-the-model; R13) is scored
  against the held key. Any other `board`, and `model`, are `practice`: no
  lesson-shell template serves them and no scorer reads them.
- `observe` is `observed`, never `independent`, whatever level was chosen.
  `declined` and `not_observed` are `unassessed` and never a miss.
- A hint, or an answer after feedback, makes a correct response `supported`.
  The modelled example (a `guided` step) is `supported` / `guided_practice`
  even when answered unaided.

On the independent try of a studio practice lesson (C16) the same request is
read by that step's own rules, and everything is practice. The answer carries
`practiceTurn` (status, the work handed back, one cue, `disposition:
"practice" | "observed"`) and no `workEvidence`.

- The learner's own content is `practiceTurn.status: "work_received"` and
  moves on.
- The starter sent back, nothing at all, or strokes with nothing else is
  `starter_unchanged`: the learner stays on the try. This differs from a
  generated sketch task on purpose. The try has explicit ways out ("I did it
  away from the screen", "Not now"); send those as C16's `work` envelope.
- An adult's observation is `observed`. `not_observed` and `declined` keep
  the learner on the try.

Codes:

- 400 `invalid_answer`, `invalid_task_draft` (a body the contract does not
  have, or both `studio` and `work`)
- 403 `adult_observer_required`: an `observe` response from a learner token,
  on the draft and on the review, on every step
- 403 `practice_observation_requires_adult`: a `work` envelope that records
  an observation on a practice try, from a learner token
- 409 `not_a_studio_step`
- 409 `stale_studio_task` with `current: { taskId, version }`
- 409 `studio_action_mismatch` with `expected`
- 409 `draft_conflict`, `stale_task_binding`, `stale_cursor`,
  `answer_key_reused`
- 413 `work_too_large`

Client notes:

- The web-local runtime under `apps/web/src/app/api/lesson-shell` parses
  `studio` and drops it, then scores its own `response`.
- `workReceipt.evidence` and `workEvidence` are present on every generated
  step, including one answered the old way. `evidence` names the served
  content version, the rubric id, the scorer and the response method.
- Sample answer responses for each case are in
  `packages/lesson-shell/fixtures/work-evidence-samples.json`.

Nothing here has run from a web or native client, against a live model or in
a deployed environment.

For the studio screens that play an `aivo.lesson.v1` sequence, the wire bodies
are settled in `docs/learner-experience/lesson-studio-contract.md`. Every
studio learner route answers a learner whose discovery is not complete with
`409 { error: "discovery_review_required", state: "missing_brain" }` (not an
`aivo.lesson-error.v1` body; see "Discovery release hold"). Those
screens hand their ports the `Session` and `Work` objects, not this union, so
`Session` and `Work` are the save and check bodies there. The union is the
same `aivo.studio-response.v1` value, and that document gives the mapping
from `Work` to it (`studioResponseFromWork`).

### R15. Kindergarten artifact follow-ups

Merged on `claude/awesome-goldberg-kxfzxo`. The owner settled the open
questions (adult review of kept drawings and recordings, and kindergarten
photo under the privacy defaults below); this is the as-built contract.
Every route is in tutor-svc, on the web BFF allow-list and in
`packages/api-client/openapi/tutor-svc.json`. Implementation:
`services/tutor-svc/src/routes/kArtifacts.ts`, the photo route in
`routes/kLessons.ts`, `lib/k-photo.ts`, `lib/k-artifact-review.ts`,
`lib/k-photo-retention.ts`, tables from migration 0449.

#### Kindergarten photo (learner)

**Capture.** On a step whose `work.responseModes` lists `photo` (draw steps):

```
POST /api/tutor/k-lessons/:sessionId/steps/:stepId/photo
Content-Type: image/jpeg | image/png          body: the raw image bytes
→ 201 { photo: { artifactRef: { kind: "photo", artifactId }, contentType,
                 byteSize, width, height, capturedAt, expiresAt, retentionDays } }
```

Then save it as a draft or hand it in exactly like a drawing:
`responseMode: "photo"`, `artifactRef` from the reply,
`interpretation: { status: "confirmed", text: null }`. The receipt is
`unassessed` / `not_scored`, `countsTowardMastery: false`,
`review: "available"`. A photo is never scored, never assessed, never sent to
a model, a recognizer or any third party, and nothing looks for faces or
anything else in it.

**Whether to offer it.** Open and `GET …/steps` return
`work.photoCapture: { status, reason?, contentTypes, maxBytes, retentionDays }`.
`status` is `available`, `consent_required` (with the consent `reason`) or
`unavailable` (the consent ledger could not be read). Offer the photo option
only when it is `available`; otherwise show the step's other options.

**Refusals, in the order they are checked** (nothing is stored on any of them):

| Status | `error` | When |
| --- | --- | --- |
| 409 | `discovery_review_required` | the learner's discovery is not released (see "Discovery release hold") |
| 409 | `session_closed` | the lesson is complete |
| 403 | `photo_capture_not_permitted` | the caller can reach the lesson but is not the learner, a guardian, or an assigned teacher or therapist (a service, a caregiver, an administrator, platform staff); an adult with no relationship gets the K routes' usual 403 first |
| 404 | — | the step is not in this lesson |
| 422 | `work_modality_unsupported` | the step does not take `photo`; carries `supportedModes` |
| 403 | `photo_consent_required` | no guardian `k_photo_capture` consent in effect; carries `reason` (`no_record`, `withdrawn`, `revoked`, `expired`, `not_yet_effective`, `not_recorded_by_guardian`) and `supportedModes` without `photo` |
| 503 | `photo_consent_unavailable` | the consent ledger could not be read (`retryable: true`) |
| 415 | `photo_type_unsupported` | not `image/jpeg` or `image/png`, or the bytes are not what the header says; carries `contentTypes` |
| 413 | `photo_too_large` | over `maxBytes`; carries `maxBytes` |
| 422 | `photo_unreadable` | not a complete JPEG or PNG, or a side over 12,000 pixels |
| 503 | `photo_storage_unavailable` | the private store refused the write (`retryable: true`) |

Handing in or saving a draft with a kindergarten photo also refuses: 403
`work_artifact_not_authorized` (another learner's, deleted or past its
retention), 409 `work_artifact_session_mismatch` / `work_artifact_step_mismatch`
(captured on another session or step; take a new photo on this step), 409
`work_artifact_version_mismatch` (an `assignmentId` or `assignmentVersion`
on a kindergarten photo), 403 `photo_consent_required` (consent withdrawn
since capture), 503 `photo_consent_unavailable`. A photo reference that is
not a kindergarten photo is still checked against the homework artifact store
as before.

**Consent.** The purpose is the consent type `k_photo_capture` in the
canonical consent ledger (`consents`). The guardian records it through
data-governance-svc `POST /consent` with
`{ subjectId: <learnerId>, consentType: "k_photo_capture", granted: true }`
(guardians only; it is not a school-official type) or through the web's
service-token mirror. The photo route reads the latest row for the learner in
the learner's tenant: it must be granted, unrevoked, inside its effective
window, and recorded with a guardian role (`parent`). The type authorizes no
data purpose: a photo never personalizes, trains or reaches a model. No
consent screen sends this type yet (see the handoff, item 8).

**Storage.** The scratch pad's private object store (same bucket and
`SCRATCH_PAD_S3_*` / `SCRATCH_PAD_LOCAL_DIR` settings), key
`scratch-pad/<tenantId>/<learnerId>/k-photo-<photoId>/photo.<jpg|png>`. No
public URL exists; the key never leaves the service (not in replies, logs or
audit rows). Before storage every JPEG APP1–APP13 and APP15 segment (EXIF,
GPS, XMP, IPTC, ICC), every comment and any non-JFIF APP0, and every PNG chunk
other than `IHDR PLTE IDAT IEND tRNS gAMA cHRM sRGB sBIT bKGD pHYs` (so
`tEXt`, `zTXt`, `iTXt`, `eXIf`, `tIME`) are removed; pixel data is copied
unchanged. HEIC, GIF and WebP are refused.

**Retention and deletion.**

- A photo expires `K_PHOTO_RETENTION_DAYS` after capture (server config,
  1–365, default **90**). Expiry is enforced on every read at once; the
  hourly sweep `tutor-k-photo-retention` (@aivo/scheduling: advisory lock and
  `daily_job_runs` ledger) then deletes the object and leaves a tombstone row
  (`deleted_reason: "retention"`).
- A guardian can delete a photo at any time (below). The object is deleted
  at once; a storage failure stays queued and the sweep retries it.
- Learner erasure (learning-svc's governance erase, the shared-DB subscriber)
  deletes every photo row and review row and, in the same transaction, queues
  every stored photo object in `tutor_k_photo_object_deletions`; the sweep
  deletes the objects. The DSAR export carries photo metadata and review
  notes, never the storage key, the reviewer's user id or the image bytes.
- Size cap: `K_PHOTO_MAX_BYTES` (64 KiB–20 MiB, default 5 MiB).

#### Adult review of kept drawings, recordings and photos

The review-queue item type is `k_artifact`: one handed-in kindergarten answer
that kept an artifact by reference (`ink`, `voice` or `photo`), opened by its
`artifactRef`. It sits with the K5 try-at-home adult routes, not in
learning-svc's `GET /api/learning/domain-reviews`, because every decision on
that queue scores a rubric and can feed mastery, and this one never does.

**Who.** The learner's guardians (parent of record, co-parent seat, guardian
grant) and the adults with an active teacher or therapist relationship to the
learner (accepted grant, teacher or therapist link, active caseload), from the
canonical resolver (`requireLearnerRelationship`). Refused: an adult with no
reviewing relationship, a caregiver included (403 `not_a_reviewer`), platform staff and district or school
administration even with a support reason (403 `not_a_reviewer`; they keep the
audited privacy and erasure processes), another tenant (403), the learner
(403 `adult_only`), a service (403 `service_not_a_reviewer`), no learner
(404 `learner_not_found`). Deleting a photo is for guardians only.

**Routes.** All under `/api/tutor/k-lessons/`:

| Route | Body | Reply |
| --- | --- | --- |
| `GET learners/:learnerId/artifacts?state=available\|reviewed` | — | `{ learnerId, items: [item] }`, newest first, at most 200 |
| `POST learners/:learnerId/artifacts/open` | `{ artifactRef }` | `{ learnerId, item \| null, media }` |
| `PUT learners/:learnerId/artifacts/review` | `{ artifactRef, seen?: boolean, note?: string \| null }` | `{ changed, review, receiptReview: "reviewed" }` |
| `GET learners/:learnerId/photos` | — | `{ learnerId, canDelete, photos: [photo] }` |
| `DELETE learners/:learnerId/photos/:photoId` | — | `{ deleted: true, replayed, deletedAt, objectDeleted }` |
| `GET artifact-reads/:token` | — | the image bytes |

```
item:  { itemType: "k_artifact", artifactRef, artifactKind: "ink" | "voice" | "photo",
         sessionId, stepId, taskId, skillId, phase, attemptNo, title, prompt, recordedAt,
         review: "available" | "reviewed",
         reviews: [{ reviewerRelationship: "guardian" | "teacher" | "therapist",
                     seen, note, revision, reviewedAt, mine }],
         media: { available: boolean, reason: string | null } }
media (open): { available: true, contentType, width?, height?,
                read: { url: "/api/tutor/k-lessons/artifact-reads/<token>", expiresAt } }
            | { available: false, reason }
photo: { artifactRef, sessionId, stepId, contentType, byteSize, width, height,
         capturedAt, expiresAt, handedIn, state: "stored" | "deleted" | "expired", deletedAt }
```

- `media.reason`: `audio_not_retained` (a recording: the speech relay keeps
  no audio, so there is nothing to play; the item is still reviewable),
  `photo_deleted`, `photo_expired`, `drawing_unavailable` (the scratch pad has
  no stored preview, or the pad was withdrawn), `read_unconfigured`
  (production without `K_ARTIFACT_READ_KEY`).
- Open accepts a photo that was stored but not handed in (`item: null`), so a
  guardian can look before deleting; a drawing or recording that was never
  handed in is 404 `artifact_not_found`. A malformed reference is 400
  `invalid_artifact_ref`.
- **The read.** `media.read.url` is a five-minute read (behind the BFF:
  `/api/bff/tutor` + the url). The token is sealed (AES-256-GCM, opaque; no
  id in the URL), names the photo or the answer row and the adult who opened
  it, and is re-authorized when used: another adult (404 `read_not_found`), a
  relationship that ended (403), an expired read (410 `read_expired`), a photo
  deleted or expired since (410 `photo_unavailable`) and the discovery hold
  (409) read nothing. Replies are `cache-control: private, no-store`,
  `x-content-type-options: nosniff`; a drawing is the scratch pad's stored SVG
  preview served with `content-security-policy: default-src 'none'; …; sandbox`.
  Request a new open when a read expires.
- **A review** is a note (trimmed, at most 1000 characters), `seen: true`, or
  both; empty is 400 `invalid_review`. One review per adult per item: the
  same body again is `changed: false` and writes nothing; a different body
  replaces it (`revision` + 1). A body with `score`, `criteria` or `decision`
  is 400 `review_is_not_a_score`. A review never scores, never moves mastery,
  never writes an outcome, progress or evidence row, and is not a K3 rubric
  review.
- **The learner's receipt.** Once any adult has reviewed an item, its receipt
  (answer replay, open, `GET …/steps`, completion, `GET …/receipt`) reads
  `review: "reviewed"` instead of `"available"`. Nothing else in the receipt
  changes. Learner copy may say a grown-up looked at the work; it must not
  show the note, praise, a score, stars or "correct". A symbol selection kept
  without a verdict still reads `"available"` and is not in this queue.
- **Discovery hold.** List, open, review and read answer a learner whose
  discovery is not released 409 `discovery_review_required`. The photo list and
  a guardian's delete are never held.
- **Audit.** Rows for the capture (`TUTOR_K_PHOTO_CAPTURED`), each list
  (`TUTOR_K_ARTIFACTS_LISTED`), each open (`TUTOR_K_ARTIFACT_OPENED`) and media
  read (`TUTOR_K_ARTIFACT_READ`; both strict: no audit row, no media, 503
  `audit_unavailable`), each review that changes something
  (`TUTOR_K_ARTIFACT_REVIEWED`) and each delete (`TUTOR_K_PHOTO_DELETED`).
  Details carry kinds, counts, relationships and a note's length, never an
  artifact id, a storage key, a note's words or image bytes.

#### Voice and end-to-end verification

- **Voice.** Unchanged: send `responseMode: "capture_denied"` with
  `captureDenied: { mode, reason }` when the relay refuses (the child stays on
  the step) and `responseMode: "defer"` for "Save it for later".
- **Not run.** No kindergarten web or native client has called these routes;
  the S3 store path (only the local-disk store was exercised), a real speech
  relay and a deployed `K_ARTIFACT_READ_KEY` were not run. Tests:
  `services/tutor-svc/tests/r15-k-artifact-review-photos.test.ts` and
  `services/learning-svc/tests/r15-k-photo-erasure.test.ts` (real Postgres).
  End-to-end runs belong in the release matrix (C12).

### R11. Secondary evidence forms (C17, C8, C22, C23 and C24 merged)

The contract and the scorer are merged. Four scored lessons serve forms:
Grade 8 debugging, Grade 10 planning, Grade 11 calculus and Grade 12
statistics (see "Lessons that serve a form" below).

A step that asks for the learner's own work on a fresh independent check
carries:

```
evidenceForm: { formId, version,
  fields: [{ id, kind: "number" | "text" | "table" | "ordering" | "interval",
             label, unit?, rows?, cols? }],
  assistanceAllowed: false }
```

When `evidenceForm` is absent the step makes no independent
constructed-response claim. Four optional field keys were added, because the
requested shape could not say what is ordered or what a table's columns are:
`options: [{ id, label }]` on an `ordering` field, `columns` and `rowLabels`
on a `table` field, and `optional: true` on a field the learner may leave
empty (it is saved and never graded).

The response rides in the existing `work` field, on `PUT …/task-draft` and on
`POST …/answer`. Helpers in `@aivo/lesson-shell/client`:

- `evidenceFormToLearnerWork(form, { values }, { stepId, responseMode })`
- `learnerWorkToEvidenceFormResponse(form, work)`

`values[fieldId]` is one of `{ kind: "number" | "text", value }`, `{ kind:
"table", cells }`, `{ kind: "ordering", order }`, `{ kind: "interval", lower,
upper }`. Numbers are sent as typed (`6 m/s`, `-0.5`, `3/4`).

| Reading | `result` | `advance` | `workReceipt.status` / `reasonCode` |
| --- | --- | --- | --- |
| Every criterion met | `correct` | true | `independent`, or `supported` after help |
| A criterion not met, first time | `incorrect` | false | `submitted` / `criterion_not_met` |
| A criterion not met, second time | `incorrect` | true | `submitted` / `criterion_not_met`; no credit, nothing revealed |
| Blank, or a part still empty | `recorded` | false | `unassessed` / `blank_response` or `incomplete_response` |
| No form work at all (a choice or a tap) | `recorded` | false | `unassessed` / `form_response_required` |
| Outside the rubric | `recorded` | true | `submitted` / `outside_rubric_review` |
| Definition missing, or its scorer failed | `recorded` | true | `submitted` / `scorer_unavailable` |

`workEvidence.criteria` gives each criterion's id and outcome, and
`workEvidence.feedback` is `{ criterionId, target: { kind: "field", id }, cue
}` for the first criterion to revisit. No accepted value, criterion text or
pattern is sent. A blank or unfinished response is not an attempt; after two
of them the step closes unscored. A response an accessible route gives
(`inputMode: "aac"`, `"switch"`, `"partner"`) earns what the same response
earns typed.

#### Lessons that serve a form (C22, C23, C8, C24)

Four scored lessons now have a version 2 whose independent check, transfer
item and reserve forms are evidence forms (`kind` stays `"mcq"`, `choices`
is absent). Version 1 (selections) stays registered and is what every
client gets unless it declares the renderer:

```
POST /api/learning/lesson-shell/prepare
{ …, clientCapabilities: { …, evidence_form: true } }
```

`evidence_form` sits beside the support capabilities in `clientCapabilities`
and is not a support capability (it is never recorded on the support
ledger). Absent or false: the client is selected version 1. A session
already prepared keeps its version on resume, whatever the client declares
then; a client that cannot render a form and is resumed onto a version 2
session gets `recorded` / `form_response_required` for a tap and is never
marked wrong.

All four go through one serving gate at prepare, with the one capability
name above:

- **Renderer.** Version 2 is selected only for a client that declares
  `evidence_form: true`; any other client is selected version 1.
- **Course.** A lesson whose course scope names courses (any assignment
  status other than `band_sequence_validated`) is offered, at either
  version, only to a learner enrolled in one of them, read from the class's
  resolved course and the learner's active classroom enrollments. Of the
  four, only the calculus lesson (Calculus or AP Calculus AB) and the
  statistics lesson (AP Statistics or Statistics) carry such a scope; the
  Pixel and Compass lessons carry none and are served as before. A learner
  who is not enrolled is selected neither version and gets what the
  objective served before scored lessons (studio practice or the authored
  rotation); nothing new is shown.

A version the gate withholds is logged by reason code
(`lesson_shell.scored_lesson_withheld`, `evidence_form_unsupported` or
`course_not_enrolled`); nothing about it is sent to the client.

| Lesson | Version 2 template | Forms (`formId@version`) |
| --- | --- | --- |
| Pixel, Grade 8, `csta.2-AP-17` | `pixel.debug-boundary-error.v2` | `pixel.debug-test-table@1` (check), `.transfer@1`, `.recheck@1`, `.delayed@1` |
| Compass, Grade 10, `aivo.executive-function.10.replan-on-constraint` | `compass.replan-on-constraint.v2` | `compass.replan-schedule@1` (check), `.transfer@1`, `.recheck@1`, `.delayed@1` |
| Nova, Grade 11, `aivo.math.11.derivative-as-limit` (Calculus, AP Calculus AB) | `nova.derivative-as-limit.v2` | `nova.derivative-limit.check@1`, `.transfer@1`, `.recheck@1`, `.delayed@1` |
| Nova, Grade 12, `aivo.math.12.two-sample-inference` (AP Statistics, Statistics) | `nova.two-sample-inference.v2` | `nova.two-sample.check@1`, `.transfer@1`, `.recheck@1`, `.delayed@1` |

Debugging form fields: `tests` (table, 5 rows by 3 columns: input list,
expected result, what the program does) and `repair` (text). The program
and its rule are printed in the step's `visual.passage`. Planning form
fields: `goal` (text), `affected` (text, task letters), `schedule` (table,
one row per day with `rowLabels` "Day 1"…, one column per person) and
`tradeoff` (text). The tasks, the old plan and the deadline are printed in
`visual.passage`. `workEvidence.feedback.cue` may name a row or a day ("Trace
row 2 again…", "Look at Day 4…"); its `target` is the field.

Calculus form fields: `steps` (table, 3 rows by 2 columns: `Step h`, `Secant
slope`), `quotient` (text), `limit` (number; the transfer item expects a
unit typed with it, e.g. `7 m/s`) and `meaning` (text). Statistics form
fields: `difference` (text), `method` (text), `conditions` (text),
`estimate` (number), `interval` (interval) and `conclusion` (text). A table
row may be left empty (two filled rows are enough). An estimate or interval
may be typed as a proportion (`0.14`) or in percentage points (`14`, `14%`).

## Related merged behaviour the client will notice

- **Reading answers (B4):** `{ answers: { [questionId]: label } }` with the
  historical id `String(index)` scores correctly, as do web's `q0` keys. An
  empty response now returns `bankedResponse.disposition: "repair"` with
  `reasonCode: "unanswered_questions"` and the open ids in `repair.targets`,
  and does not advance. After two repair requests the step closes unscored.
- **Map route (B5):** the server cannot tell an untouched starter route from a
  deliberately assembled correct one. The empty-itinerary fix is required on
  the client.
- **Story-emotion item (HAR-ID):** it is scored only when the tenant flag
  `wholeLearnerHealthSel` is on and the item has an approval binding. The
  seeded starter has no binding, so it is recorded and never scored.
- **Share (HAR-ID):** native submits `{ shareRequested: true, selected }` as an
  answer. The server reads that as `optional_disclosure` and never scores it.
- **PE movement (C7):** every `move` step is participation: `result:
  "accepted"`, zero mastery, zero stars, `validity: "unscored"`, `reasonCode:
  "movement_self_report"`. The server accepts `{ count: n }` for any n,
  `{ acknowledged: true }` and `{}`, so a rest or "done for now" control can
  post any of them.
- **Input mode:** both clients send `inputMode: "tap"` for every domain
  response. Send the real mode (aac, switch, type); the receipt echoes it.
- **Lessons paused (C10):** in a deployment configured to generate lessons,
  the incident kill switch pauses them instead of serving an authored
  template. `POST /api/learning/lesson-shell/prepare` for a fresh lesson then
  answers `503` with `{ error: "lesson_generation_paused", code:
  "lesson_generation_paused", retryable: true, state: "paused", reason:
  "generation_paused", languageState }`, plus `resume: { sessionId,
  stepIndex, lessonTitle, savedAt, assignmentVersion }` when the learner has a
  saved session for that tutor. Nothing was started, charged or scored.
  Resuming a saved session (`resumeSessionId`) still returns `200` with the
  saved lesson. While paused, `GET /api/learning/lesson-shell/tutors?learnerId=`
  adds `lessonServing: { state: "paused", code: "lesson_generation_paused",
  retryable: true }`; the field is absent otherwise. This is a different code
  from the existing `lesson_generation_unavailable` (`state: "preparing"`).
  Both are in `PREPARE_TYPED_REPLY_STATUS` with fixtures
  (`FIXTURE_PREPARE_LESSON_GENERATION_PAUSED`). Client work: show a calm
  "lessons are paused, your saved work is safe" state with the resume action
  when `resume` is present; an older client shows its generic error. No
  deployed environment can be paused today, because none is configured to
  generate.
- **Generated-only starts (CR-E):** in a deployment configured to generate
  lessons (`llm_required`), two more starts stop serving authored content.
  None of this applies to today's deployed environments, which are pinned to
  authored serving and behave as before.
  - A concept request that has reviewed concept content is answered with a
    generated lesson for that concept. `concept` on the response then has
    `bundleId: null`, `reviewStatus: null` and `diagrams: []`; the lesson is
    an ordinary generated lesson. If it cannot be generated the reply is the
    existing `503 lesson_generation_unavailable`. A pause answers the existing
    `503 lesson_generation_paused`.
  - A lesson start for which no plan can be built answers `200` with
    `status: "empty_curriculum"` and `stateContext: { reason:
    "lesson_plan_unavailable", reasonCode: "grade_target_unresolvable",
    missing: "grade_target", subject }`. Nothing was started. It is not
    retryable by the learner: the learner's grade has to be set by an adult.
    An older client shows its generic empty-curriculum state.
  - `GET /api/learning/lesson-shell/tutors?learnerId=`: per tutor,
    `readinessV2.inventory` is `generated_eligible` or `certified` (never
    `authored`), the state is `ready` or `unavailable` (never
    `practice_only`), and `nextLessonTitle` is the objective's title.
- **Homework is labelled as the homework stage (CR-E):** a served prepare
  response now carries `servedStage: "lesson" | "homework_socratic_stage"`.
  Homework mode is unchanged in every configuration. Its response still has
  `contentSource: "authored"` and `serveState: "authored"` (closed unions),
  but it is the typed stage compiled from the learner's own confirmed
  question, not an authored lesson. Client work: where a surface labels the
  content source (the adult "Authored lesson" label), read `servedStage`
  first and do not show that label for `homework_socratic_stage`. The field
  is absent from an older server.
- **Support view consent (2026-11-25, identity-svc, migration 0452):** a
  support agent may now ask the subject, or the current guardian of a minor
  learner, for consent before a view session. The web app's BFF forwards
  the subject side: `GET /api/impersonation/consent-requests` lists the
  caller's requests (`support-consent-requests/v1`: `id`, `relationship`
  `self` | `guardian_of_learner`, `subjectFirstName` for a guardian,
  `status` `pending` | `granted` | `declined` | `expired` | `revoked`,
  `durationSeconds`, `expiresAt`, `consentId`), and
  `POST /api/impersonation/consent-requests/{id}/decision` takes
  `{ decision: "grant", affirmed: true }` or `{ decision: "decline" }`. A
  new request arrives as an in-app notification (template
  `support_consent_request`). The existing consent list and revoke
  (`GET /api/impersonation/consents`, `DELETE …/consents/{id}`) are
  forwarded too. The staff console routes and every refusal code are in
  `missing-screens-handoff.md` item 7; no screen consumes them yet.
- **Content review identity (2026-11-25, learning-svc, migration 0451):**
  `POST /api/learning/content-reviews` records the signed-in reviewer only
  (registered, active, holding the qualification claimed), and one person
  cannot give two approvals for the same content. See
  `missing-screens-handoff.md` item 3.
- **Generated-lesson reserve:** in a deployment configured to generate
  lessons (`llm_required`), each learner keeps two to three school days of
  generated lessons ready per subject, made ahead by the same generator,
  gates and answer isolation as a fresh lesson. A fresh lesson start now has a
  deadline (`LESSON_FRESH_DEADLINE_MS`, default 8000 ms). When the fresh
  generation fails or misses the deadline, prepare serves a lesson from the
  reserve instead of the "preparing" 503. None of this applies to today's
  deployed environments, which are pinned to authored serving.
  - `POST /api/learning/lesson-shell/prepare` (a fresh start): the discovery
    hold and the pause are answered first, unchanged; a pause is always
    `503 lesson_generation_paused` and never serves a reserve lesson. A
    reserve serve is `200` with the normal prepare body and
    `serveState: "reserve"`, plus
    `servingReceipt: { origin: "reserve_generation", reserveItemId,
    generationId, contentHash, contentGeneratedAt }` (the lesson's own
    generation, hash and generation time). `contentSource` stays
    `"generated"`. It is an ordinary generated lesson: the same independent
    check, `learner-work/v1` receipts, mastery and XP rules; nothing is
    credited for being served.
  - A lesson is served from the reserve only while it still matches the
    current plan and profile: objective, grade target, rubric version,
    profile revision, the prompt, model-policy and safety-policy versions, and
    the exact grounding of the cell. A row that no longer matches is
    invalidated with a typed reason (`profile_revision_changed`,
    `grade_target_changed`, `plan_changed`, `rubric_changed`,
    `content_review_revoked`, `prompt_version_changed`,
    `model_policy_changed`, `safety_policy_changed`, `subject_withdrawn`,
    `serving_mode_changed`) and is never served; a row expires seven days after
    the school day it was prepared for.
  - Resume (`resumeSessionId`, Today resume) returns the exact lesson that was
    served, with the same `serveState: "reserve"` and `servingReceipt`. A
    retry with the same `Idempotency-Key` returns the same session: a reserve
    lesson is claimed once per request, never twice.
  - When nothing in the reserve matches, the reply is the existing
    `503 lesson_generation_unavailable` (`state: "preparing"`, `serveState:
    "withheld"`), now with an optional
    `readyTutors: [{ tutorSlug, subject, nextLessonTitle }]` (at most 3):
    subjects that can start now, a subject with a ready reserve lesson first
    (its next lesson title), then subjects whose fresh path is healthy
    (`nextLessonTitle: null`). A deadline miss has `reason:
    "fresh_deadline_exceeded"`. Fixtures:
    `FIXTURE_PREPARE_RESERVE_SERVED`,
    `FIXTURE_PREPARE_UNAVAILABLE_WITH_READY_TUTORS` (`@aivo/ui-state-contracts`).
  - `GET /api/learning/lesson-shell/tutors?learnerId=`: under `llm_required`,
    a tutor's `readinessV2.state` is `ready` only when its fresh path is
    healthy (not three failed fresh generations in a row in the last ten
    minutes) or a reserve lesson is ready for the learner's current profile
    revision; otherwise `preparing`. For an ADULT caller only, `readinessV2`
    adds `reserve: { readyDays, oldestCreatedAt }`. The learner's own read
    never carries it.
  - Adult lesson detail (`GET /api/learning/learners/:learnerId/adaptive/domains/:tutorSlug`
    `sessions[]`, and the session adaptive summary
    `GET /api/learning/learners/:learnerId/sessions/:sessionId/adaptive-summary`
    and `.../adaptive/sessions/latest-summary`) adds
    `contentProvenance: { origin: "reserve_generation", label: "Prepared
    ahead (generated)", generatedAt }` on a reserve-served session; absent on
    every other session.
  - Internal (service identity): `POST
    /api/learning/lesson-reserve/internal/fill` `{ learnerId, trigger:
    "enrollment" | "discovery_release", tutorSlugs? }` queues a fill (202);
    `GET /api/learning/lesson-reserve/internal/health` returns the depth per
    subject for the platform-admin health view (aggregates only). Metrics:
    `lesson_reserve_claimed_total{tutor,format,cause}`,
    `lesson_reserve_empty_total{tutor,format}`,
    `lesson_reserve_invalidated_total{reason}`,
    `lesson_reserve_filled_total{outcome,trigger,format}` and the gauge
    `lesson_reserve_depth{subject,measure}`; no learner ids in any label.
