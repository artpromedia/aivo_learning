# Backend contracts changed or added — PreK-12 adaptive audit (backend workstream)

Contract version: `prek12-adaptive-backend/1` (this PR). Every endpoint below carries an
authorization rule (tenant / actor / learner) and, for every mutation, an idempotency rule.
Success payloads and every non-success payload are listed so the frontend (Devin) and the
integration workstream can generate clients and fixtures from this document without
reading route source.

Conventions
- All error bodies are `{ error: string, ...detail }`; `error` is a stable snake_case code.
- `version` tokens are opaque strings; clients echo them in `If-Match` (quotes and `W/` tolerated).
- `Idempotency-Key`: `^[A-Za-z0-9._:-]{1,200}$`. A replay returns the original receipt with
  `deduped: true`; the same key with a different body is `409 idempotency_key_conflict`.

---

## family-svc — learner-facing teacher quizzes (B01/B02)

### GET `/api/family/quizzes/:id[?learnerId=]`
Authorization: tenant of the caller must own the quiz; quiz must be `published`; the acting
learner is the authenticated LEARNER (a `learnerId` naming anyone else → 403), or, for
PARENT/CAREGIVER/TEACHER/SCHOOL_ADMIN/DISTRICT_ADMIN, the named learner they hold a live
relationship to (ACCEPTED teacher link honouring grant tombstones, or parent ownership);
the quiz author must be ASSIGNED to the learner (ACCEPTED teacher link or active classroom
enrollment). PLATFORM_ADMIN / tenant membership alone never authorizes.

200
```json
{ "quiz": { "id": "uuid", "title": "…", "subject": "…|null", "description": "…|null" },
  "questions": [{ "id": "uuid", "type": "multiple_choice|true_false|short_answer", "prompt": "…", "options": ["…"], "points": 1 }],
  "quizVersion": "quiz-take-v1:<32 hex>" }
```
Never contains `correctAnswer`.

Non-success: `400 learnerId_invalid`, `400 learnerId required` (adult without learnerId),
`403 tenant_scoped_user_required`, `403 learner_or_linked_adult_required`,
`403 learner_identity_unresolved`, `403 learner_identity_mismatch`,
`403 Learner access denied` (`code: no_relationship`),
`404 Quiz not available` (malformed id, unknown, unpublished, other tenant, not
assigned to the learner, learner not in tenant — one byte-identical body).
Every actor check (tenant, role, learner identity, body learnerId echo, adult
relationship, learner in tenant) answers before the quiz is read, so a refused
actor gets the same refusal whether or not the quiz exists (owner decision
2026-11-14: an unassigned quiz answers 404, not 403).

### GET `/api/family/learner/quizzes`
LEARNER tokens only (403 otherwise). 200 `{ quizzes: [{ id, title, subject, description,
questionCount, submitted, score, maxScore, pctCorrect, submittedAt }] }`: exactly the quizzes
the GET above opens for this learner, selected by the one condition both routes share
(`learnerAvailableQuiz`: in the caller's tenant, `published`, author ASSIGNED to the
learner). A quiz the take answers 404 for is never listed, so the list is not an existence
oracle either: a linked teacher's quiz that lives in another tenant (a family-invited teacher
who registered in their own tenant authors quizzes there) is not shown. A token without a
tenant, an unresolvable learner and a learner outside the token's tenant get an empty list.

### POST `/api/family/quizzes/:id/submit`
Headers: optional `Idempotency-Key`. Body:
```json
{ "learnerId?": "uuid", "quizVersion?": "quiz-take-v1:…", "answers": [{ "questionId": "uuid", "response": "string|null" }] }
```
Authorization: as GET. Validation before any write: `answers` array (≤1000), uuid questionIds
belonging to this quiz, no duplicates, string|null responses (≤4000 chars), true_false ∈
{true,false}, multiple_choice ∈ options. Every authored question is graded exactly once
(unanswered = 0); submission + responses + audit + receipt commit in one transaction.
Idempotency: scoped to (tenant, quiz, learner, key); DB unique
`uq_quiz_submissions_submission_key` plus `idempotency_keys` receipt.

201 (200 on replay)
```json
{ "submissionId": "uuid", "score": 3, "maxScore": 4, "pctCorrect": 75, "quizVersion": "quiz-take-v1:…",
  "results": [{ "questionId": "uuid", "isCorrect": true, "pointsEarned": 1 }], "deduped": false }
```
Non-success: GET's denials plus `400 answers_invalid|answer_malformed|unknown_question|duplicate_question|answer_type_invalid|answer_too_long|answer_not_an_option|quizVersion_invalid|idempotency_key_invalid`,
`409 quiz_not_published|quiz_has_no_questions|quiz_version_changed{serverVersion}|idempotency_key_conflict|submission_in_progress{retry:true}`.

