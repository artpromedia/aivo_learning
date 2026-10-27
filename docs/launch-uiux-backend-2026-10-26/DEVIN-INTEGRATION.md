# Dashboard backend integration for Devin

Base: claude/relaxed-ptolemy-675l8d at a204f3aa89726f9e92ff0acbeda6903ad4e97488.
Backend branch: codex/dashboard-backend-a204f3a.

The backend changes do not implement dashboard screens. Keep the UI work on
this backend contract, rather than recreating services or data stores.

## Scoped task feed

GET /api/family/tasks supports these additive query parameters:

| Parameter | Meaning |
|---|---|
| role | Existing role hint, checked against the verified token. |
| learnerId | Optional current authorized learner scope. Omit only for an explicitly all-learners task area. |
| kind | Optional task kind supported by the verified role. Required for continuation. |
| limit | Candidate page size, 1–200, default 50. |
| cursor | The coverage row's nextCursor, reused with the same role, learner and kind. |
| tz | Existing validated viewer civil-day hint. Stored viewer timezone takes priority. |

The shared web/native API function is getRoleTasks(role, options). The
second argument accepts learnerId, kind, limit and cursor. Existing calls
without options retain the same return type and viewer-wide behavior.

New response metadata:

- contractVersion: role-tasks/2.
- scope.learnerId: selected learner, or null for viewer-wide scope.
- pagination: consistency live-keyset and pageSize.
- Each available coverage row has complete, returnedCount, totalCount and
  nextCursor. totalCount is exact only for a complete first page. Null does
  not mean zero.

A goals/request page can have no visible tasks and still have nextCursor:
the server pages bounded source candidates before measurement/eligibility
filtering. Continue until nextCursor is null. Do not interpret an empty
partial page as no work. Do not label returnedCount as the total workload.

Pagination is a live keyset, not a frozen snapshot. Completing/removing an
earlier row does not offset-shift later pages. New records before the cursor
appear on refresh. A changed civil day or timezone invalidates assignment
continuation and requires a fresh first page. Cursor scope is checked
against the current principal, role, learner and task kind; every page
rechecks current authority. Cursors are positions, not bearer authority.

Compatibility detail: countOfKind returns undefined for an unknown or
partial total. Use hasKind or tasksOfKind for primary-action presence.
For example, a preview containing grading tasks is sufficient to show a
review CTA even though it cannot assert an exact count. hasUnreadableKinds
also flags partial/unknown coverage so a legacy home cannot render a false
all-clear message.

An ended professional grant produces only a minimal viewer-owned access
notice; its learnerName is null. Do not restore a cached name or clinical
preview from another source after access has ended.

## Exact task actions

Import ROLE_TASK_ACTION_DESTINATIONS and createRoleTaskAction from
@aivo/role-tasks. The manifest records actual route/screen readiness and
the required record parameters. Actions preserve their stable IDs.

| Action | Web destination | Native ID / remaining work |
|---|---|---|
| open_submission | /teacher/quizzes/:quizId/submissions/:submissionId?learner=... | New exact submission destination required. native is omitted until implemented. |
| open_access (teacher) | /teacher/access?learner=...&grant=... | New access destination required. native is omitted. |
| open_access (therapist) | /therapist/access?learner=...&grant=... | access; consume learnerId and grantId. |
| open_session | /therapist/sessions?learner=...&session=... | sessions; consume learnerId and sessionId. |
| write_note | /therapist/notes?learner=...&session=... | notes; consume learnerId and sessionId. |
| open_goal | /therapist/goals?learner=...&goal=... | goals; consume learnerId and goalId. |
| open_assignment | /caregiver/assignments?learner=...&assignment=... | assignments; consume learnerId and assignmentId. |
| open_schedule | /caregiver/sessions?learner=...&session=... | sessions; consume learnerId and sessionId. |
| respond_observation | /caregiver/observations/respond/:requestId?learner=... | tasks; consume learnerId and requestId. |
| provide_iep_input | /therapist/iep-input/:requestId?learner=... | New exact request destination required. native is omitted. |

The manifest distinguishes requires_route, requires_record_consumer and
ready. It does not certify that an existing container already consumes an
incoming record. Update route parity, destination contracts and screen
consumers together. Do not pass old React component names into navigation.
Do not silently choose the first client when an exact incoming record is
missing, forbidden or stale.

## Submission review

Use getTeacherQuizSubmission(quizId, submissionId) and
reviewTeacherQuizSubmission(quizId, submissionId, scores,
{version, idempotencyKey}) from the shared API module. The backend includes
narrow BFF forwarding permissions for both endpoints.

GET /api/family/teacher/quizzes/:id/submissions/:submissionId returns the
exact quiz, learner, submission, question/response rows, version,
questionSource, canReview and reviewBlockedReason. Render current authored
questions honestly; there is no reconstructed historical question snapshot.

POST the same path plus /review with scores containing each persisted
responseId once and explicit pointsEarned. Retain the detail version in
If-Match and a stable Idempotency-Key. Reuse both for uncertain retries;
rotate the key for an intentional edited operation. Only persisted
submitted/ungraded rows can be reviewed. Existing auto-grading is unchanged.

See ../backend-dashboard-submission-review.md for response/recovery details.
After confirmed completion reread the relevant task feed and exact record.
No success UI on a timeout, merely fulfilled request promise or 409/412.

## Care support evidence

The care adapter now uses the configured origin and current Bearer/surface
headers. The previously unavailable care write is forwarded to the
canonical family service:

POST /api/family/learners/:learnerId/care-support-evidence.

The browser/native route remains
POST /api/care/adaptive/learners/:learnerId/evidence. Keep using
submitCareEvidence(learnerId, contribution, {clientRequestId}). Retain that
key for an uncertain retry and generate a new one for a new/edited logical
contribution. Legacy calls get a once-per-call key; calling them again is
not an idempotent retry. There is no automatic write retry.

Contributions contain setting, observed, supportUsed, outcome and
confidence. Success requires a durable care_evidence_recorded receipt.
Permission/validation/conflict/unavailable states must retain their distinct
UI treatment. Full payload and authorization details are in
C3-native-detail-contract.md.

These observations are supports-only context. Recording one does not change
mastery, an IEP, a learning profile or a clinical note, and does not imply an
adaptive plan was changed. Do not claim those outcomes in the confirmation.

## Frontend acceptance after integration

1. Exercise each priority result and render its matching exact task/action.
2. Open the same action cold, warm and after switching to another learner.
3. Traverse more than one task page, including an empty partial page.
4. Complete a legitimate pending task; reread from the other client.
5. Revoke the grant between read and action; clear protected cached UI.
6. Retry uncertain writes with the retained request identity and draft.
7. Finish the original D2/D3/D4/D5 recovery, accessible navigation,
   confirmation, native detail and rendered-device checks.

Backend tests are not a visual or full deployed-journey certification.
