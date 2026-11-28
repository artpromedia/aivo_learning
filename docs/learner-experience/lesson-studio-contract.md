# Lesson studio (`aivo.lesson.v1`): the wire contract for the front end

This is the contract for playing an accepted `aivo.lesson.v1` lesson in the
studio screens: what the client receives, what it sends, and what each failure
looks like. It is written for the front-end developer.

- Schemas and types: `@aivo/lesson-studio/client` (zod; `packages/lesson-studio/src`).
- Example: `packages/lesson-studio/fixtures/v1/` (47 JSON files; `index.json` lists them in order).
- Content discriminator of the format in the generation path: `LESSON_STUDIO_V1`.

The contract is built on the ports the studio screens already call. Each
document is the body of one port, in a small versioned envelope, and the value
inside the envelope is the screens' own object with no field renamed. A port
implementation is a fetch and a property read.

Nothing here has run against a live model, a deployed service or a device. The
example is built from the authoring kit's `growth-table` and `growth-pieces`
lessons, which are authored fixtures and not model output. Every identifier and
learner entry in it is synthetic. The routes below are served by learning-svc
(order LS-3) and exercised by its Postgres suites
(`services/learning-svc/tests/ls3-studio-*.integration.test.ts`) with ai-svc
stubbed; that is the only evidence behind them.

## Status

| Part | Status |
| --- | --- |
| Document names, versions and body shapes | Final |
| Step identity and the step key | Final |
| How a check and an outcome are read from the receipt | Final |
| Error codes, HTTP statuses, retry rule, client action | Final |
| Route paths and HTTP methods | Final (see "Routes") |
| How the client is handed the sequence (the launch from Today or an assignment link) | Final (see "Routes": prepare) |
| Which studio steps the server can verify at check time (so which can return `independent`) | Final (see "Which steps can be independent") |
| Values of `lessonSessionId`, `binding` and `workDigest` inside the receipt | Final (see "Receipt values") |
| Today resume target for a studio occurrence (R10) | Final (built; see section 9) |
| Asset delivery (how a `uri` in a step is authorized and served) | Authorization final: a `uri` comes only from the assignment's resource map, `ready` entries only, and an audio entry only when every clip carries its text equivalent. Serving the media files themselves is the host's existing static or media route and is not part of this contract |
| Unified `LearningStudioHost` mounting & progression gate (LS1.1–LS1.2) | Wired on web (`StudioSequenceClient`, `LessonShellClient`) and mobile (`StudioSequence`, `TutorStage`) behind `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` / `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`; fail-closed on missing/invalid `gateReceipts`, Next Step disabled until submit or skip-with-reason, future step pills locked |
| Story & Game step renderers (LS1.3) | Wired on web (`StoryStepPanel`, `GameStepPanel`) and mobile (`StoryStepPanelNative`, `GameStepPanelNative`); deterministic story/game templates resolved via `getTemplateById` |
| Signed Studio certification (`aivo.studio-certification.v1`, LS1.4) | Verified fail-closed in `lessonStudioCertification` (prompt SHA, review policy version, distinct generator/reviewer families, WS9 calibration, LS5 gate, non-stale expiry, HMAC-SHA256 signature); `test_bridge` restricted to allowlisted tenants |
| Planner & reserve assignment materialization (LS1.5) | `ensureStudioAssignmentForOccurrence` materializes active `lesson_studio_assignments` from Today `learner_plan_task_occurrences` + structured curriculum records inside `fillStudioReserve` and `POST /api/learning/lesson-studio/prepare` |

## Routes