### GET `/api/family/quizzes/:id/submissions/:submissionId[?learnerId=]`
Authorization: as GET take; the submission must belong to the acting learner.
200 `{ submission: { id, quizId, learnerId, status, score, maxScore, pctCorrect, submittedAt, gradedAt }, results: [{ questionId, response, isCorrect, pointsEarned }] }`.
Non-success: take denials, `404 Submission not found`.

### GET `/api/family/teacher/quizzes/:id/results`
Now requires a teacher role and tenant scope; author + tenant scoped (`404` otherwise).

---

## family-svc — teacher quiz question builder (B15)

All routes: roles TEACHER|SCHOOL_ADMIN|DISTRICT_ADMIN|PLATFORM_ADMIN with a tenant claim; the quiz
must be authored by the caller in the caller's tenant (`404 Quiz not found` otherwise). Optional
`If-Match` = quiz version; stale → `412 version_conflict{serverUpdatedAt, version}`. Every
mutation bumps the quiz version (so in-flight takes get `quiz_version_changed`).

| Route | Body | Success | Non-success |
|---|---|---|---|
| POST `/api/family/teacher/quizzes/:id/questions` | `{type, prompt, options?, correctAnswer, points?, sortOrder?}` | 201 `{question, version}` | 400 `type_invalid|prompt_required|prompt_too_long|options_invalid|correctAnswer_required|correctAnswer_not_an_option|correctAnswer_invalid|points_invalid`, 409 `quiz_question_limit`, 412 |
| PATCH `/api/family/teacher/quizzes/:quizId/questions/:id` | any of `type, prompt, options, correctAnswer, points` | 200 `{question, version}` | 400 `no_editable_fields` + create's 400s, 404 `Question not found`, 409 `question_has_submissions{recovery:"duplicate"}`, 412 |
| POST `/api/family/teacher/quizzes/:quizId/questions/reorder` | `{order: [questionId…]}` (complete unique permutation) | 200 `{questions, version}` | 400 `order_invalid|order_incomplete{expected,received}`, 412 |
| POST `/api/family/teacher/quizzes/:quizId/questions/:id/duplicate` | — (optional `Idempotency-Key`) | 201 `{question, sourceQuestionId, version, deduped:false}` / 200 replay | 400 `idempotency_key_invalid`, 404, 409 `quiz_question_limit`, 412 |
| DELETE `/api/family/teacher/quizzes/:quizId/questions/:id` | — | 200 `{deleted:true, version}` | 404, 409 `question_has_submissions{recovery:"archive_quiz"}`, 412 |

Immutable snapshot rule: a question with any recorded `quiz_responses` row cannot be edited or
deleted; reorder remains allowed (it does not change grading).

---

## learning-svc — adult review decision (B03/B04)

### POST `/api/learning/domain-reviews/:responseId/decide`
Body `{ decision: "confirmed"|"rejected", score?: { correct: boolean } }` (`score.correct` required
when confirmed). Authorization: TEACHER/THERAPIST with an ACTIVE relationship to the learner,
SCHOOL_ADMIN/DISTRICT_ADMIN in the learner's tenant, PLATFORM_ADMIN/service. Before any write the
binding is checked against the ORIGINAL lesson session: tenant/learner match, step exists, item
key+version match, rubric version unchanged.

200
```json
{ "ok": true, "confirmedResult": true, "reviewId": "uuid", "skillId": "<canonical graph skill>",
  "skillBinding": "construct|graph_primary|legacy_display_code", "masteryEnqueued": true }
```
`masteryEnqueued:false` means recorded without mastery movement (rejected, practice_only
session, or the mastery model flag off) — clients must not render "mastered".

Non-success: `400 invalid_decision|score_required`, `401`, `403 active_learner_relationship_required|adult_review_authority_required|Forbidden: tenant mismatch`,
`404 response_not_found|Learner not found|session_not_found`,
`409 review_already_decided|response_tenant_mismatch|response_session_mismatch|session_has_no_lesson|step_not_in_session|item_not_found|item_binding_mismatch|item_version_mismatch|rubric_version_changed|skill_binding_unresolved`.

