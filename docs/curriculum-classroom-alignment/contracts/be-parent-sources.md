# be-parent-sources — contract notes

Differences from `CONTRACT.md` and additions other areas can rely on. Every
item is additive: no contract name was changed or removed.

## §4 `GET /api/family/learners/:learnerId/curriculum/effective-sources`

Implemented with the contract's names and shape. Differences:

1. **`kind: "unknown"` + `reason: "resolver_unavailable"`** (not in the
   contract enums). Emitted for a subject the resolver could not answer for
   (unreachable, 5xx, a typed `unavailable` state, or the canonical rows could
   not be read). The contract's three kinds have no truthful value for that
   case — `none` would fabricate "no source". `degraded` is `true` whenever at
   least one such subject exists. The shared web/native adapter already keeps
   `kind`/`reason` as plain strings and renders unrecognised values neutral.
2. **`sources[].notInUse`** (new array): sources that exist for the week but
   are not the one in use — `{ kind, versionId, weeklyPlanId, title, why }`
   with `why` ∈ `weekly_plan_in_use | needs_correction | in_conflict |
   processing | author_not_teaching | no_objectives | lower_precedence`.
   This is how a client can show the plan behind `class_overrides_parent_plan`
   or the class syllabus behind `parent_plan_this_week`.
3. **`resolvedFor`** (date) and **`degradedSubjects`** (string[]) on the
   response: the date inside the week the sources were resolved for, and the
   subjects that are `unknown`.
4. **`weekOf` is optional** (defaults to the current week). A value that is
   not a real `YYYY-MM-DD` date is a `400`.
5. **`readOnly`** is `true` for every viewer who is not the learner's parent:
   a granted caregiver and a platform admin. Access is the Curriculum Hub's
   (parent / caregiver with a live `caregiver.assignments.view` or
   `caregiver.resources.view` grant / platform admin); teachers are refused.

How the reasons are decided (existing precedence, nothing new):

| Situation for the subject on the resolved date | `kind` | `reason` |
| --- | --- | --- |
| READY in-window LEARNER-scope plan with objectives whose author still teaches the learner | `parent_weekly_plan` | `parent_plan_this_week` |
| READY in-window CLASSROOM-scope plan (no servable learner plan) | `class_source` | `class_assignment_active` |
| Resolver answers a published class/school/district assignment, no servable plan | `class_source` | `class_assignment_active` |
| Either class case above while a learner-scope plan exists for the week but cannot serve (needs correction, conflict, processing, no objectives, author no longer teaching) | `class_source` | `class_overrides_parent_plan` |
| Nothing serves; a plan for the week is in `CONFLICT` | `none` | `plan_in_conflict` |
| Nothing serves; a plan for the week is in `NEEDS_CORRECTION` | `none` | `plan_needs_correction` |
| Nothing serves; something is scheduled later or a source's window has closed | `none` | `outside_effective_window` |
| Nothing serves, nothing else known | `none` | `no_published_source` |

`class_overrides_parent_plan` never means a class source beat a servable
parent plan: delivery (`learning-svc` `fetchActiveWeeklyPlan`) ranks a
servable LEARNER-scope plan first, and this route reports that order.

`class_source` covers any assignment-backed source the resolver picks
(classroom, school or district scope — the set the Curriculum Hub calls
"connected"); `classroomName` is set only when the assignment is on a class
the learner is enrolled in. A public jurisdiction version or a standards
framework is reported as `none`.

Known limits (reported, not modelled):

- The route names the week's curriculum source. Per-lesson overlays that
  `learning-svc` applies on top (LMS classwork item, holiday/break target
  when holiday plans are on, a learner's `teacherAlignment: off`,
  `AIVO_WEEKLY_PLAN_PRIORITY=below_external`) are not reflected. On a break
  day with a servable weekly plan the route still names the plan.
- The current week is resolved on the resolver's own "today" (learner
  calendar timezone); the plan window is compared against the date the
  resolver reports. Other weeks resolve on a single date: the week's first
  day (future week) or last day (past week), not day by day.
- `unit` for a weekly-plan source is the first syllabus unit its objectives
  reference, `null` when they reference none.

## §6 `POST /api/teacher/syllabus-link`

Request and the existing response fields are unchanged. Added response
fields on both `source` variants: `linkState` (`parsing | parse_failed |
needs_review | published_not_linked | scheduled | linked | unknown`),
`linked`, `effective`, `versionStatus`, `effectiveFrom`; `source: "upload"`
also returns `intentId`. `status: "ready"` is kept for compatibility and now
only means "the request finished" — `linked`/`linkState` say whether the
class is actually on the syllabus.

Added (not in the contract):

- `GET /api/teacher/syllabus-link/intents?classId=` → `{ classId,
  classroomName, intents: [{ intentId, classId, documentId, jobId, versionId,
  subject, title, requestedAt, updatedAt, linkState, linked, effective,
  versionStatus, effectiveFrom }] }`: the durable upload intents for a class
  the caller teaches now (404 otherwise). Needs a BFF allowlist entry before
  a web/native client calls it.
- `GET /api/teacher/sync-jobs/:jobId` gains `linkState`, `linked`,
  `effective`, `versionStatus` and `link` (`{ classId, classroomName,
  intentId, …the same status fields } | null`, `null` when the caller no
  longer teaches the class);
  optional `?classId=` picks the class when a document has several intents.
- `publishCurriculumVersion` (`packages/db/src/curriculum-publication.ts`)
  gains the option `linkExisting` and the failure code `authority_conflict`
  (+ `conflictAuthorityLevel`). Without `linkExisting` its behaviour is
  unchanged.