All routes are served by learning-svc behind the web BFF
(`apps/web/src/lib/services/bff-allowlist.ts`). They authenticate and
authorize exactly as the lesson-shell routes do (a signed-in learner, or an
adult or service the learner's relationships allow; "write" for a change),
re-read the consent gate (an approved brain state, a governing profile whose
authority is not withdrawn) and, on prepare, the entitlement and weekly
usage. Every refusal is an `aivo.lesson-error.v1` body, except the discovery
release hold below.

**Discovery release hold.** A learner has no access to learning until
discovery is complete. Every route in this table first reads the learner's
discovery release (`discovery_brain_gate`, as lesson-shell prepare does). A
learner in managed discovery whose discovery profile is not approved is
answered, right after authorization and before any generation, replay, work,
check or journey:

```
HTTP 409
{ "error": "discovery_review_required", "state": "missing_brain" }
```

Nothing was generated, saved, checked or advanced. This body is the platform
hold the lesson shell and the homework helper send; it has no `contract` or
`code` field, and `readLessonError` returns `null` for it. Check for
`error === "discovery_review_required"` first and show the "discovery is not
complete yet" state (the parent has to finish and approve discovery), with no
retry. A learner with no discovery registry row (an existing learner) is
never held. If the release cannot be read, the route answers
`503 lesson_generation_unavailable` with `reason:
"discovery_release_unavailable"` (retry later). The Today source
(`GET /api/learning/lesson-studio/today-source`, join keys only) and the
service-only assignment route are not held.

| Port | Method and path | Request body | Reply |
| --- | --- | --- | --- |
| open the sequence | `POST /api/learning/lesson-studio/prepare` | `{ learnerId, assignmentId, occurrenceId }` or `{ learnerId, taskOccurrenceId }`; optional `expectedGenerationId` (the generation you hold), optional `requestedInputModes` | `aivo.lesson-sequence.v1` |
| `ServedLessonHost.resolve` | `POST /api/learning/lesson-studio/delivery` | `lessonDeliveryRequestSchema` | `aivo.lesson-delivery.v1` |
| `StudioPorts.load` | `POST /api/learning/lesson-studio/work` | `lessonWorkLoadRequestSchema` | `lessonWorkDocumentSchema` |
| `StudioPorts.save` | `PUT /api/learning/lesson-studio/work` | `lessonWorkSaveRequestSchema` | `lessonWorkSaveResponseSchema` |
| `StudioPorts.check` | `POST /api/learning/lesson-studio/check` | `lessonCheckRequestSchema` | `lessonCheckResponseSchema` |
| `LessonJourneyHost.load` | `POST /api/learning/lesson-studio/journey` | `lessonJourneyLoadRequestSchema` | `aivo.lesson-journey.v1` |
| `LessonJourneyHost.advance` | `POST /api/learning/lesson-studio/journey/advance` | `lessonJourneyAdvanceRequestSchema` | `aivo.lesson-journey.v1` |

Prepare generates once per authorized occurrence and returns the accepted
generation from then on, on every device and after every restart. It never
regenerates over a stored generation: a missing record is
`generation_not_found`, an altered one `lesson_generation_withheld`. The
assignment occurrence is authorized by the host first (a service-only route,
not for clients). `requestedInputModes` can only narrow: a mode outside the
approved plan is `response_mode_not_permitted` and nothing is generated.

### Which steps can be independent

A check returns `independent` only for a step that has a real scorer and is
not a practice step:

- `model`, `board`, `mark`, `order`: when the host's key for the assignment
  names every counter, piece, correct choice or tile of the step;
- `model`, also: when the host's key holds `constraints` over the step's
  counters (below). Every recorded model that keeps them all is met, so
  several different models can each be `independent`;
- `compose`: when the rubric names a registered constructed-response
  definition whose text or number fields match the step's fields in order;
- never `sketch` (strokes are never evidence) and never `observe` (an adult's
  record is `supported` with `assisted_observation` at most; the learner's
  own report is `submitted` with `adult_review_pending`);
- never a step the host marked as practice (`unassessed`, `practice_only`).

Every other step's checked work is `submitted` with `adult_review_pending`.
A hint, an earlier checked attempt on the step, or work that is not the
saved revision never yields `independent`.

**Model constraints (host key, B18).** The host-held key
(`aivo.studio-host-key.v1`, the `scoring` body of the service-only
assignment route; never served, never sent to a model) may carry:

```
constraints: [{ terms: [{ referent: [words], coefficient }], op: "eq" | "le" | "ge", value }]
```

- Each term names one counter of the step by one of its `referent` words,
  the rule `quantities` uses; `coefficient` is a non-zero integer from -100
  to 100, `value` an integer. The constraint compares the sum of
  `coefficient × count` with `value`. At most 8 constraints of 1 to 6 terms.
- A model is met when its counts are recorded and keep every constraint (and
  every `quantities` entry the key also names). "The mint grew one centimetre
  more than the basil" is `[{ terms: [{ referent: ["mint"], coefficient: 1 },
  { referent: ["basil"], coefficient: -1 }], op: "eq", value: 1 }]`: both 4 and
  3 and 9 and 8 are met; 3 and 3 is a revise.
- A term that names no counter, or more than one, leaves the step with no
  scorer: its work waits for review (`adult_review_pending`).
- A key the empty model already keeps (every counter at 0) is refused when
  the assignment is authorized: 400 `invalid_request`, `reason:
  "host_key_constraints_trivial"`.

**Observe in the example.** `hat-retell.sequence.json` and its two step
deliveries serve an `order` step and an `observe` step (ceiling
`observed`). `check.observed.request.json` / `.response.json` are the adult's
record of what the learner did: `workReceipt.status: "supported"`,
`reasonCode: "assisted_observation"`, `assistance: "observation"`,
`check.status: "review"`. The learner's own report (no observer) is
`submitted` with `adult_review_pending`. Neither is ever `independent`.

### Receipt values

- `lessonSessionId`: the lesson session that holds the generation's work. It
  is the same for every step of one generation, and a new generation of the
  same occurrence has a new one.
- `stepId`: the step's own occurrence id (`occurrenceId` of its step request).
- `binding`: `{ itemKey: null, itemVersion: null, planVersion }`, where
  `planVersion` is the assignment's approval version (1, then 2 after a
  re-authorization).
- `workDigest`: `sha256:<hex>` of the saved work's `learner-work/v1` envelope
  (through `studioResponseFromWork`), or of the canonical `Work` when it has
  no value in the response union.

## Documents

| Document | Version string | Port of the screens | Schemas |
| --- | --- | --- | --- |
| Sequence | `aivo.lesson-sequence.v1` | the `sequence` prop of `LessonSequenceScreen` | `lessonSequenceDocumentSchema` |
| Step delivery | `aivo.lesson-delivery.v1` | `ServedLessonHost.resolve(request)` | `lessonDeliveryRequestSchema`, `lessonDeliveryDocumentSchema` |
| Journey | `aivo.lesson-journey.v1` | `LessonJourneyHost.load(sequence)`, `.advance(input)` | `lessonJourneyLoadRequestSchema`, `lessonJourneyAdvanceRequestSchema`, `lessonJourneyDocumentSchema` |
| Work | `aivo.lesson-work.v1` | `StudioPorts.load(key)`, `.save(key, session)` | `lessonWorkLoadRequestSchema`, `lessonWorkDocumentSchema`, `lessonWorkSaveRequestSchema`, `lessonWorkSaveResponseSchema` |
| Check | `aivo.lesson-check.v1` | `StudioPorts.check(studio, work, context)` | `lessonCheckRequestSchema`, `lessonCheckResponseSchema` |
| Error | `aivo.lesson-error.v1` | a rejected port call | `lessonErrorSchema`, `readLessonError` |
| Step key | `aivo.lesson-step-key.v1` | `draftKey(learnerKey, studio)` | `studioStepKey`, `parseStudioStepKey`, `studioStepKeySchema` |
| Studio response | `aivo.studio-response.v1` | none; see "Work and the earlier response union" | `studioResponseSchema`, `studioResponseFromWork` |
| Receipt | `learner-work/v1` | none; it rides inside the work and check replies | `learnerWorkReceiptSchema` from `@aivo/lesson-shell/client` |

Every schema is strict. A body with a field that is not in the schema is
refused, on the way in and on the way out.

The values inside the envelopes are the screens' own types:
`LessonSequence`, `ServedLessonRequest`, `ServedLessonDelivery` (with `Studio`
and `LessonPresentation`), `LessonCursor`, `JourneyAdvance`, `Session`, `Work`,
`Check` and `Attempt`. The contract's `Studio` uses the screens' field names:
`stimulus` and `label`, where the kit's lesson JSON says `materials` and
`prompt`.

## Identity

### Pins

A step request carries the eight pins of the screens' `ServedLessonRequest`,
plus the generation:

`learnerKey`, `assignmentId`, `occurrenceId`, `profileRevision`, `objectiveId`,
`objectiveVersion`, `rubricId`, `rubricVersion`, `expectedGenerationId`.

- The server mints every pin. The client stores them and sends them back; it
  never builds or edits one.
- `learnerKey` and `profileRevision` are opaque scopes. They are not the
  learner's or the profile's record id. The schemas refuse a value that
  contains a UUID or an email address in those two fields.
- `rubricId` and `rubricVersion` say which rubric is bound. The rubric's
  content never reaches a client.
- In a step request, `occurrenceId` is the step's own occurrence. The
  assignment occurrence the whole sequence belongs to is
  `assignment.occurrenceId` on the sequence and journey documents.
- The server resolves the signed-in learner itself on every call and checks
  the pins against its own records. A pin is a name, not a permission.

### Step identity

A step is identified by its own `occurrenceId` together with the other pins
and the `generationId`. As one string, that identity is the step key
(`aivo.lesson-step-key.v1`), which is exactly what the screens compute as
`draftKey(learnerKey, studio)`:

```
aivo-studio/1/<learnerKey>/<studio.id>/<studio.version>/<instanceKey>
```

Each part is passed through `encodeURIComponent`. `instanceKey` is the JSON
array `["served", ...the eight pins in the order above, generationId]`. For a
compiled lesson step, `studio.id` is `generated-step-<n>` and `studio.version`
is the generation id.

The step key is:

- the same on every device, after a restart and after a resume, because every
  part comes from the stored generation;
- unchanged when the prompt, the model or the provider changes after the
  generation was accepted;
- different for another generation, another step, another occurrence, another
  learner scope, another profile revision, or another objective or rubric
  version.

The delivery document carries it as `stepKey`. Save, load and check send it as
`draftKey`. The server reads the identity back out of the key
(`parseStudioStepKey`) and authorizes it; a key that is not the canonical key
of a served step is a 400.

Option ids inside a step are `p1`, `p2`, … in the order the step lists them.
They are stable for the life of the generation.

## Walk-through

File names are in `packages/lesson-studio/fixtures/v1/`. The example follows
one synthetic learner scope through the `growth-table` sequence, and uses the
`growth-pieces` sequence for the second presentation.

### 1. Open: the sequence

`growth-table.sequence.json`, `growth-pieces.sequence.json`

```
{ contract: "aivo.lesson-sequence.v1", format: "LESSON_STUDIO_V1",
  lessonSchemaVersion: "aivo.lesson.v1",
  generationId, contentSha256,
  assignment: { assignmentId, occurrenceId },
  sequence: { title, steps: [ step request, … ] },      // 1 to 8 steps
  stepSummaries: [ { stepIndex, occurrenceId, tool, evidence }, … ] }
