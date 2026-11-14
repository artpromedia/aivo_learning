# B12 — math surface task / attempt / artifact API (learning-svc)

Contract version: `math-surface/1` · catalogue version: `math-surface-catalogue/1` · artifact
schema: `math-surface-artifact/1`. Companion to [contracts.md](./contracts.md) (same conventions:
every error body is `{ error, code, ...detail }` with a stable snake_case `code`;
`Idempotency-Key` is `^[A-Za-z0-9._:-]{1,200}$`).

## What changed and why

| Before (audit B12, surface part) | Now |
|---|---|
| `GET /api/learning/surfaces/:learnerId` served ONE fixed fraction task ("2/3 − 1/6") to every grade and returned its key as `answerLabel`. | A server-held, versioned catalogue with one task per band (K-2, **3-5 fraction number line**, 6-8, 9-12). The learner payload is a PUBLIC projection — prompt, ticks, response modes, accepted forms — and never a key-like field (the route refuses to serve a payload that carries one). |
| `POST /api/learning/surfaces/:learnerId {surface:"math"}` compared a string against the single key. | Answers are bound to an **attempt** (task id + version + learner + tenant), scored server-side with the B12 rational scorer (`1/2` = `2/4` = `0.5` = `.5`; item precision/tolerance; no eval), replayed on `Idempotency-Key`, refused on a stale task version. The legacy POST refuses `math` (409 `math_requires_attempt`). |
| The web fallback (`apps/web/src/server/services/surfaces/service.ts`) resolved a different task per grade from a local bank and held a Grade-3 key. | The fallback calls the canonical API and otherwise returns an explicit `state: "unavailable"`. No local task, no local key. |
| Ink/drawing state was a stroke count. | `PUT/GET /api/learning/surfaces/artifacts/:attemptId`: durable strokes / ruler / drawing with optimistic concurrency and reload states `complete | incomplete | unreadable`. |
| Assignment launches were not validated against a task. | `POST /api/learning/surfaces/math/launch` accepts only an allowlisted `(taskId, taskVersion)` and requires the assignment to bind exactly that version for this learner. |

The band is resolved by the **same governed per-subject resolver** every learner-facing channel uses
(`resolveSubjectInstructionalContext` from `@aivo/pedagogy`, fed the learner's brain context, the
tenant-scoped governing profile revision and the enrolled grade — the tutor-svc loader and the lesson
shell make the identical call). Band → source precedence mirrors tutor-svc's `instructionalBandOf`:
`measured_subject_placement` → `provisional_subject_placement` → `legacy_subject_placement` →
`subject_delivery_band` → `aggregate_delivery_band` → `enrolled_grade` → `not_assessed`. An older
learner measured at grade 3 is served the 3-5 task with a `presentationRegister` derived from their
enrolled/target grade (`secondary`), never a grade-3 register.

Grade → task band: K-2 (PreK floors to K), 3-5, 6-8, 9-12 (`@aivo/scoring gradeBandGroupOf`).

### Catalogue (public fields only)

| taskId | version | band | problem | ticks | key rule (server only) |
|---|---|---|---|---|---|
| `math.k2.add-within-10` | 1 | K-2 | What is 3 + 4? | 0…10 | exact |
| `math.35.fraction-line` | 1 | 3-5 | What is 2/3 − 1/6? | 0, 1/6, 1/3, 1/2, 2/3, 5/6, 1 | exact rational (any equivalent form) |
| `math.68.integer-line` | 1 | 6-8 | What is −3 + 5? | −5…5 | exact |
| `math.912.linear-equation` | 1 | 9-12 | Solve for x: 2x = 6 | 0…6 | exact |

A key may declare `precision` (decimal places → half a unit) or `tolerance` (absolute); the served
tasks use exact equality (1e-9), so `7.0` and `14/2` equal 7 and `7.4` does not.

Public task shape:
```json
{ "taskId": "math.35.fraction-line", "version": 1, "band": "3-5", "title": "Fractions on the number line",
  "problem": "What is 2/3 − 1/6?", "ticks": ["0","1/6","1/3","1/2","2/3","5/6","1"],
  "line": { "min": 0, "max": 1, "step": "1/6" }, "responseModes": ["tick","expression"],
  "acceptedForms": ["fraction","decimal","mixed"], "hint": "…" }
```