Idempotency: a decided review is terminal (`409 review_already_decided`); concurrent decisions
have exactly one winner. Outbox identity:
`mastery-observations:<sessionId>:<learnerId>:review:<reviewId>`; observation
`event_id = <sessionId>:step:<stepId>:review:<reviewId>`.

---

## learning-svc — NOVA-RATIO scoring (B12)
Answer key may declare `tolerance` (absolute) or `precision` (decimal places → half a unit).
Submitted numeric cells accept numbers and text in integer / decimal / `a/b` / `n a/b` form
(no eval); `1/2`, `2/4`, `0.5` compare equal. Unreadable text → `incorrect`; missing or
non-scalar cell → `malformed`.

---

## tutor-svc — agent session open (B05/B06)

### POST `/api/tutor/agent/session/open`
Body grade/level/pack fields are honoured ONLY from a trusted service caller (audited as
`ignoredClientOverrides` otherwise). Composition receives the gated body and the canonical
planning band.

200 (additive fields)
```json
{ "sessionId": "…", "rung": "full",
  "planReadiness": { "outcome": "created|existing|not_attempted|not_plannable|content_unavailable|objective_unmapped|no_usable_content|band_not_authored|error",
                     "teachingMode": "target_bound|conversation_only", "assigned": true, "canCompleteAsTaught": false,
                     "reason?": "…", "detail?": "…",
                     "recovery?": { "action": "retry|reassign_objective|author_content|use_lesson_shell|none", "owner": "learner|teacher|content_team|platform", "message": "…" } },
  "instructionalLevel": { "subject": "math", "band": "5", "source": "measured_subject_placement|provisional_subject_placement|legacy_subject_placement|subject_delivery_band|aggregate_delivery_band|enrolled_grade|not_assessed",
                          "presentationGrade": "7", "governance": "governed|authority_withdrawn|temporarily_unavailable|degraded", "measurementState": "measured|provisional|legacy_uncalibrated|not_assessed|not_applicable|unknown",
                          "planningBand": "5", "planningBandSource": "trusted_service_override|<source>|resolved_delivery_level|target_grade|presentation_grade|unresolved" },
  "functioningLevelNegotiation": { "requested": "NON_VERBAL", "negotiated": "NON_VERBAL", "kind": "exact|more_supportive|less_supportive", "verifiedResponseMethods": ["aac"] } }
```
New non-success: `409 functioning_level_unsupported{requestedLevel, nearestSupportedLevel, verifiedResponseMethods, recovery}`.
`rung` is the model ladder rung only; readiness is `planReadiness.teachingMode`.

