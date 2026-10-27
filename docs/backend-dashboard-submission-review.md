# Exact teacher quiz submission review

The existing learner submit route still auto-grades immediately. The new
review mutation resolves genuine persisted `submitted` / ungraded rows, such
as legacy or imported pending submissions. It does not create new pending
obligations, change answer-key grading, reopen graded records, or introduce a
second grade store.

## Read

`GET /api/family/teacher/quizzes/:id/submissions/:submissionId`

Operation ID: `getTeacherQuizSubmission`.

The verified actor must hold a supported teacher role, own the quiz in the
active tenant, and currently have authorized teacher access to the exact
submission's learner. A previous task receipt or former relationship is not
read authority. Foreign quiz/submission pairs return 404; ended learner
authority returns the standard structured denial.

The response includes `quiz`, `learner`, `submission`, `questions`,
`responses`, `version`, `questionSource`, `canReview` and
`reviewBlockedReason`. The ETag contains
the same opaque `version`; caching is private/no-store. The version hashes
the current persisted submission, question definitions/keys and responses.
It is not an historical question snapshot. `questionSource` explicitly says
`current_authored_questions`.

Devin must render the requested record and retain its identifiers on both
web and native. A missing, forbidden or unavailable requested record must
not fall back to another learner or generic quiz editor.

## Review

`POST /api/family/teacher/quizzes/:id/submissions/:submissionId/review`

Operation ID: `reviewTeacherQuizSubmission`.

Required headers:

- `If-Match`: the detail response's opaque `version`, optionally quoted.
- `Idempotency-Key`: a stable 1–200-character key using letters, digits,
  period, underscore, colon or hyphen. Reuse the key and original version
  for a retry of the same operation; allocate a new key for an edited draft.

Body:

```json
{
  "scores": [
    { "responseId": "<persisted-response-uuid>", "pointsEarned": 1 }
  ]
}
```

Every persisted response must appear exactly once. The server verifies each
response belongs to this submission and its question belongs to this quiz.
Teacher-supplied points must be finite, nonnegative and no greater than the
question's canonical maximum. Missing/unanswered question responses earn no
points; they do not disappear from the quiz denominator. Full credit sets
the response's existing `isCorrect` flag; partial credit remains visible in
`pointsEarned` and is not marked fully correct.

The service refuses an obvious incompatible legacy question set, including
a mismatched recorded maximum or questions authored after submission. It
cannot reconstruct unrecorded historical question versions. For that reason
the screen must describe the current authored material honestly, and a
`question_set_changed` response requires human resolution rather than a
silent denominator change.

The transaction locks the quiz, submission, current questions and responses;
checks the version; persists the scores and grade; appends one
`GRADE_RECORDED` audit event; and writes a receipt to the existing
`idempotency_keys` table. Audit/receipt failure rolls back the grade.

A replay reauthorizes current learner access before returning the stored
receipt. The response is `{ submission, version, deduped }`. The version is
computed from the reread persisted response values, including database
floating-point representation. The first result has `deduped: false`; a
same-operation retry returns the same persisted result with `deduped: true`.

## Recovery states

| Status | Meaning | Frontend action |
|---|---|---|
| 400 | Missing key, duplicate/mismatched response scores, or points out of range | Keep the draft; correct the named input. |
| 403 | Role or current learner relationship denied | Clear protected record UI and show the existing access recovery. |
| 404 | The actor does not own this exact quiz/submission pair | Show requested-record unavailable; do not select a substitute. |
| 409 `idempotency_key_conflict` | Same key was used for different version/scores | Keep the draft and use a new operation key only for the intended edited action. |
| 409 `submission_not_pending` | This record is already graded or not submitted | Reread its current state; do not reopen it. |
| 409 `question_set_changed` | Current authored questions cannot safely resolve the pending record | Show a human-resolution state. |
| 412 `version_conflict` | The detail data changed since the read | Keep local points and reread; require an intentional retry against the new version. |
| 428 `review_version_required` | No If-Match version supplied | Read the exact detail first. |
| 500/network uncertainty | No confirmed result | Keep the draft/key/original version; retry the same operation safely. |

No database migration is required. Inline route schemas cover both new
operation IDs. The role-task producer can continue advertising the exact
submission identifiers; the frontend product page/native screen is still
Devin's responsibility.

## Verification

The focused service regression run used an isolated PostgreSQL 18.3 database
with the full repository migration chain and database certification required.
It passed 13 tests with no failures or skips across:

- teacher-quizzes.test.ts: existing author/publish/auto-grade behavior;
- learner-quizzes.test.ts: existing learner discovery and isolation;
- teacher-quiz-submission-review.test.ts: exact read, author/tenant/current
  access, explicit scores, validation, stale version, protected graded state,
  concurrent replay, audit rollback and revoked receipt replay; an actual
  non-owner, non-bypassing app_runtime connection also verifies exact reads,
  grades and replay, including denial after revocation;
- teacher-quiz-review-bff.test.ts: the narrow proxy allowlist and denials.

With a migrated test DATABASE_URL and an explicitly provisioned
AIVO_RLS_RUNTIME_DATABASE_URL for app_runtime, the equivalent command from
family-svc is:

```bash
AIVO_REQUIRE_DB_CERTIFICATION=1 node --import tsx --test --test-force-exit \
  test/teacher-quizzes.test.ts test/learner-quizzes.test.ts \
  test/teacher-quiz-submission-review.test.ts test/teacher-quiz-review-bff.test.ts
```

These checks execute the real Fastify registration/authentication and database
transactions. They do not establish that Devin's future page/native screen,
deployed staging routing or real device navigation has passed.
