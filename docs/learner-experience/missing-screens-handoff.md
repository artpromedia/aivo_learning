# Missing screens: design handoff

Status on `claude/awesome-goldberg-kxfzxo` (PR 492), 2026-11-25.

The backend for each item below is merged and tested, but no web, native or
platform-admin screen consumes it yet. I checked this by searching
`apps/web/src`, `apps/mobile/src`, `apps/platform-admin/src`,
`packages/studio-slices` and `packages/learner-ui` for the wire names each
contract introduces. Each item names who sees the screen, when it appears, the
contract to build against, the states to design, and what must not appear on
it. Copy below states intent; final wording is the designer's.

The wire shapes live in `docs/learner-experience/backend-contract-response.md`
(cited as "contract §"). Where a decision is still open, the item says so
instead of guessing.

## Priority order

| # | Screen | Who | Why it is first |
|---|---|---|---|
| 1 | Discovery not finished | Learner, parent | Every learning route now refuses a managed learner until discovery is approved; without this state the learner sees a generic error everywhere. |
| 2 | Homework solution reveal | Learner, parent | The owner decided learners must always be able to get the answer; the server offers it, but no screen shows the control. |
| 3 | Lesson content review | Platform reviewers | Four version 2 scored lessons need two approvals before they count; there is no screen to record them. |
| 4 | Evidence forms in scored lessons | Learner | Four lessons (Grades 8, 10, 11, 12) ask for the learner's own work; clients that cannot show the form keep getting the old multiple-choice version. |
| 5 | Lessons paused | Learner | A deployment can pause generated lessons; the learner needs to know saved work is safe. |
| 6 | Server-cleared example cards | Learner | The homework model panel should appear only where the server cleared it for that question. |
| 7 | Support view session (platform admin) | Support staff | The old impersonation flow is retired; the existing page must move to the workforce view-session rules. |
| 8 | Kindergarten photo and adult review | Learner, guardian, teacher | Kept drawings and recordings say "saved" but no adult can see them yet; photo needs a consent switch before it can be offered. |
| 9 | Lessons prepared ahead (generated-lesson reserve) | Learner, parent, teacher, admin | A deployment that generates lessons now serves a lesson prepared ahead when a fresh one cannot be made in time; clients must treat it as normal, label it for adults, and offer other subjects on the "preparing" state. |

## 1. Discovery not finished

**Who and when.** A learner who has a discovery record (every new learner going
through discovery) and whose parent has not yet approved the discovery results.
Learners without a discovery record never see it.

**Contract.** Contract § "Discovery release hold (owner decision)". Every
learning route answers:

```
409 { "error": "discovery_review_required", "state": "missing_brain" }
```

The routes include lesson start and the tutors read, the Homework Helper
(upload, correction, confirmation, session start and resume, state, chat, work,
solution reveal, complete), kindergarten lessons, tutor chat, agent lessons and
the lesson studio. More learning routes are being added to the same hold; they
answer with the same body, so one state covers all of them.

If the hold cannot be checked, the learner gets a temporary error, never
learning: tutor-svc answers `503 { code: "discovery_release_unavailable",
retryable: true }`, and the lesson studio answers `503
lesson_generation_unavailable` with `reason: "discovery_release_unavailable"`.

**States to design.**
- Learner, discovery in progress: what is left to do and the way back into discovery.
- Learner, discovery finished but waiting for the parent: no learning yet, and nothing for the learner to do.
- Parent: discovery results are ready to review and approve; approving unlocks learning.
- Temporary failure: try again later; nothing was lost.

**Must not.** Offer any lesson, homework help or practice while the hold
applies. Blame the learner. Show internal words such as "brain", "release" or
"managed".

**Accessibility.** The state must be reachable from every learning entry point
(Today, Homework, Stages, Studio) with the same wording, announced to screen
readers, and usable with switch access.

## 2. Homework solution reveal

**Who and when.** A learner in the Homework Helper, for one confirmed question,
once the server marks the reveal available. The owner decided a learner must
never be told "solution not available": a solution is always given, labelled by
how it was checked.

**Contract.** Contract § "Homework solution reveal (CR-F)". `solutionReveal`
arrives on the reply, session start, resume and state. The action is `POST
/api/tutors/homework/session/:sessionId/solution-reveal`; the response returns
the stored solution once, under the contract `homework-solution-reveal/1`. The
web BFF already allows the route.