---

## Authorization (all routes)

Shared learning-svc learner-access helpers (`checkLearnerAccess`): a LEARNER token reaches only the
learner it names (`learnerId` claim or `sub`); adults need a live relationship (guardian, ACCEPTED
teacher / caregiver / therapist link, caseload, scoped school admin, class the learner is enrolled
in); district/platform admins only with an audited `x-support-reason`; a named internal service with
a valid `x-service-token`. Routes that open an attempt, answer or save an artifact use `write`, which
refuses read-only platform support. Every denial is `404 learner_not_found` (never an existence
oracle); unauthenticated is `401 unauthenticated`; an undecidable relationship is
`503 temporarily_unavailable`. Attempt/artifact routes resolve access against the attempt's own
learner and tenant, so a foreign attempt id reads as `404 attempt_not_found`.

---

## GET `/api/learning/surfaces/math/task?learnerId=<uuid>&subject=math`

Resolves the learner's instructional level, picks the band's current task, opens an attempt.
`subject` defaults to `math`; anything else is refused.

200
```json
{ "contractVersion": "math-surface/1", "catalogueVersion": "math-surface-catalogue/1",
  "task": { …public task… }, "taskVersion": 1,
  "presentation": { "instructionalBand": "3-5", "instructionalGrade": "3", "presentationGrade": "9", "register": "early|elementary|middle|secondary",
                    "inputMethods": [{ "icon": "👆", "label": "Touch" }, …5 entries] },
  "instructionalLevel": { "subject": "math", "band": "3", "source": "measured_subject_placement|provisional_subject_placement|legacy_subject_placement|subject_delivery_band|aggregate_delivery_band|enrolled_grade|not_assessed",
                          "presentationGrade": "9", "presentationRegister": "secondary", "governance": "governed|degraded", "measurementState": "measured|provisional|legacy_uncalibrated|not_assessed|not_applicable|unknown" },
  "attemptId": "uuid", "launchSource": "resolved" }
```
`governance: "degraded"` means the brain row could not be read and the band came from the governing
revision / enrolled grade only — labelled, never silently governed.

Non-success: `400 learnerId_required | learnerId_invalid | subject_unsupported{supported}`,
`401 unauthenticated`, `404 learner_not_found`,
`409 profile_authority_withdrawn{reason}` (guardian requested changes / consent withdrawn or expired —
no new instructional processing),
`409 instructional_level_unresolved{instructionalLevel, recovery}` (no measured level and no enrolled
grade: the route refuses rather than serving a default task),
`503 profile_temporarily_unavailable{retryable:true}`, `503 temporarily_unavailable`,
`500 surface_payload_invalid` (defence in depth: a projection carried a key-like field).

Side effects: one `math_surface_attempts` row (`status: open`, pinned `task_id`/`task_version`,
`instructional_band`/`instructional_source`/`presentation_grade`), audit `MATH_SURFACE_ATTEMPT_OPENED`.

### Legacy GET `/api/learning/surfaces/:learnerId`
Same resolution and payload as above plus `problem`, `ticks`, `inputMethods` at the top level for
older clients. **No `answerLabel`.** Same non-success set.

---

## POST `/api/learning/surfaces/math/launch`

Body `{ learnerId: uuid, assignmentId: uuid, taskId: string, taskVersion: integer }`. The pair must be
in the catalogue (allowlist); the assignment (`teacher_lesson_assignments`, tenant-scoped) must be
`active`, name this learner in its cohort and bind the task on its versioned objective snapshot:
`objectiveSnapshot.surfaceTask = { taskId, taskVersion }` (the minimal binding; a teacher sets it on
create / PATCH, which bumps the assignment version). The TASK follows the assignment; the
presentation register still follows the learner.