### POST `/api/tutors/:tutorKey/plan` (legacy)
`contentPack` in the body is honoured only from a service caller and only when bound to the
tutor (`400 content_pack_subject_mismatch|content_pack_band_not_declared|content_pack_no_activities`);
a human caller's pack is ignored and named in `ignoredClientFields`. Pack selection runs AFTER
level resolution by band tier. Additive response fields: `contentPackRef{id,version,gradeBand,subject}`,
`instructionalLevel{subject,band,source,presentationGrade,planningBand,planningBandSource,governance}`.
New non-success: `409 content_unavailable{planningBand, planningBandSource}`.
B09: when no planning band is resolvable, a default pack whose band the tutor does not mark
`authored` is skipped unless `AIVO_ALLOW_SCAFFOLD_CONTENT=true` (band-generic; since the owner-approved
PreK merge every tutor's PRE_K band is `authored`, so PRE_K packs are no longer affected);
`409 content_unavailable` is returned when nothing authored remains. With a band, the `planSession`
coverage gate applies as before.

### POST `/api/tutor/agent/session/:sessionId/plan`
`body.gradeBand` is read only from a service caller; otherwise the session's server-resolved
delivery level plans. The plan audit carries `planningBand` and `planningBandSource`.
B09: a scaffold-band pack that is only a band-group or unknown-band candidate is skipped (counted in
`skippedPacksWithoutObjectiveLoop`); when the candidate is the learner's own band, `409 band_not_authored`
stands — a PRE_K learner is never planned from the K pack as PreK and never from a scaffold pack in
production (PRE_K itself is now `authored`, so PRE_K learners plan from their reviewed PRE_K packs).

### GET `/api/tutors/:tutorKey`
Returns the `TutorDefinition`. B09 (blocker B6): when the tutor's `subjects` include `world_languages`
(Lingua) the response additionally carries the read-only supported-language inventory:
```
worldLanguages: {
  schemaVersion: 1,
  offered: ["es"],                       // the only language the program offers
  candidates: ["fr", "zh", ...],         // listed so the gap is explicit; not_authored everywhere
  proficiencyClaims: [{ code: "es", band: "6-8", claim: "actfl_novice_low", packIds: [...] }],
  prek: { status: "exposure_language_agnostic",
          packIds: ["world-languages-prek-fall-2026", "world-languages-prek-protocols-fall-2026"],
          proficiencyClaim: "pre_novice_exposure", graphStatus: "reviewed", note },
  languages: [{ code, name, nativeName, programDecision: "offered"|"pending",
                bands: { PRE_K|"K-2"|"3-5"|"6-8"|"9-12": { status, packIds, proficiencyClaim, graphStatus } } }]
}
```
Source of truth: `SUPPORTED_WORLD_LANGUAGES` in `@aivo/content-pack`, test-checked against the seed
registry (`authored` requires a seeded world-languages pack whose title names the language). No other
tutor carries the field. Instructional-locale certification is a separate contract.

---

## shop — `/order-status?session_id=cs_…` (B13; superseded by the frontend branch)
Phase 1 added a JSON lookup (`GET /api/order-status`) plus a client component. The merged
`devin/1794111535-classroom-screen-wiring` branch replaces both with a server-rendered page
(`apps/shop/src/app/order-status/page.tsx`, `apps/shop/src/lib/order-status.mjs`): every signed
per-checkout order cookie is read (so a later checkout can never hide an earlier return), the
PERSISTED `shop_orders` row and its fulfilment release are selected for the `session_id` when one
is given, and the page renders one of `paid | confirming | expired | unavailable | unknown |
no-cookie` with `robots: noindex`. Reaching the page never confirms payment; `unavailable` says the
lookup failed instead of guessing. The Phase 1 route and component were removed (nothing else used
them); `apps/shop/tests/order-status.test.mjs` pins the view selection.

## assessment-svc — PreK observation evidence (B07)
`POST /api/assessment/prek/observations`, `GET /api/assessment/prek/observations?learnerId`,
`POST /api/assessment/internal/prek-observations` and the learning-svc first-lesson probe producer
are specified in [contracts-b07-prek-observation.md](./contracts-b07-prek-observation.md)
(authorization, idempotency, every payload, the ladder → status derivation rules and the
unchanged PRE_K serving gate).

## help-center — `/contact/success?id=…` (B13)
A confirmation renders only when the signed owner cookie matches `id` AND a persisted request
exists (`resolveRequestConfirmation` → `verified`); `unconfirmed` (no id, no matching owner token,
no saved record) and `unavailable` (the lookup itself failed) each render their own recovery copy
with "contact support" and "home" links, never the success copy or the URL's id. The attachment
list renders only from the persisted record. (Merged from the frontend branch; it replaces the
Phase 1 sign-in call-to-action.)

---

## learning-svc — completion delivery freshness (B11, additive)

`POST /api/learning/lesson-shell/:sessionId/complete` and
`GET /api/learning/lesson-shell/:sessionId/completion-receipt` both carry `delivery`:

```json
{ "state": "none|pending|retrying|dead_letter|delivered", "rows": 6, "delivered": 0, "pending": 6, "retrying": 0, "deadLetter": 0,
  "outbox": [{ "key": "mastery-observations:<session>:<learner>", "eventType": "learning.mastery_observations", "audience": "mastery-svc",
               "status": "pending|delivering|failed|delivered|dead_letter", "attempts": 0, "maxAttempts": 8,
               "deliveredAt": null, "nextAttemptAt": "<iso>", "lastErrorClass": "http_500|network|unroutable|misconfigured|other|null" }] }
```

Rules: a committed outbox row is `pending` until the drain worker's authenticated call succeeded;
`state` is `delivered` only when every row of the session is; a client never renders a hop as landed
from `pending`/`retrying`. Evidence gates (shared by the route, the reconciler and the receipt):
`learning.mastery_signals` only with independent evidence on a graph-keyed session;
`learning.mastery_observations` only with graded steps (guided steps are `supported`); brain fold and
scaffold commands only with independent evidence. A reflection-only, unscored or all-guided
completion therefore completes with `outbox.expected = 0` (or the supported batch alone) and no
mastery movement. Drain retry class for every HTTP audience: network / any 5xx / 408 / 429 retry
within `maxAttempts`; other 4xx dead-letter. See [journey-b11.md](./journey-b11.md).