```

- Pass `sequence` to `LessonSequenceScreen` as it is.
- `generationId` is the accepted generation. Every step request pins it as
  `expectedGenerationId`, so resolving a step can only reopen that generation.
- `contentSha256` is the digest of the accepted lesson content. It changes
  only when the generation does.
- `stepSummaries[i]` describes `sequence.steps[i]`: its tool and its evidence
  ceiling. `evidence` is `practice` (kept, never assessed), `observed` (an
  adult's or partner's observation at most) or `review` (may be verified, at
  once or after review). It is a ceiling, not a promise.
- The two example sequences share the assignment, the objective, the rubric,
  the grade and the evidence ceilings. They differ in tools (`model` then
  `compose`; `board` then `compose`), in the materials and in the approved
  presentation.

The client asks for the sequence with `POST /api/learning/lesson-studio/prepare`
from the existing authorized launch: the assignment occurrence it was given, or
the Today occurrence (`taskOccurrenceId`). It sends `expectedGenerationId` when
it already holds one; a superseded one is answered with `stale_generation`.

#### A sequence prepared ahead (generated-lesson reserve)

The server keeps a reserve of studio lessons generated ahead for the
learner's next authorized occurrences (the next school days), with the same
runtime, model call and review as a fresh generation. A fresh generation now
has a deadline (`LESSON_FRESH_DEADLINE_MS`, default 8000 ms). When the fresh
generation fails (provider unavailable, review unavailable, two rejected
candidates) or misses the deadline, and a reserve lesson was made for THIS
occurrence under the same objective, grade target, rubric version and
profile revision, prepare publishes that lesson exactly as it would a fresh
one and answers the sequence with two optional fields:

```
{ …the sequence…,
  serveState: "reserve",
  servingReceipt: { origin: "reserve_generation", reserveItemId,
                    generationId, contentSha256, contentGeneratedAt } }