**States to design.**
- Control hidden: the reveal is not yet available for this question.
- Control available: the learner chooses to see the answer.
- Solution shown, with its label. The label says how the solution was checked: the solver's answer, a stored answer that agreed, an unverified solution, an example approach, or an authoritative key.
- Already revealed, on resume.
- The question was corrected after a reveal: the new question needs a new attempt.

**Must not.** Show the control before the server says it is available, or show
the solution for any other question. Award XP or progress for a revealed
question (the server records none). Hide the verification label.

**Parent view.** The server records which question was revealed and when, for
the parent. The parent's homework history should show that a solution was
revealed.

## 3. Lesson content review (platform admin)

**Who and when.** Subject reviewers and accessibility specialists on the
platform team. Version 2 scored lessons serve as practice only until a subject
reviewer and an accessibility specialist have each recorded an approval.

**Contract.** learning-svc routes, none used by any screen:
`GET /api/learning/content-reviews/queue`, `GET /api/learning/content-reviews/items`,
`POST /api/learning/content-reviews` (record a decision),
`GET /api/learning/content-reviewers`,
`GET|POST /api/learning/content-reviews/assignments`,
`POST /api/learning/content-reviews/assignments/:id/release`.
The platform-admin dashboard already counts lessons "in review" and links to
`/platform/content?tab=In review`, but no screen records a review.

