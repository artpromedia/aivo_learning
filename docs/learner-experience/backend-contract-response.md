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
| R1 listening stimulus | In progress | CR-A | `payload.stimulus` as requested |
| R2 rhythm calibration | Merged | C6 | `bankedResponse.status = "uncalibrated"` |
| R3 practice runner | Not built | none yet | see R3 |
| R4 domain draft restore | In progress | C5, CR-A | resume field is `taskSupport.drafts[stepId]`, not `taskDrafts` |
| R5 work receipt | Merged, two fields in progress | C5, CR-A | `workReceipt.status`, not `receipt.disposition` |
| R6 kindergarten artifacts | In progress | C13 | reference object from `learner-work/v1` |
| R7 homework confirmation | In progress | C18 | see R7 |
| R8 coach response shape | Merged | C2, C3 | `coaching.action`, schema verbatim |
| R9 done without work | Merged | C1 | no per-item receipt; see R9 |
| R10 Today resume target | In progress | CR-C | `resume` on the Today target |
| R11 secondary evidence forms | Not started | C17, C8, C22–C24 | waits on C9 |
| R12 unscored skip or defer | In progress | C6, CR-A | on `POST …/answer`, not a new route |

## Merged contracts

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

Differences from the request:

- The field is `status`, not `disposition`. Show "independent" wording only
  when `status === "independent"`.
- `workRef` is not a single string. Use `attemptKey` to name a submission and
  `workDigest` plus `revision` to name the saved work.
- `assistance` (`"none" | "cue" | "worked_example" | "partner" |
  "observation"`) and `inputMode` are being added as optional fields under
  CR-A. Until they merge, treat a missing `assistance` as unknown, not as
  `"none"`.
- `"self_reported"` is not added to this enum. See R9.

A receipt is absent on a verdict stored before this contract existed. Today it
is also absent on a whole-learner `not_yet` verdict, and it has not been
confirmed on a banked repair request; CR-A is closing both. The
web-local runtime under `apps/web/src/app/api/lesson-shell` parses `work` and
drops it, so a missing `workReceipt` means "not saved by this runtime".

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
- The pinned instruction, schema and versions are in
  `packages/answer-withholding/fixtures/homework-coaching-contract.json`, and
  `GET /api/ai/homework/coaching-contract` publishes them.

In progress under C3: when `action.action === "parallel_example"`, an `example`
object `{ exampleId, text, disclosureVerified: true }` beside the action. It is
absent when the example did not clear the release decision, so the rule for the
client is: no `disclosureVerified: true`, no example on screen, in audio or in
an accessible label. The same payload will back the worksheet example cards.

Today the only approved example is the deterministic arithmetic one the ladder
already serves, so word problems have no `parallel_example`.

Deploy order: ai-svc before tutor-svc. New tutor-svc against old ai-svc serves
the neutral cue on every turn.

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

Show XP only from `evidence.xpEarned` when `basis === "server_events"`. The
request body's `problemsAttempted` and `problemsCompleted` are recorded as a
self-report and no longer change rewards.

For an independent demonstration to be recognised, the check must be sent with
`studioPhase: "attempt"` before any helper reply on that item. Mobile sends no
`studioPhase` today, so it never produces one.

## Contracts in progress

### R1. Listening stimulus (CR-A)

Target: `payload.stimulus?: { kind: "audio"; url: string; transcriptText?:
string }` on CAD-NOTE and listening items, never derived from the key. When it
is absent, submit the unscored alternate described under R12 with reason
`stimulus_unavailable`. The seeded note starter has no stimulus and none is
being invented for it.

### R4. Domain-task draft restore (C5 merged, CR-A in progress)

The resume field is `taskSupport.drafts[stepId]` on
`GET /api/learning/lesson-shell/:sessionId` and on prepare with
`resumeSessionId`, holding `{ revision, stage, draft, savedAt, … }`.
`taskSupport.work[stepId]` holds the receipt. There is no `taskDrafts` field.

As merged, `PUT …/task-draft` with a plain `draft` returns 409
`not_a_task_support_step` for a step that has no task-support schema; it saves
when the body carries a `work` envelope (`learner-work/v1`). CR-A is extending
plain `draft` save and restore to every banked domain schema.

### R6. Kindergarten drawing, voice and photo (C13)

The answer body will take a `learner-work/v1` artifact reference, never raw
SVG, strokes or audio:

```
{ kind: "ink", scratchPadSessionId, artifactId, artifactRevision, recognitionId? }
{ kind: "voice", attemptId, digest }
{ kind: "photo", artifactId, assignmentId?, assignmentVersion? }
```

with a `responseMode` covering ink, voice, photo, symbol, observation and
defer. Which endpoint mints each reference for a kindergarten session, and the
exact body and receipt, will be stated when C13 merges. No mastery is awarded
for strokes, recognition confidence, a deferral or an observation.

### R7 and addendum. Homework confirmation and work identity (C18)

Target capabilities, with final names to follow when C18 merges:

- one confirm operation for both entries (typed, and photo bound to
  assignment, artifact and item index) returning a stable question identity
  and a forward-only revision;
- message and check routes that accept the question identity and revision, a
  work id and revision, and an optional selected step id, with distinct 409
  codes for a stale question and stale work;
- 409 `unconfirmed_question` for coaching requested before confirmation;
- `uncertainSpans` only if the recognition pipeline really produces span-level
  confidence. If it does not, the response will carry an empty array and an
  explicit "not available" flag, and the client should ask the learner to check
  the whole question.

The question identity is expected to be the item id already used by the
coaching contract, `hw:<assignmentId>:<itemNumber>:<digest>`. A material
correction changes the digest.

### R10. Today resume target (CR-C)

Target: an optional `resume` object on the Today target with the session id,
current step id, saved work revision, a structural accessible summary of the
saved artifact, the outstanding question, whether help was used, the save
time and whether the save is server-confirmed, and `rewards` only from the
confirmed projection. The summary will not contain learner free text, ink,
audio, photo content or private reflections.

### R12. Unscored skip or defer (C6 merged for five families, CR-A in progress)

Delivered on `POST …/answer`, not on a new route. For CAD-NOTE, CAD-BEAT,
SAGE-COMP, ECHO-COMM and HAR-ID this is merged:

```
domainResponse: { schema, value: {
  responseVersion: "banked-domain-response@v1", kind: "unscored_alternate",
  reason: "stimulus_unavailable" | "calibration_unavailable"
        | "access_need" | "learner_choice" } }
```

It advances as `result: "recorded"` with zero mastery, zero stars and
`bankedResponse.status: "unscored_alternate"`. The request's `"access"` reason
is `access_need` here. CR-A is extending this to every banked domain schema,
including ATL-MAP, and confirming that it records a `skipped` work receipt and
no attempt.

## Not built

### R3. Scoped practice runner (PIX-CODE)

No backend order covered a practice-run endpoint. learning-svc already has a
code-run client used by the assessed submission, so the endpoint is feasible.
It will be built after the current batch as
`POST /api/learning/lesson-shell/:sessionId/practice-run`. Until then, keep the
unscored "predict the output" field.

### R11. Secondary evidence forms (C17, then C8 and C22–C24)

These orders wait on C9. The requested form shape
(`{ formId, version, fields[], assistanceAllowed: false }`) has been passed to
them as a requirement.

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