```

- Render it as normal. It is an ordinary accepted generation: same steps,
  checks, receipts, journey and evidence ceilings. `servingReceipt` is adult
  provenance ("Prepared ahead (generated)", with `contentGeneratedAt`); a
  learner screen shows nothing from it.
- `servingReceipt.generationId` is the document's `generationId`. Every resume
  (`expectedGenerationId`) reopens exactly that generation; the reserve
  lesson is published once per occurrence.
- Both fields are absent from a fresh or reopened generation and from an
  older server. A pause (`lesson_generation_paused`) and the discovery hold
  are answered first and never serve a reserve lesson.
- With no matching reserve lesson, the fresh failure is answered as before.
  `lesson_generation_unavailable` may then carry `readyTutors: [{ tutorSlug,
  subject, nextLessonTitle }]` (at most 3): subjects the learner can start now.

### 2. Resolve a step

`delivery.request.json`, `growth-table.delivery.step-1.json` (and the other three)

Request: `{ contract: "aivo.lesson-delivery.v1", request: <the step request> }`.

```
{ contract: "aivo.lesson-delivery.v1", stepIndex, evidence, stepKey,
  delivery: { …the eight pins, generationId,
              studio: { id, version, instanceKey, served, grade, subject, slug, skill,
                        title, goal, stimulus[], tool, label, options[{ id, label }],
                        hint, feedback, transfer, access,
                        table?, visual?, audio?, transferAudio?, instrument? },
              allowedModes[], presentation: { chunkSize, readAloud, reducedMotion,
                                              focusMode, inputModes[] } } }
