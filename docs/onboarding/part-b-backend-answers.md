# Onboarding Part B: backend answers

Answers to the four requests in `part-b-frontend-requests.md` (the frontend
status doc on the Part B branch). Everything marked **built** is on
`claude/keen-tesla-xf944p` with tests.

## 1. Rollover notice localization — built

`parent_in_app_notifications` gains a nullable `params` jsonb column
(platform migration `0383_notification_params`, with a down file).

- The rollover job's notice now carries
  `params: { learnerName, fromGrade, toGrade, schoolYear }` alongside the
  English `title`/`body` fallbacks (identity-svc
  `school-year-rollover.ts`; for `grade_rollover_at_top`, `fromGrade`
  equals `toGrade`).
- `POST /api/comms/internal/in-app-notify` accepts `params` (a flat map of
  short strings; anything malformed is dropped, never a 400) and stores it
  on both the idempotent and the plain insert path.
- `GET /api/comms/in-app-notifications` returns `params` on each row, and
  the web wire (`adaptNotifications`) passes it through as
  `Notification.params` (null for rows from older senders).

Localize from `template` + `params`; keep rendering `text` when `params`
is null.

## 2. Guardian attestation version — answered

Any `documentVersion` matching identity-svc's rule
(`^[A-Za-z0-9][A-Za-z0-9._:+-]{0,63}$`) is accepted and stored verbatim, so
`guardian-attestation-1` is valid and needs no backend change. Two notes:

- The web welcome screen binds its records to the governing document
  versions (`terms-<terms version>`, `guardian-attestation-<coppa
  version>`), so publishing a new document version naturally produces a
  new record. Binding to a document version rather than a counter is
  recommended, but both coexist safely — each version is its own record.
- Counsel has NOT yet confirmed the attestation/purpose wording (operator
  step 5 of `dob-grade-report.md`). Whatever identifier counsel settles
  on, no migration is needed; older records keep their stored version.

## 3. Parent-facing placement-deferred flag — built

`GET /api/family/learners/:learnerId/dashboard` now returns

```json
{ "placementDeferral": { "status": "deferred", "enrolledGrade": "Grade 7" } }
```

(or `null`). It is a read-only view of learning-svc's
`placement-deferral/1` marker on `learners.curriculum_alignment`
(`status`: `deferred` | `baseline_due` | `resolved`; no bank internals).
The web `LearnerDashboard` type carries the field, so the parent home can
show "lessons begin at the start of {grade} while the level check becomes
available" without a new read. A `resolved` marker is returned too — the
surface decides whether to show a "level check done" line or nothing.

## 4. Local-store create honours the Idempotency-Key — built

With identity-svc unconfigured, `POST /api/parent/learners` now records
each save in the web journal (`learner_create_operations`, migration 0072:
tenant, guardian, key, body hash — never the body, so the date of birth
stays out of it):

- same key, same body → 200 with the FIRST learner; no duplicate row, no
  second audit event;
- same key, different body → `409 IDEMPOTENCY_CONFLICT` (the identity
  path's exact behaviour);
- different key → a new save, as before.

The retry flow is now exercisable locally end to end.