**Reviewer identity (2026-11-25, migration 0451).** The reviewer is the
signed-in person. `POST /api/learning/content-reviews` records a decision
only from a platform-admin account bound to an active
`/api/learning/content-reviewers` entry (`userId`) that holds the
qualification claimed (`reviewer.qualification`; it may be omitted when the
entry holds one). The body no longer carries the reviewer's name or
qualification detail (the registry's are recorded); a `reviewer.id` naming
anyone but the caller is refused. Refusals to design for: 403
`reviewer_not_registered`, `reviewer_inactive`,
`reviewer_qualification_not_held`, `reviewer_identity_mismatch`; 409
`reviewer_already_approved` (this person already approved this exact
content: the other role needs someone else). Registering a reviewer
(`POST /api/learning/content-reviewers`) now requires the reviewer's own
`userId`; nobody can register or edit their own entry (403
`reviewer_self_registration`), and one account holds one entry (409
`reviewer_account_already_registered`). On `GET .../items`, `review.approvals`
lists only approvals that count, `review.uncountedApprovals` lists the others
with a reason (`identity_not_verified` for every decision recorded before
0451, `reviewer_not_registered`, `reviewer_inactive`,
`qualification_not_held`), and each `latestDecisions[]` row carries
`identityVerified`.

**Waiting for approval now.**

| Lesson | Version | Fingerprint prefix |
|---|---|---|
| `pixel.debug-boundary-error` (Grade 8) | 2 | `347e9e2e939dbcd6` |
| `compass.replan-on-constraint` (Grade 10) | 2 | `b72153ae23928140` |
| `nova.derivative-as-limit` (Grade 11) | 2 | `59f12d418a7cfa6b` |
| `nova.two-sample-inference` (Grade 12) | 2 | `406aae2693a7ce31` |

**States to design.** The queue; one item, showing exactly the content that
will be served (the reviewer copy includes each evidence form's fields, checks
and cues); approve or request changes, with a reason; the second, different
reviewer; the state where the content changed after approval and the
fingerprint no longer matches; assignments and release of an assignment.

**Must not.** Let one person give both approvals (the server refuses it).
Prefill a reviewer, date or signature, or offer to record a decision for
someone other than the signed-in reviewer. Approve content whose fingerprint
differs from what was reviewed.

## 4. Evidence forms in scored lessons

**Who and when.** Learners in four scored lessons whose version 2 asks for the
learner's own work instead of a multiple-choice check: Grade 8 debugging test
table, Grade 10 revised project plan, Grade 11 derivative as a limit, Grade 12
two-sample inference.

**Contract.** Contract § "R11. Secondary evidence forms" and "Lessons that
serve a form". The step carries `evidenceForm`; the client sends
`clientCapabilities: { evidence_form: true }` on prepare, and only then gets
version 2. Field types: table (rows and columns), short text, number,
interval. Responses go through the studio response contract (§ R14); receipts
use `content.kind: "evidence_form"`.

**States to design.**
- Each field type, including adding and removing table rows.
- A clarification hold: the work is incomplete, nothing was scored, and a cue points to the field that needs more (at most two holds per step).
- Criterion feedback after a scored response.
- A hinted revision.
- "Kept for review": the answer is outside what the rubric can judge, the work is saved, and it is never marked wrong.
- Read-only resume of submitted work.

**Must not.** Send `evidence_form: true` from a client that cannot render
every field type; such a client keeps the multiple-choice version. Show
answer keys; the steps carry none.

**Accessibility.** Tables must be operable by keyboard, screen reader and
switch, with labelled rows and columns. Number and interval fields accept
typed values and units as the cues describe.

## 5. Lessons paused

**Who and when.** Any learner, in a deployment where generated lessons are
paused by the operator. No deployment is paused today, but the state must exist
before one is.

**Contract.** Contract § "Related merged behaviour the client will notice",
"Lessons paused (C10)":

```
503 { error: "lesson_generation_paused", code: "lesson_generation_paused",
      retryable: true, state: "paused", reason: "generation_paused",
      languageState, resume: { sessionId, ... } }
```

While paused, `GET /api/learning/lesson-shell/tutors?learnerId=` adds
`lessonServing: { state: "paused", ... }`. This is distinct from
`lesson_generation_unavailable` (`state: "preparing"`), which already has a
screen.

**States to design.** Lessons paused, saved work safe, with the resume action
when `resume` is present; the tutors list showing the paused state instead of
offering new lessons.

## 6. Server-cleared example cards

**Who and when.** Learners in the Homework Studio model panel, web
`HomeworkWorkspace` and native `HomeworkSession`.

**Contract.** Contract § "R8. Homework coach response shape", "Worksheet example
cards". `exampleCards` on session start, resume and state lists, per question,
the cards the server cleared (`examples`, `guided`, `suggestedReplies`) under
registry `homework-example-cards/3`. Every card's example line is now the same
neutral practice prompt, but the server still clears cards per question; the
math card, for example, clears on fraction questions and not on "What is 6 × 7?".

**Change to the existing screen.** Show a card's example panel, guided prompts
and suggested replies for a question only where `exampleCards` lists that card
for that question. When `registry` differs from the catalog the client was
built with, show the neutral question (`fallback.text`) instead. No client
reads `exampleCards` today.

## 7. Support view session (platform admin)

**Who and when.** Platform support staff who need to see what a user sees.

**What changed.** The old impersonation routes (`/api/admin/impersonate`,
`/api/admin/impersonate/end`) answer `410 LEGACY_IMPERSONATION_RETIRED` for
every caller. The platform-admin impersonation page calls
`/api/impersonation/start`, which now requires:
- a workforce sign-in with a fresh step-up;
- an open workforce support case about the person being viewed;
- that person's consent;
- the `impersonation.start` capability (Customer Care does not hold it).

Sessions are read-only: writes are refused with `support_read_only`. A view
session cannot start another one. The staff-console routes declared for the
session itself (`POST /api/staff/v1/support/cases/{caseId}/view-sessions`,
API038; `DELETE /api/staff/v1/support/view-sessions/{sessionId}`, API039;
the projection, API080) are not implemented yet: the session is still
started with `/api/impersonation/start`.

**Before the session (implemented 2026-11-25, identity-svc, migration 0452).**
Staff console routes, through the platform-admin staff gateway
(`/api/staff/v1/...`, a workforce sign-in; every read and request is written
to the staff audit ledger):

- `GET /api/staff/v1/support/users/{userId}/cases?state=open|recent&limit=&cursor=`
  (API098, `supportCases.view`): the workforce support cases about that user
  that the caller's support assignment names (`case:<id>`); a case it does
  not name never appears. `open` = open, in progress or escalated; `recent` =
  any status updated in the last 30 days; newest first; `limit` 1-50
  (default 25); `nextCursor`. Each item: `caseRef`, `status`, `priority`,
  `title`, `openedAt`, `updatedAt`, `assignedToMe`, `viewSessionEligible`
  (the caller is the assignee of an open or in-progress case and holds
  `viewAs.create`). Contract `aivo.staff.support-cases/1`.
- `POST /api/staff/v1/support/cases/{caseId}/consent-requests` (API099,
  `viewAs.create`; `Idempotency-Key` header; body `{ reasonCode,
  durationSeconds? (60-86400, default 3600), expiresInSeconds? (300-259200,
  default 86400) }`): asks for consent before a view session. Only the
  assignee of an open or in-progress case, with a step-up in the last five
  minutes (the staff policy's rule for `viewAs.create`). The request goes to
  the subject, or to the current guardian when the subject is a minor
  learner, and is announced to them as an in-app notification (template
  `support_consent_request`). One pending request per case (409
  `consent_request_pending`).
- `GET /api/staff/v1/support/cases/{caseId}/consent-requests` (API100) and
  `GET /api/staff/v1/support/consent-requests/{requestId}` (API101),
  `viewAs.view`: the request(s) with `status` = `pending` | `granted` |
  `declined` | `expired` | `revoked`, `consenter` (`subject` | `guardian`),
  `expiresAt` (answer deadline), `consentRef`, `consentExpiresAt`, and, once
  a view session has started under the granted consent, `viewSessionRef` and
  `viewSessionStartedAt`. Contract `aivo.staff.support-consent-request/1`.

Refusals (`{ error: code }`): 401 `step_up_required`; 403
`support_case_mandate_required` (not a support assignment, or the permission
is missing), `workforce_case_closed_or_unmatched`, `support_tenant_disabled`,
`view_consent_mandate_required`; 404 `case_unavailable`,
`consent_request_unavailable`; 409 `consent_request_pending`,
`case_subject_mismatch`, `case_subject_missing`, `case_subject_unavailable`,
`guardian_unavailable`, `consenter_unavailable`, `idempotency_conflict`; 422
`idempotency_key_required`, `invalid_duration`, `invalid_request_expiry`,
`invalid_state`, `invalid_limit`, `invalid_cursor`.

Subject or guardian side (web app, through the BFF; the consent screen is
not built yet): `GET /api/impersonation/consent-requests` (the caller's
requests: `status`, `relationship` `self` | `guardian_of_learner`,
`subjectFirstName` for a guardian, `durationSeconds`, `expiresAt`; never the
staff member or the case text) and
`POST /api/impersonation/consent-requests/{id}/decision` with
`{ decision: "grant", affirmed: true }` or `{ decision: "decline" }`. A grant
writes the ordinary read-only support consent that
`/api/impersonation/start` requires. Refusals: 400 `decision_required`,
`explicit_bounded_consent_required`; 403
`subject_or_current_guardian_required` (the guardian changed since the
request); 404 `consent_request_not_found`; 409
`consent_request_expired`, `consent_request_already_decided`. The same
answer twice is `replayed: true`. Revoking stays
`DELETE /api/impersonation/consents/{id}` (status then reads `revoked`).

**States to design.** Choose the support case (API098); step-up, which the
consent request already needs; consent requested (pending, with its answer
deadline), granted, declined, expired or revoked (API100/API101, polled);
the guardian's or subject's own consent screen in the web app; the
read-only banner while viewing; ending the session;
refusals for a missing capability or an expired session. Check the current
page against these rules before redesigning; it was built for the retired flow.

## 8. Kindergarten photo and adult review

Contract § "R15. Kindergarten artifact follow-ups" (and § "R6" for the
answer body). The backend is merged; no client reads it yet.

**Who and when.**
- Learners on kindergarten draw steps (web K stage and native), usually with
  an adult holding the device: a "take a photo of your paper" option beside
  drawing, symbols and "Save it for later".
- Guardians and the learner's assigned teachers and therapists: a list of
  the child's kept drawings, recordings and photos, an item view, and a note
  plus a "seen" mark. Guardians also get the photo list with delete.
- Guardians, to switch photo permission on or off (consent type
  `k_photo_capture`). No consent screen sends this type yet; it belongs
  beside the existing speech permission in the consent centre.

**Contract.**
- Offer the photo option only when `work.photoCapture.status` is `available`.
  Upload the raw JPEG or PNG to `POST …/steps/:stepId/photo`, then save or
  hand in the returned `artifactRef` with `responseMode: "photo"`.
- Adults: `GET …/learners/:learnerId/artifacts`, `POST …/artifacts/open`
  (returns a five-minute `media.read.url`; open again when it expires),
  `PUT …/artifacts/review`, `GET …/learners/:learnerId/photos`,
  `DELETE …/photos/:photoId` (guardians, `canDelete`).

**States to design.**
- Learner: photo option offered; not offered because permission is missing
  (`consent_required`: show the other options, no error); uploading; too
  large (`photo_too_large`), wrong type (`photo_type_unsupported`), unreadable
  (`photo_unreadable`); stored, ready to hand in; handed in ("saved").
- Learner receipt: `review: "available"` (saved) and `"reviewed"` (a grown-up
  looked at it). Nothing else.
- Adult list: waiting for a look (`state=available`), looked at
  (`state=reviewed`), each item's kind, step title and prompt, date, and the
  notes of every reviewer (`mine` marks the viewer's own).
- Adult item: a drawing (SVG preview), a photo, or a recording with nothing to
  play (`audio_not_retained`: say the recording was not kept); a deleted or
  expired photo; a read that expired (open again).
- Photo list: stored, handed in or not, expiry date, deleted, expired; the
  delete confirmation and its result.
- Refusals: not a reviewer, adult only, discovery not finished (item 1).

**Must not appear.** A score, stars, "correct", praise generated from the
review, or the adult's note on the learner's screen. Any promise that an
adult will review the work. A photo option without permission. Any way for a
learner to view a stored photo again from the server (the client may show
its own preview before upload). A share or download link: reads are
five-minute and bound to the adult who opened them.

## 9. Lessons prepared ahead (generated-lesson reserve)

**Who and when.** Learners in a deployment configured to generate lessons
(`llm_required`). No deployed environment generates today. The server keeps
two to three school days of generated lessons ready per subject and serves one
when a fresh lesson fails or takes longer than its deadline.

**Contract.** Contract § "Related merged behaviour the client will notice",
"Generated-lesson reserve"; lesson-studio-contract.md, "A sequence prepared
ahead". Fixtures `FIXTURE_PREPARE_RESERVE_SERVED` and
`FIXTURE_PREPARE_UNAVAILABLE_WITH_READY_TUTORS` (`@aivo/ui-state-contracts`).

**Client changes.**

- `serveState: "reserve"` on a prepare (lesson shell) or a sequence (studio)
  is a normal lesson. Render it exactly as `fresh`: no badge, no copy change,
  no different scoring or XP. Do not treat an unknown `serveState` as an
  error. Resume returns the same lesson with the same `serveState`.
- Adult-only provenance label. Where a teacher, parent or admin lesson detail
  shows the content source, show "Prepared ahead (generated)" with the date
  from `servingReceipt.contentGeneratedAt` (prepare / sequence) or
  `contentProvenance.generatedAt` (adult session views, `label` included).
  Never show it on a learner screen.
- `readyTutors` on the `503 lesson_generation_unavailable` "preparing" state:
  up to three `{ tutorSlug, subject, nextLessonTitle }` the learner can start
  now. Show them as "start now" choices beside the retry; `nextLessonTitle` is
  null when only the subject's fresh path is healthy (show the subject alone).
  Absent when nothing can start.
- Today: offer a subject's lesson as startable only when its
  `readinessV2.state` is `ready` (the tutors read). Under generated serving it
  is `ready` only while the fresh path is healthy or a lesson is prepared
  ahead; otherwise `preparing`. Adults also get `readinessV2.reserve:
  { readyDays, oldestCreatedAt }` (never on the learner's own read), which a
  parent or teacher view may show as "N school days ready".

**States to design.** The normal lesson (unchanged); the adult provenance
label with its date; the preparing state with "start now" subjects; Today's
subject card when `readinessV2.state` is `preparing`.

**Must not appear.** Any learner-facing hint that the lesson was prepared
ahead; model names; reserve depth on a learner surface.

## What already exists (do not redesign from scratch)

- Served lesson studio from Today, on web and native (Studio Slices).
- Discovery player, parent review and results, and discovery preparation (pre-learner).
- Adult journeys workspace, district launch screens, and the workforce admin console.
- Learner work feed (`WorkFeedClient`, `LearnerMyWork`).
- Kindergarten voice `capture_denied` and defer (`StageSpeechCapture`).
- Platform-admin corrections and tenants pages.

## Verification the screens still need

None of the flows above has been run in a signed-in web or native client
against a live stack. Each screen's acceptance should include one signed-in
run per platform, recorded in the release journey matrix.