```

- Return `delivery` from `ServedLessonHost.resolve`. The screens then check it
  against the request themselves (`projectServedDelivery`).
- `presentation.inputModes` are the modes this learner works in on this step.
  `allowedModes` are the modes the rubric accepts as evidence. The first is
  always a subset of the second. Modes are the screens' words: `type`, `ink`,
  `aac`, `dictate`, `manipulate`, `partner`.
- `studio.skill` holds the bound objective id. It is not display text.
- `studio.hint` and `studio.feedback` arrive with the step, as in the screens.
  The cue shown after a check comes from the check reply, not from this field.
- Resources: `visual` is `{ uri, alt, width, height }`; an audio clip is
  `{ label, uri?, text?, language? }` with at least one of `uri` and `text`.
  A `uri` is an `https` URL or a root-relative path that the host serves from
  the assignment's authorized resource map. The model cannot write one: it can
  only name an alias the host granted, and the lesson schema refuses URLs in
  every text field. A picture always has its `alt`. A step whose resource is
  missing does not compile and is never served. The growth examples use none.

### 3. Load the journey

`journey.load.request.json`, `journey.before.json`

Request: `{ contract: "aivo.lesson-journey.v1", sequence }`.

```
{ contract: "aivo.lesson-journey.v1", generationId,
  assignment: { assignmentId, occurrenceId },
  cursor: { stepIndex, complete },
  currentStep: { stepIndex, occurrenceId },
  steps: [ { stepIndex, occurrenceId, state, workRevision, checkStatus }, … ],
  outcome: "loaded" | "advanced" | "replayed" | "held",
  heldReason?: "evidence_not_verified" | "next_step_not_released",
  updatedAt }
```

- Return `cursor` from `journey.load` and `journey.advance`. It is the
  screens' `LessonCursor`. `complete` is true only on the last step.
- `steps[i].state` is `not_started`, `draft_saved`, `submitted`, `revised` or
  `skipped`. `draft_saved` also covers work edited since its last check.
  `skipped` exists for a pass recorded by the server; the screens have no skip
  control, so they never cause it.
- `steps[i].checkStatus` is the server's check of the work as it is saved now
  (`matched`, `review`) or null. It is the server's value of the screens'
  `StepState.checkStatus`.
- The cursor belongs to one generation. It moves only through
  `journey.advance`.

### 4. Load and save work

`work.load.request.json`, `work.load.empty.response.json`,
`work.save.request.json`, `work.save.response.json`

Load request: `{ contract: "aivo.lesson-work.v1", draftKey }`.
Load reply: `{ contract, draftKey, revision, savedAt, session, receipt }`.
Return `session` from `ports.load`. With nothing saved, `revision` is 0 and
`session`, `savedAt` and `receipt` are null.

Save request:

```
{ contract: "aivo.lesson-work.v1", draftKey, baseRevision, session, inputMode? }
```

Save reply: `{ contract, draftKey, saved: true, replayed, revision, savedAt, receipt }`.

- `session` is the screens' `Session`, whole, as `ports.save` received it.
- `baseRevision` is the revision the session was edited from: the `revision`
  of the last load or save reply for this key, 0 if there is none. The port
  has no revision argument, so the port implementation keeps one number per
  key. This is the only state it needs. The screens already send saves for one
  key one at a time.
- A retry of the same save is answered from the stored save with
  `replayed: true` and the same `revision`.
- A save from an older revision is refused with 409 `stale_work_revision` and
  the stored work (see "Error states"). Nothing is overwritten.
- `receipt` is the `learner-work/v1` receipt with `status: "draft"`. A save
  never scores.
- The learner owns `work`, `hintUsed`, `transferOpen`, `transferText`,
  `transferWork` and `transferSaved`. `hintUsed` only ever turns on. The
  server owns `check`, `first` and `last`: it stores its own attempt records
  and returns those on load. The screens send those three fields back as they
  hold them and the server does not trust them.
- `work.sourceMarks` (the learner's private highlights and notes) are saved
  with the draft and are never part of a check.

### 5. Check

`check.practice.request.json`, `check.practice.response.json`

```
{ contract: "aivo.lesson-check.v1", draftKey, attemptKey, baseRevision,
  work, hintUsed, inputMode? }
```

```
{ contract: "aivo.lesson-check.v1", draftKey,
  check: { status, message }, workReceipt, transferOffered, replayed, revision }