201
```json
{ "contractVersion": "math-surface/1", "catalogueVersion": "…", "task": { … }, "taskVersion": 1,
  "presentation": { … }, "instructionalLevel": { …, "band": "3-5", "source": "assignment_binding" },
  "learnerLevel": { …the learner's own resolved level… },
  "attemptId": "uuid", "launchSource": "assignment", "assignment": { "id": "uuid", "version": 1 } }
```
Non-success: `400 learnerId_invalid | assignmentId_invalid | task_binding_invalid | task_not_allowlisted{taskId,taskVersion}`,
`401`, `404 learner_not_found | assignment_not_found` (unknown, other tenant, inactive, or learner not
in the cohort), `409 assignment_withdrawn`, `409 assignment_task_unbound{assignmentId, assignmentVersion}`,
`409 assignment_task_mismatch{assignmentId, assignmentVersion, requested:{taskId,taskVersion}, bound:{taskId,taskVersion}}`,
`409 profile_authority_withdrawn{reason}`. A temporarily unreadable profile does not block a bound
launch (the task is pinned by the assignment) but the level is labelled `governance: "degraded"`.

---

## POST `/api/learning/surfaces/math/attempts/:attemptId/answer`

Headers: optional `Idempotency-Key`. Body:
```json
{ "taskId?": "math.35.fraction-line", "taskVersion?": 1, "response": { "tickLabel?": "1/2", "expr?": "2/4" } }
```
`response` carries a tapped tick label and/or a typed expression (integer / decimal / `a/b` /
`n a/b`, unicode minus accepted). Scoring is server-side against the catalogue key for the attempt's
pinned `(taskId, taskVersion)`: a tick must be one of the task's labels; any form is read by the safe
rational parser and compared under the item's precision. Unreadable text is `incorrect`.

201 (first score) / 200 (replay)
```json
{ "contractVersion": "math-surface/1", "attemptId": "uuid", "taskId": "…", "taskVersion": 1,
  "verdict": "correct|incorrect", "accepted": { "form": "tick|integer|decimal|fraction|mixed|unreadable|null", "precision": null },
  "description": "Entered 2/4.", "deduped": false }
```
Never carries the key or the keyed value. Persisted: `response`, `verdict`, `evidence`
(`{ form, parsedValue (the learner's own value), precision, tolerance, scorerVersion }`),
`answer_idempotency_key`, `answer_body_hash`; one `surface_submissions` row (legacy telemetry);
audit `MATH_SURFACE_ANSWERED`.

Idempotency: an attempt is answered once. Replay = same `Idempotency-Key` + same body (task
binding + response) → the recorded verdict with `deduped: true`, no second row. Same key with a
different body → `409 idempotency_key_conflict`. Any other second answer →
`409 attempt_already_answered{verdict}`. Decided under `SELECT … FOR UPDATE`; a concurrent loser gets
`409 attempt_already_answered{retry:true}`.

Non-success: `400 response_malformed | idempotency_key_invalid`, `401`, `404 attempt_not_found`
(unknown, other tenant, no relationship), `409 task_mismatch{attemptTaskId}` (body names another
task), `409 stale_task_version{attemptTaskVersion, currentVersion, recovery}` (body names another
version, OR the attempt's pinned version is no longer the catalogue's current version — resolve the
task again), `409 task_retired{taskId}`, `409 idempotency_key_conflict`, `409 attempt_already_answered`.

---

## PUT `/api/learning/surfaces/artifacts/:attemptId`

Headers: optional `If-Match: "<version>"` (W/ and quotes tolerated). Body:
```json
{ "expectedVersion?": 0, "artifact": {
    "schemaVersion": "math-surface-artifact/1", "complete": false,
    "strokes": [{ "tool": "pen|highlighter|eraser", "points": [{ "x": 10, "y": 20, "p?": 0.6 }], "width?": 4, "color?": "#0f766e" }],
    "ruler?": { "x1": 0, "y1": 50, "x2": 300, "y2": 50, "visible": true },
    "drawing?": { "selectedTick?": 3, "expression?": "1/2", "marks?": [{ "kind": "point|arc|label", "x": 50, "y?": 40, "text?": "½" }] },
    "canvas?": { "width": 600, "height": 300 } } }
```
Bounds: ≤ 256 KiB serialized, ≤ 2000 strokes, ≤ 4000 points per stroke, ≤ 500 marks, finite
coordinates within ±100000, pressure 0..1. Validation is structural (no schema library, no eval).