```

- Return `check` from `ports.check`.
- `work` is the screens' `Work` without `sourceMarks` (the screens already
  remove them). A body that still has them is refused.
- `attemptKey` names the attempt: a new key for each check, the same key when
  a request is retried. Characters `A–Z a–z 0–9 _ . ~ -`, at most 128. A retry
  returns the stored reply with `replayed: true`.
- Send the check after the last save for that key has been acknowledged, with
  that save's `revision` as `baseRevision`.
- `check.message` is one cue about the learner's own work. It never states an
  answer, a finished sequence or a score.
- `workReceipt` is the record. `check.status` is read from it and from nothing
  else (next section).
- `transferOffered` is true exactly when `check.status` is `matched` or
  `review`. That is the rule the screens already apply before they open the
  fresh task.
- In the example, step 1 has the `practice` ceiling: the reply is
  `workReceipt.status: "unassessed"`, `reasonCode: "practice_only"`,
  `check.status: "review"`.

### 6. Revise

`check.revise.request.json`, `check.revise.response.json`,
`check.pending-review.request.json`, `check.pending-review.response.json`

- The first check of step 2 comes back `check.status: "revise"`. The attempt
  is recorded (`workReceipt.status: "submitted"`, not counted) and the fresh
  task is not offered.
- The learner edits, the screens save (revision 2), and the second check uses
  a new `attemptKey`. Its receipt links the first attempt in `revisedFrom`
  (`attemptKey`, `revision`, `workDigest`), and the journey reports the step as
  `revised`.
- The second reply is the pending-review outcome: `workReceipt.status:
  "submitted"`, `reasonCode: "adult_review_pending"`, `check.status: "review"`.

### 7. The fresh task (transfer)

`work.save.transfer.request.json`, `work.save.transfer.response.json`

The screens open the fresh task after a `matched` or `review` check and keep
its response in the session (`transferOpen`, `transferText`, `transferWork`,
`transferSaved`). It is saved through the same save call. There is no separate
check call for it, and saving it earns nothing: the reply's receipt is a
draft. The checked work and its receipt are unchanged by this save.

### 8. Advance

`journey.advance.request.json`, `journey.during.json`, `journey.after.json`

Request: `{ contract: "aivo.lesson-journey.v1", advance }`, where `advance` is
the screens' `JourneyAdvance`: `{ sequence, stepIndex, step, studioId,
studioVersion, draftKey, checkStatus }`.

- `checkStatus` is what the client saw. The server advances on its own attempt
  record for the saved work, never on this field.
- Reply: the journey document. `outcome: "advanced"` when the cursor moved.
- A repeat of an advance the server has already applied returns the current
  cursor with `outcome: "replayed"`.
- When the server cannot confirm the evidence, or the next step is not
  released, it answers 200 with the cursor unchanged, `outcome: "held"` and a
  `heldReason`. The screens show their "not released" notice and the learner's
  work stays where it is.
- An advance from a step the journey is not on is 409 `stale_cursor`.

### 9. Resume on another device

`work.load.resume.response.json`, `journey.after.json`

1. The client receives the same sequence document: the same `generationId`,
   the same step requests.
2. `journey.load` returns the server's cursor, so the client lands on the same
   step.
3. `ports.load` for that step's key returns the saved `session` at its
   `revision`, with the server's `check`, `first` and `last`, and the receipt
   of the checked work.

A pinned generation is only ever reopened. If the record for it is gone or
does not match, the reply is an error state; a new lesson is never generated
in its place.

Today resume (R10, `today-resume/v1`): for a studio occurrence, the Today
target's `stepId` is the `occurrenceId` of the step the journey cursor is on,
and its `workRevision` is that step's `workRevision` in the journey document.
Today is a pointer for the Today screen. The journey document is the
authority: when the two disagree, follow the journey. `contentChanged: true`
on Today corresponds to `stale_generation` or `profile_revision_changed`
here. This mapping is built (`GET /api/learning/lesson-shell/today-resume`;
`services/learning-svc/src/services/lesson-studio-resume.ts`). A studio
target describes no part of the saved work: `artifactSummary` is null and
`artifactParts` is empty.

### 10. An independent outcome

`check.independent.request.json`, `check.independent.response.json`

This is the reply when the server verified the saved work against the rubric
and recorded no help: `workReceipt.status: "independent"`,
`countsTowardMastery: true`, `check.status: "matched"`. The example shows the
shape on step 2 of the `growth-pieces` sequence. Which steps the server can
verify at check time is in "Which steps can be independent" above.

## Reading the receipt

There is one receipt, the merged `learner-work/v1` receipt (R5): `status`,
`assistance`, `inputMode`, `revision`, `workDigest` and the rest. This
contract adds no second receipt and no second outcome field.

`Check.status` is a reading of the receipt (`studioCheckStatusFor`):

| `workReceipt.status` | `reasonCode` | `Check.status` |
| --- | --- | --- |
| `independent` | none | `matched` |
| `supported` | a hint or a retry after feedback | `matched` |
| `supported` | `assisted_observation` | `review` |
| `submitted` | `adult_review_pending` | `review` |
| `submitted` | anything else | `revise` |
| `unassessed` | any | `review` |
| `draft`, `conflict`, `skipped` | any | `empty` |

The four outcomes already published under R14 are the same receipts
(`studioDispositionOf`):

| Outcome | `workReceipt.status` | `reasonCode` |
| --- | --- | --- |
| practice | `unassessed` | `practice_only` |
| observed | `supported` | `assisted_observation` |
| pending review | `submitted` | `adult_review_pending` |
| independent | `independent` | none |

The screens' `Attempt` (`session.first`, `session.last`) is `{ work, check,
hintUsed }`: the work that was checked, the check read from that attempt's
receipt, and whether the hint was open. On load the server fills both from its
attempt records.

Rules that follow:

- `matched` is not "independent". A matched check reached with a hint is
  `supported`. Read the word from `workReceipt.status`.
- A missing `assistance` means unknown. It is never `none`.
- `inputMode` on the receipt uses the receipt's words. The request's modes map
  as: `type` → `type`, `ink` → `ink`, `aac` → `aac`, `dictate` → `voice`,
  `manipulate` → `tap`, `partner` → `partner`.
- `strokeCount`, an untouched board, an observation, an accommodation alone
  and a saved fresh response never produce `independent`.

## Work and the earlier response union

The front end's earlier request (R14) proposed a `StudioResponse` union, one
shape per action. The studio screens do not send that union. Their ports hand
over `Work` and `Session`, so those are the bodies of this contract.

The union is kept as `aivo.studio-response.v1` (`studioResponseSchema`), for
the server-side evidence adapter. It has one definition, in
`@aivo/lesson-shell` (`studio-response.ts`), which the lesson-shell `studio`
field validates (see R14 in `backend-contract-response.md`);
`@aivo/lesson-studio` re-exports it. `studioResponseFromWork(tool, work,
context)` is the mapping:

| Tool | `Work` fields | `StudioResponse` | Not carried by the union (stays in the stored `Work`) |
| --- | --- | --- | --- |
| `mark` | `selected` | `{ action: "mark", selectedIds }` | nothing |
| `order` | `ordered` | `{ action: "order", orderedIds }` | nothing |
| `model` | `quantities`, `recordedCounts` | `{ action: "model", values }`; every value is `null` until the counts are recorded | unrecorded draft quantities |
| `compose` | `fields` (option ids only) | `{ action: "compose", fields, inputMode }`; `type` → `typed`, `aac` → `aac`, `dictate` → `dictated` | no value when the mode is not a writing mode |
| `sketch` | `strokes`, `cells`, `description` | `{ action: "sketch", strokeCount, placements, description }` | the strokes themselves |
| `board` | `cells` | `{ action: "board", placements }` | a written description of the board |
| `observe` | `support`, `observation`, `description` | `{ action: "observe", observerRole, status, mode?, note? }`; `partner-assisted` → `partner_assisted`, `not-observed` → `not_observed` | the learner's own report (`fields.learnerReport`); no value without an observer's record |

- A cell is named by column letter and row number, `A1` to `F4`. It maps to
  zero-based `{ col, row }`: `A1` is `{ col: 0, row: 0 }`, `F4` is
  `{ col: 5, row: 3 }`.
- `observerRole` comes from the server's own authorization of the adult or
  partner. It is never read from the body.
- `declined` has no source: the screens have no control for it.
- The result always parses as `studioResponseSchema`. The union's ids are 1
  to 160 characters of `A-Z a-z 0-9 _ . : -`, the characters a
  `learner-work/v1` operation stores; an option id outside them maps to no
  value and stays in the stored `Work`. Authored option ids fit.

Bounds on a body: 512 KiB serialized; at most 256 strokes, 1,024 points per
stroke and 16,384 points in all; text fields up to 4,000 characters; a
description up to 2,000.

## Error states

`error.<code>.json`, one per code. Body: `{ contract: "aivo.lesson-error.v1",
error, code, retryable, state, reason?, … }`. `error` and `code` are the same
string. `reason`, when present, is a stable code and never free text.
`readLessonError(httpStatus, body)` returns the row below for a body. It also
understands a body from a shared layer that has no `contract` field (the
sign-in check, the generation pause).

| Code | HTTP | Retry the same request | State | Extra fields | What the client does |
| --- | --- | --- | --- | --- | --- |
| `lesson_generation_unavailable` | 503 | yes, later | `preparing` | `readyTutors?` (max 3: `{ tutorSlug, subject, nextLessonTitle }`) | Show a preparing state with a retry. Nothing was started or scored. When `readyTutors` is present, offer those subjects as "start now". |
| `lesson_generation_paused` | 503 | yes, later | `paused` | | Show that lessons are paused and saved work is safe. An occurrence that already has an accepted generation still opens. Same code as the existing prepare route. |
| `lesson_generation_withheld` | 503 | no | `withheld` | | Show the lesson as not available. Keep any saved work. Do not loop on retry. |
| `stale_generation` | 409 | no | `stale_generation` | `current.generationId` | Drop the sequence you hold and reopen the assignment. Work saved on the older generation stays with it. |
| `generation_not_found` | 404 | no | `not_found` | | Show not found. A generation that belongs to someone else answers exactly like this. |
| `stale_cursor` | 409 | yes, after reloading | `stale_cursor` | `cursor`, `currentStep` | Call `journey.load` again and go to the step it names. |
| `stale_work_revision` | 409 | no | `work_conflict` | `current: { revision, savedAt, session }`, `receipt` (status `conflict`) | Show the stored work. Do not overwrite it. Continue from `current.revision`. |
| `work_interpretation_unconfirmed` | 409 | no | `needs_confirmation` | `where[]` | Ask the learner to confirm the reading of their ink, speech or photo, then check again. The work can still be saved. |
| `work_artifact_not_authorized` | 403 | no | `artifact_refused` | `where` | Remove the artifact reference. Nothing was saved. |
| `response_mode_not_permitted` | 422 | no | `mode_not_permitted` | `permitted[]` | Offer one of the permitted modes. Nothing was saved or scored. |
| `asset_unavailable` | 503 | yes, later | `step_held` | `asset`, `occurrenceId?` | Hold the step with a retry. Never show the step without its picture, recording or instrument. |
| `profile_revision_changed` | 409 | no | `profile_changed` | | Reopen the assignment. Saved work stays with the revision it was made under. The new revision is not in the body. |
| `unauthorized` | 401 | no | `signed_out` | | Sign in again. |
| `invalid_request` | 400 | no | `client_fault` | | A client bug. Report it; do not retry. |

Not in this table: the discovery release hold, `409 { error:
"discovery_review_required", state: "missing_brain" }`, which is not an
`aivo.lesson-error.v1` body (see "Routes"). Show the "discovery is not
complete yet" state.

Stale or foreign generation: a generation id that this occurrence used to
serve is `stale_generation`. A generation id that was never this learner's
occurrence is `generation_not_found`, with the same body as a missing one.

### What the runtime's failures become

The service catches the studio runtime's own failure codes. A client never
sees them as an error code; at most one appears as `reason`.

| Runtime code | Wire code | Notes |
| --- | --- | --- |
| `context_invalid` | `lesson_generation_withheld` | The model context was refused before any provider call. |
| `resume_missing` | `generation_not_found` | A pinned resume with no record. Never generates. |
| `resume_mismatch` | `generation_not_found`, or `stale_generation` when the pinned id is a superseded generation of this occurrence | |
| `binding_conflict` | `lesson_generation_withheld`, or `profile_revision_changed` when that is the cause | The stored generation was accepted under another plan. |
| `stored_invalid` | `lesson_generation_withheld` | The stored record failed its integrity check. It is not served. |
| `storage_unavailable` | `lesson_generation_unavailable` | |
| `provider_unavailable` | `lesson_generation_unavailable` | Includes a refusal, a safety denial or a cut-off reply reported by the provider adapter. Not repaired. |
| `review_unavailable` | `lesson_generation_unavailable` | |
| `generation_rejected` | `lesson_generation_withheld` | Two candidates failed, with one repair between them. |
| `cancelled` | `lesson_generation_unavailable` | Only when the server ended the request. |
| compile `invalid_plan` | `lesson_generation_withheld` | |
| compile `invalid_payload`, `step_count`, `choice_limit`, `disallowed_tool`, `unsupported_response` | `lesson_generation_withheld` | Inside generation these are repair issues first. |
| compile `asset_unavailable` | `asset_unavailable` | |
| compile `generation_mismatch` | `generation_not_found`, or `stale_generation` as above | |

## What the client must not do

- Do not cache a sequence, a delivery or a session across generations. Key
  every cache by the step key or by `generationId`. On `stale_generation` or
  `profile_revision_changed`, drop what you hold and reopen the assignment.
- Do not build, edit or guess a pin, a generation id or a step key.
- Do not treat a missing `assistance` as `none`, and do not treat a missing
  receipt as "no help" or "not scored". Missing means unknown.
- Do not show "independent" unless `workReceipt.status === "independent"`. Not
  on `matched`, not on a saved fresh response, not on an observation.
- Do not show credit, mastery or a reward from a save, a check status or the
  journey cursor. Those come from the server's completion records.
- Do not move the cursor locally in an assigned sequence. Call
  `journey.advance` and use the cursor it returns.
- Do not send a check while a save for the same key is still in flight.
- Do not overwrite the stored work after `stale_work_revision`.
- Do not show a step whose resource failed to load.
- Do not derive `observerRole` or `canObserve` on the client. Both come from
  the server's authorization of the adult.
- Do not log `session`, `work`, `transferText`, `description` or a note. They
  are the learner's or an adult's words.
- Do not retry in a loop on a state whose retry column says no.