Optimistic concurrency: the write must name the version it read — `expectedVersion` or `If-Match`
(`0` / absent-artifact for a first save). An unconditional write over an existing artifact is refused
too (durability means never clobbering unseen work). The stored version advances by one per save.

200 `{ contractVersion, attemptId, artifactVersion, state: "complete|incomplete", byteSize, savedAt }`
(+ `ETag: "<version>"`). Audit `MATH_SURFACE_ARTIFACT_SAVED`.

Non-success: `400 if_match_invalid | expected_version_invalid` (also when `If-Match` and
`expectedVersion` disagree) `| artifact_invalid{detail}`, `413 artifact_too_large{detail}`, `401`,
`404 attempt_not_found`, `409 stale_version{currentVersion, retryable:true, recovery:{action:"reload_artifact"}}`.
A refused write never touches the stored artifact.

## GET `/api/learning/surfaces/artifacts/:attemptId`

200
```json
{ "contractVersion": "math-surface/1", "attemptId": "uuid", "artifactVersion": 2,
  "state": "complete|incomplete|unreadable", "artifact": { …as saved… } | null,
  "unreadableReason?": "schemaVersion must be math-surface-artifact/1", "storedSchemaVersion?": "…",
  "savedAt": "2026-11-08T…Z" }
```
`complete` / `incomplete` is the client's own declaration (`artifact.complete`). `unreadable` means
the stored payload no longer validates (schema drift, bad writer): `artifact` is `null`, the version
is still reported so the client can overwrite deliberately with `expectedVersion`, and nothing is
dropped or coerced. Access is `read` (a linked adult may reload a learner's drawing).

Non-success: `401`, `404 attempt_not_found`, `404 artifact_not_found{attemptId, currentVersion:0}`.

---

## Legacy POST `/api/learning/surfaces/:learnerId`
`surface: ink | geometry | scratchpad` → `200 { surface, description, correct: -1 }` (captured, never
scored). `surface: math` → `409 math_requires_attempt{recovery:{route, then}}` so exactly one scoring
path exists.

---

## Web (apps/web)

- `lib/api`: `getLearnerSurfaces` → `GET /api/bff/learning/api/learning/surfaces/math/task?learnerId=…`
  adapted to `LearnerSurfacesData` (`state: "ready"`); `answerMathSurface(attemptId, {taskId,
  taskVersion}, response, idempotencyKey)`; `saveMathSurfaceArtifact(attemptId, expectedVersion,
  artifact)`; `loadMathSurfaceArtifact(attemptId)`. `captureSurface` is ink / geometry / scratchpad
  only. Allowlist entries added for all five routes.
- Web-local fallback `server/services/surfaces/service.ts`: `getSurfaces` reaches the canonical API
  with the BFF's service auth and returns what it serves; when learning-svc is unconfigured /
  unreachable (or answers a typed refusal) it returns
  `{ state: "unavailable", reason: "learning_svc_unconfigured|learning_svc_unavailable|instructional_level_unresolved|profile_authority_withdrawn|profile_temporarily_unavailable", retryable, inputMethods }`.
  It refuses to render a canonical payload that carries a key-like field. `captureSurface("math")` →
  `{ correct: -1, state: "unavailable" }` (no local verdict). The local problem bank and the Grade-3
  key are removed.
- `LearnerSurfaces` renders the server's `problem`/`ticks`, answers through the attempt, and shows the
  `unavailable` state (`learner.surfaces.math.unavailable`, 10 locales) with a retry when retryable.
- `FractionLine` / `MathWorkbench` (lesson-shell band interfaces) already render a `ClientSceneSpec`
  with no target and submit raw responses for a server verdict; their contract is unchanged.

## Migration
`0398_math_surface_attempts` (journal idx 398): `math_surface_attempts`, `math_surface_artifacts`
(FK to attempts, `ON DELETE CASCADE`, `byte_size ≤ 1 MiB` check). Reviewed down file drops both
(attempt and artifact records written after 0398 are lost on rollback — the documented IRREVERSIBLE
note; no key material is stored). `db:check:down` 407/407; `verify-reversibility --k 1` PASS on a
throwaway database.
