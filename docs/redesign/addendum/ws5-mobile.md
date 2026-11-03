# WS5 — mobile read/write gaps (addendum C1 mobile bullets and C8)

Response to `docs/redesign/backend-handoff-addendum.md` §C1 (mobile bullets) and §C8. Base: `claude/great-bardeen-kqpn14` @ `316dd5dbe`. Every payload below was produced by the route itself, captured from its test suite running against Postgres 16 on 2026-11-02 (`WS5_FIXTURES=1`). Ids and timestamps are the test run's. Arrays are trimmed where marked; nothing was hand-written.

**Rules applied to every changed route.**
- Tenant and actor come from the verified session only. No route reads a tenant, role or actor id from the request.
- Every change to an existing response is **additive**. No field was removed or renamed. Where a test or contract freezes an exact key set (engagement-svc levels, IX01), the new fields are opt-in behind `?contract=v2` and the default answer is unchanged.
- A read that fails is `503` with `code: "temporarily_unavailable"` and `retryable: true`, never an empty success. Routes that already used the structured `{ error: { code } }` envelope (learner-voice, learning-experience) keep it; all others use a top-level `code`.
- Learner reads keep going through the canonical access decision each route already used (`authorizeLearnerRead` / `resolveLearnerAccess` in `@aivo/db`), and denials carry a typed code. `services/family-svc/test/caregiver-typed-denials.test.ts` still passes (68 learner-scoped GETs probed).
- New mutations return the OperationReceipt subset `{ operationId, actor: { id, displayName }, at, result, auditStatus, auditRef }` and honour `Idempotency-Key`.
- No migrations were needed. The receipted writes reuse the existing `operation_receipts`, `idempotency_keys` and `audit_events` tables.

| Item | Route | Service | Status |
|---|---|---|---|
| C1 BrainInsights | `GET /api/learning/learners/:learnerId/mastery-evidence` | learning-svc | Done |
| C1 listTeacherCalendar + C8 TeacherCalendar | `GET /api/family/teacher/calendar` | family-svc | Done |
| C1 getLearnerLevels | `GET /api/engagement/learners/:learnerId/levels?contract=v2` | engagement-svc | Done (opt-in) |
| C1 ParentSupportRequests | `GET /api/family/learners/:learnerId/voice/shared` | family-svc | Done |
| C1 PortfolioEntries | `GET /api/learning/learners/:learnerId/portfolio/entries` | learning-svc | Done |
| C1 project templates | `GET /api/learning/projects/capabilities` | learning-svc | Done |
| C8 Settings profile | `GET /api/users/me/profile` | identity-svc | Done |
| C8 TherapistGoals | `POST /api/family/therapist/goals/:learnerId`, `PATCH …/:goalId` | family-svc | Done |
| C8 Messages send | `POST /api/comms/threads/:threadId/messages` | comms-svc | Done |
| C8 Messages weekly highlights | — | — | Not done (see below) |
| C8 WebHandoff receipt | — | — | Not done (see below) |
| C8 RoleReports KPI + export | — | — | Not done (see below) |
| C8 TherapistSessions | `GET /api/family/therapist/sessions`, `POST /api/family/therapist/session-notes` | family-svc | Done |
| C8 Classwork | `GET /api/classroom-sync/learner/:learnerId/classwork` | integration-svc | Done |
| C8 ChangePassword | `PUT /api/auth/password` | identity-svc | Done |
| C8 LearnerHome step/minutes | `GET /api/learning/learners/:learnerId/mission` | learning-svc | Done (minutes stay undeclared; see below) |
| C8 Parent Privacy consent state | — | — | Not done (see below) |
| C8 LearnerDetail / ParentReports | `GET /api/family/learners/:learnerId/engagement` | family-svc | Done |

---

## C1 BrainInsights — `GET /api/learning/learners/:learnerId/mastery-evidence`

**Change.** `evidence` was already always an array. The response now also says why it is empty:
- `state`: `"ok"` or `"empty"`.
- `reason`: `null` when there are rows. Otherwise `"no_evidence_recorded"` (nothing has been measured for this learner) or `"no_match_for_filter"` (evidence exists, but none matches `subject`/`skill`).
- `contract: "mastery-evidence.v2"`, `readAt`, and `sourceAsOf` (the newest row's `createdAt`, `null` when there is none).

**Errors.** Access now goes through `requireLearnerAccessTyped`, which makes the same decision as before but answers typed bodies:
- 401 `unauthenticated`.
- 404 `{ error: "not_found", code: "learner_not_found" }`. Unknown, foreign and unrelated learners still answer identically.
- 503 `temporarily_unavailable` when the access decision or the evidence read fails. Before this change, a failed access decision answered 404 and a failed read answered 500.

200 (one row):

```json
{
  "contract": "mastery-evidence.v2",
  "state": "ok",
  "reason": null,
  "readAt": "2026-11-02T11:00:58.140Z",
  "sourceAsOf": "2026-11-02T10:59:58.126Z",
  "learnerId": "43b28bb8-ff22-4bc9-8e95-52f11b284320",
  "evidence": [
    {
      "id": "4214cc01-045a-4dfe-8031-a6c3891c57b4",
      "subjectKey": "math",
      "skillId": "math.ws5",
      "standardCode": "AIVO.MATH.3.NF.2",
      "isBridgeSkill": false,
      "targetGrade": "3",
      "supportLevel": 1,
      "inputMode": null,
      "attempted": 4,
      "correct": 3,
      "hintsUsed": 0,
      "promptLevel": null,
      "responseLatencyMs": null,
      "outcome": "emerging",
      "confidence": 0.5,
      "profileVersion": null,
      "observedStateVersion": null,
      "sourceSurface": null,
      "createdAt": "2026-11-02T10:59:58.126Z"
    }
  ]
}
```

200 (nothing recorded):

```json
{
  "contract": "mastery-evidence.v2",
  "state": "empty",
  "reason": "no_evidence_recorded",
  "readAt": "2026-11-02T11:00:58.121Z",
  "sourceAsOf": null,
  "learnerId": "43b28bb8-ff22-4bc9-8e95-52f11b284320",
  "evidence": []
}
```

503:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

## C1 listTeacherCalendar + C8 TeacherCalendar — `GET /api/family/teacher/calendar`

**Failure.** If the roster or any event source cannot be read, the whole read fails with `503 { code: "temporarily_unavailable", source }`. `source` is one of `roster`, `iep`, `meetings` or `lessons`. The route used to answer 500, or `403 authorization_unavailable` when the roster failed. It never answers `{ events: [] }` for a failure. Note that the `() => ok([])` fallback that turns an unconfigured family service into `[]` lives in `apps/web/src/lib/api/index.ts`. That file is frontend-owned and I did not change it.

**Additive fields.**
- Top level: `state` (`"ok"` or `"empty"`), `readAt`, and `coverage`.
- On each event: `startsAt` (a real instant, or `null`), `allDay`, `durationMinutes` (`null` when not measured) and `location`.

**What each source can carry** (this is also `coverage` in the response):

| kind | time | duration | location |
|---|---|---|---|
| `iep` (annual review = latest IEP goal update + 1 year) | no: a derived date, `allDay: true`, `startsAt: null` | no | no |
| `meetings` (pending parent-invite expiry) | yes: the expiry instant | no: a deadline has no length | no |
| `lessons` (recent lesson sessions) | yes: `started_at` | yes, once completed (`completed_at`, else a non-zero `duration_seconds`); otherwise `null` | no |

**No source stores a location.** `location` is always `null`. The calendar has no meeting or class-schedule table with times or rooms.

200 (one invite, one unfinished lesson, one 25-minute lesson):

```json
{
  "events": [
    {
      "id": "invite-27370a54-33f1-4da9-a13f-8f5f357ce599",
      "title": "Parent invite expires — pending@example.test",
      "date": "2026-11-07T11:13:45.265Z",
      "kind": "meetings",
      "learnerId": "e9735dbf-1f5f-4919-9d2a-6ff7d84ca3d9",
      "startsAt": "2026-11-07T11:13:45.265Z",
      "allDay": false,
      "durationMinutes": null,
      "location": null
    },
    {
      "id": "lesson-a8e97312-e3ca-4be0-96af-27945f89196c",
      "title": "Lesson — Ada Learner",
      "date": "2026-11-02T09:13:45.226Z",
      "kind": "lessons",
      "learnerId": "e9735dbf-1f5f-4919-9d2a-6ff7d84ca3d9",
      "startsAt": "2026-11-02T09:13:45.226Z",
      "allDay": false,
      "durationMinutes": null,
      "location": null
    },
    {
      "id": "lesson-3a48da36-d11c-4313-ad8d-5ab41bb8d961",
      "title": "Lesson — Ada Learner",
      "date": "2026-11-02T08:13:45.226Z",
      "kind": "lessons",
      "learnerId": "e9735dbf-1f5f-4919-9d2a-6ff7d84ca3d9",
      "startsAt": "2026-11-02T08:13:45.226Z",
      "allDay": false,
      "durationMinutes": 25,
      "location": null
    }
  ],
  "state": "ok",
  "readAt": "2026-11-02T11:13:45.445Z",
  "coverage": [
    {
      "kind": "iep",
      "time": false,
      "duration": false,
      "location": false,
      "reason": "derived annual review date (latest IEP goal update + 1 year); no meeting time, length or room is stored"
    },
    {
      "kind": "meetings",
      "time": true,
      "duration": false,
      "location": false,
      "reason": "parent-invite expiry is a deadline instant; it has no length and no place"
    },
    {
      "kind": "lessons",
      "time": true,
      "duration": true,
      "location": false,
      "reason": "lesson sessions store start and completion; duration is null until the session completes; lessons are in-app, no location is stored"
    }
  ]
}
```

503 (invite source unreadable):

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "source": "meetings",
  "retryable": true
}
```

## C1 getLearnerLevels — `GET /api/engagement/learners/:learnerId/levels`

The `{ learnerId, levels }` envelope is frozen by IX01 (`FIXTURE_ENGAGEMENT_LEVELS` and `services/engagement-svc/tests/ix01-contract-levels.test.ts`), so the new fields are opt-in. **`?contract=v2`** adds:
- `state`: `"ok"` or `"empty"`.
- `reason`: `null` when there are levels. Otherwise:
  - `"not_placed"`: learning-svc's progress read has no subject for this learner (no evidence, plan or placement);
  - `"not_configured"`: the learner has subject progress, but none of those subjects maps to a tutor.
- `readAt`: the time learning-svc was read. A cached replay keeps the original time.

Without `?contract=v2`, the response is byte-for-byte the old one.

**Failure (both shapes).** An unreachable or non-2xx learning-svc, or an unset `LEARNING_SVC_URL`, is now `503 temporarily_unavailable` with a `reason`. It was an untyped `502` (or an untyped `503` when the URL was unset).

200 (`?contract=v2`, unplaced learner):

```json
{
  "learnerId": "4abcb9e4-e397-4a13-a624-bde0407c9f4a",
  "levels": [],
  "state": "empty",
  "reason": "not_placed",
  "readAt": "2026-11-02T11:06:04.420Z"
}
```

200 (`?contract=v2`, placed):

```json
{
  "learnerId": "19ced497-fbf2-4800-9770-95e80e6be1df",
  "levels": [
    {
      "tutorSlug": "nova",
      "subjectKey": "math",
      "deliveryBand": "3",
      "gradeBand": "4",
      "skillsMastered": 5,
      "skillsToGrade": 7,
      "caughtUp": false
    }
  ],
  "state": "ok",
  "reason": null,
  "readAt": "2026-11-02T11:06:04.459Z"
}
```

503:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true,
  "reason": "progress_read_failed",
  "upstreamStatus": 500
}
```

## C1 ParentSupportRequests — `GET /api/family/learners/:learnerId/voice/shared`

**Change.** Every share now carries a well-formed preview:
- `preview` is always an object.
- Every list field of the share's kind is always an array: `strengths`, `preferences`, `usefulSupports` and `requests` for `support_card`, and `objectiveRefs` for `goal`.
- **`previewErrors`** is always present: `[]` when the preview is whole, otherwise `{ field, code }` entries. `code` is `"missing"` (absent or null), `"malformed"` (present but not an array) or `"preview_unreadable"` (`field: "*"`, the stored preview is not an object).

So a broken field is reported as broken, never shown as "no rows". The top level gains `state` and `readAt`.

**Errors.** A failed share read or audit write is `503 { error: { code: "temporarily_unavailable", retryable: true } }`, in the voice routes' existing envelope. Denials are unchanged and typed (`relationship_required`, `learner_not_found`).

200 (`shares` trimmed to the malformed one):

```json
{
  "contract": "learner-voice/v1",
  "state": "ok",
  "readAt": "2026-11-02T11:13:46.088Z",
  "shares": [
    {
      "id": "2d0b9240-8321-4b60-aa49-87b3bcc71f38",
      "subjectKind": "support_card",
      "subjectId": "8c1066c3-47c9-4df5-9e55-2a9ed3cb0768",
      "audience": "guardians",
      "preview": {
        "kind": "support_card",
        "requests": [],
        "revision": 2,
        "strengths": [],
        "preferences": [],
        "usefulSupports": []
      },
      "status": "active",
      "ackStatus": "pending",
      "acknowledgedAt": null,
      "createdByKind": "learner",
      "createdAt": "2026-11-02T11:13:46.055Z",
      "revokedAt": null,
      "previewErrors": [
        {
          "field": "strengths",
          "code": "malformed"
        },
        {
          "field": "preferences",
          "code": "missing"
        },
        {
          "field": "usefulSupports",
          "code": "missing"
        }
      ]
    }
  ]
}
```

503:

```json
{
  "error": {
    "code": "temporarily_unavailable",
    "message": "shared requests could not be read right now",
    "retryable": true
  }
}
```

## C1 PortfolioEntries — `GET /api/learning/learners/:learnerId/portfolio/entries`

A failure of the access decision or any of the three reads (entries, shares, artifacts) is `503 { error: { code: "temporarily_unavailable", retryable: true } }`. It used to be a 500, which the mobile mapped to `null`. Additive `state` (`"ok"` or `"empty"`) and `readAt`.

200 (empty; `enabled` reflects the deployment flag):

```json
{
  "contract": "learner-portfolio/v1",
  "enabled": false,
  "state": "empty",
  "readAt": "2026-11-02T11:00:58.208Z",
  "entries": []
}
```

503:

```json
{
  "error": {
    "code": "temporarily_unavailable",
    "message": "your portfolio could not be read right now",
    "retryable": true
  }
}
```

## C1 project templates — `GET /api/learning/projects/capabilities`

The template list is the shipped catalog, overlaid with review status from the database. If that overlay read fails, the route now answers `503 temporarily_unavailable` instead of a 500. Additive `state`: `"ok"` when at least one template is offered, `"empty"` when the catalog has none. Additive `readAt`. Empty and failed are now distinguishable.

200 (every array trimmed to its first entry):

```json
{
  "contract": "project-capability-matrix/v1",
  "subjects": [
    {
      "key": "reading",
      "name": "Reading & Language",
      "tutorKey": "sage"
    }
  ],
  "responseMethods": [
    "writing",
    "drawing",
    "diagram"
  ],
  "cells": [
    {
      "subjectKey": "reading",
      "responseMethod": "writing",
      "support": "supported",
      "explanation": null,
      "tutorFeedback": "unavailable"
    }
  ],
  "tutorFeedbackIntegration": {
    "status": "pending_tutor_integration",
    "note": "Adults can leave feedback today. Tutor feedback and suggestions arrive through the same revision-pinned routes once each tutor is connected."
  },
  "templates": [
    {
      "key": "science-cell-guide",
      "version": 1,
      "reviewStatus": "draft_pending_review",
      "title": "My plant and animal cell guide",
      "drivingQuestion": "How are plant cells and animal cells alike, and how are they different?",
      "subjectKeys": [
        "science",
        "art"
      ],
      "objectiveRefs": [
        {
          "ref": "science.cells.plant-animal",
          "subjectKey": "science",
          "label": "Plant and animal cells",
          "applicability": "concept"
        },
        {
          "ref": "NGSS:MS-LS1-2",
          "subjectKey": "science",
          "label": "Cell parts and their functions (example standard)",
          "applicability": "illustrative"
        }
      ],
      "milestones": [
        {
          "title": "Draw or photograph a plant cell and an animal cell",
          "objectiveRef": "science.cells.plant-animal",
          "estimatedMinutes": 20
        },
        {
          "title": "Label the parts you know",
          "objectiveRef": "science.cells.plant-animal",
          "estimatedMinutes": 15
        },
        {
          "title": "Explain one difference in your own words",
          "objectiveRef": "science.cells.plant-animal",
          "estimatedMinutes": 15
        },
        {
          "title": "Make the guide clear for someone else",
          "objectiveRef": null,
          "estimatedMinutes": 20
        },
        {
          "title": "Look back and choose what to keep",
          "objectiveRef": null,
          "estimatedMinutes": 10
        }
      ],
      "responseMethods": [
        "writing",
        "drawing",
        "diagram",
        "photo_of_physical_work",
        "audio",
        "aac",
        "scribed"
      ],
      "rubricKeys": [
        "science-explanation",
        "communication-art"
      ],
      "adultNote": "Let the learner decide what goes in the guide. Help with reading or scribing is fine; record it as help so the work is credited honestly."
    }
  ],
  "rubrics": [
    {
      "key": "science-explanation",
      "version": 1,
      "reviewStatus": "draft_pending_review",
      "title": "Science explanation",
      "criteria": [
        {
          "key": "structures_accurate",
          "label": "Names and places cell parts accurately",
          "subjectKey": "science",
          "objectiveRef": "science.cells.plant-animal",
          "levels": {
            "not_yet": "Not yet showing the science idea",
            "developing": "Shows part of the science idea, with gaps",
            "secure": "Shows the science idea accurately",
            "extending": "Applies the science idea to a new example"
          }
        },
        {
          "key": "compare_contrast",
          "label": "Explains a real difference between plant and animal cells",
          "subjectKey": "science",
          "objectiveRef": "science.cells.plant-animal",
          "levels": {
            "not_yet": "Not yet showing the science idea",
            "developing": "Shows part of the science idea, with gaps",
            "secure": "Shows the science idea accurately",
            "extending": "Applies the science idea to a new example"
          }
        }
      ]
    }
  ],
  "state": "ok",
  "readAt": "2026-11-02T11:00:58.268Z"
}
```

503:

```json
{
  "error": {
    "code": "temporarily_unavailable",
    "message": "project templates could not be read right now",
    "retryable": true
  }
}
```

## C8 Settings — `GET /api/users/me/profile` (identity-svc)

**New route.** It returns the signed-in account's own profile for any role, staff and caregiver alike. It takes no user id; identity is the verified bearer token. The response is `{ profile: { id, name, email, emailVerified, role, tenantId, avatarUrl }, readAt }` with `cache-control: private, no-store`.

`name` is `null` when the account has none. The client shows its placeholder; it never shows the email or an id in its place.

**Errors.**
- 401 `unauthenticated`.
- 404 `account_not_found`, for a valid token whose account is gone.
- 503 `temporarily_unavailable`.

The existing `GET /api/users/me` is unchanged. Its shared auth helper's 401s gained `code: "unauthenticated"`.

200 (teacher):

```json
{
  "profile": {
    "id": "d7193465-21a5-4e42-8009-8ed58ad99add",
    "name": "WS5 TEACHER",
    "email": "ws5-44dd8028@example.test",
    "emailVerified": true,
    "role": "TEACHER",
    "tenantId": "5c3cb54d-4ada-4ae7-9d3c-5bd31648a8f0",
    "avatarUrl": null
  },
  "readAt": "2026-11-02T11:04:34.978Z"
}
```

404:

```json
{
  "error": "account_not_found",
  "code": "account_not_found"
}
```

503:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

## C8 TherapistGoals — `POST /api/family/therapist/goals/:learnerId`, `PATCH /api/family/therapist/goals/:learnerId/:goalId`

**Authority.** Both routes use the canonical care-team write policy `THERAPY_GOAL_CONTRIBUTE` (action `therapist.goals.write`, clinical sensitivity, teachers excluded). It is the same decision `POST /api/family/therapy-goals` already uses. A parent-invited therapist has **no** goal-write authority by default; the parent grants it with the "Clinical (full)" preset. The parent owner, co-parents and an active district caseload have it. Denials are `403 { code: <policy reason> }`, for example `policy.denied_no_grant`. A failed decision is 503.

**Idempotency.**
- `Idempotency-Key` is **required** (400 `idempotency_key_required`), at most 255 characters.
- A body `operationId` or `requestId` that differs from the header is 400 `idempotency_key_mismatch`.
- Keys are scoped to tenant + actor + route and kept for 24 h.
- Same key and same body replays the original status and body, with header `idempotent-replay: true`, and writes nothing.
- Same key with a different body is 409 `idempotency_key_reused`, and nothing is written.

**Atomicity.** Each write runs through `runAdminOperation` (`packages/db/src/admin-operations.ts`). The goal row, a hash-chained `audit_events` row (`THERAPY_GOAL_CREATED` or `THERAPY_GOAL_UPDATED`), the `operation_receipts` row and the idempotency snapshot commit in one transaction. An audit failure rolls the write back. The receipt's `auditRef` is the `audit_events.id`.

**Create body.** Closed shape; unknown keys are 422 `unknown_field`.
- `goalText`: required, at most 2000 characters, else 422 `invalid_goal_text`.
- `domain`, `baseline`, `targetCriteria`, `currentProgress`: each a string of at most 255 characters, or `null`.
- `status`: `active` or `completed`.

A new goal's `currentProgress` is `null` unless sent. The older `/therapy-goals` route invents `"0%"`; this one does not.

**Update.**
- Needs `expectedUpdatedAt`: the goal's `updatedAt` as last read, compared at millisecond precision. Without it the update is 422 `expected_updated_at_required`.
- A stale value is `409 goal_version_conflict` carrying `current` (the goal as it now is). It is never applied over a newer version.
- An unknown goal is 404 `goal_not_found`. An empty patch is 422 `no_changes`.

**Failure.** Any infrastructure failure is 503 `temporarily_unavailable`.

201 (create):

```json
{
  "goal": {
    "id": "272fb466-6c62-44bf-8e88-8ce6c8ba092b",
    "learnerId": "91a1c5ad-646d-4b40-b821-7d9a10fd55f9",
    "title": "Produce /s/ in initial position with 80% accuracy",
    "area": "speech",
    "baseline": "40%",
    "targetCriteria": "80% over 3 sessions",
    "currentProgress": null,
    "status": "active",
    "createdAt": "2026-11-02T11:13:46.605Z",
    "updatedAt": "2026-11-02T11:13:46.605Z"
  },
  "receipt": {
    "operationId": "9e450385-ca2b-4bb0-899c-bff489861e08",
    "actor": {
      "id": "7800132e-079d-436c-9817-61873a797238",
      "displayName": "Theo Therapist"
    },
    "at": "2026-11-02T11:13:46.594Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "d796f0b3-fd02-4d94-9c1c-cb4c633cfa69"
  }
}
```

200 (update):

```json
{
  "goal": {
    "id": "272fb466-6c62-44bf-8e88-8ce6c8ba092b",
    "learnerId": "91a1c5ad-646d-4b40-b821-7d9a10fd55f9",
    "title": "Produce /s/ in initial position with 80% accuracy",
    "area": "speech",
    "baseline": "40%",
    "targetCriteria": "80% over 3 sessions",
    "currentProgress": "55%",
    "status": "active",
    "createdAt": "2026-11-02T11:13:46.605Z",
    "updatedAt": "2026-11-02T11:13:47.032Z"
  },
  "receipt": {
    "operationId": "7b506c5e-c82e-42db-9e16-0bc5d8d4e7a9",
    "actor": {
      "id": "7800132e-079d-436c-9817-61873a797238",
      "displayName": "Theo Therapist"
    },
    "at": "2026-11-02T11:13:47.026Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "fa7d0ff6-d45f-40b6-bac1-f5d0abd04778"
  }
}
```

409 (stale `expectedUpdatedAt`):

```json
{
  "error": "goal_version_conflict",
  "code": "goal_version_conflict",
  "retryable": false,
  "current": {
    "id": "272fb466-6c62-44bf-8e88-8ce6c8ba092b",
    "learnerId": "91a1c5ad-646d-4b40-b821-7d9a10fd55f9",
    "title": "Produce /s/ in initial position with 80% accuracy",
    "area": "speech",
    "baseline": "40%",
    "targetCriteria": "80% over 3 sessions",
    "currentProgress": "55%",
    "status": "active",
    "createdAt": "2026-11-02T11:13:46.605Z",
    "updatedAt": "2026-11-02T11:13:47.032Z"
  }
}
```

409 (key reused with a different body):

```json
{
  "error": "idempotency_key_reused",
  "code": "idempotency_key_reused",
  "retryable": false,
  "detail": "this Idempotency-Key was already used for a different request; nothing was written"
}
```

403 (therapist with no grant):

```json
{
  "error": "Access denied",
  "code": "policy.denied_no_grant"
}
```

503:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

## C8 TherapistSessions — revision + conflict

The session-note write already had a version chain (`baseVersion`, 409 `version_conflict` with `currentVersion` and `currentBody`) and idempotency (`clientRequestId`). What mobile lacked was the revision to send back. The changes:
- `GET /api/family/therapist/sessions`: each session gains **`noteVersion`**, the version of its note of record (final or amended), or `null` when none is filed. An offline composer sends it as `baseVersion`. The route still returns a bare array; only items gained a field.
- `POST /api/family/therapist/session-notes`: every refusal gains a typed `code` beside the unchanged `error` (`version_conflict`, `learner_mismatch`, `idempotency_key_conflict`, `session_not_found`, `not_authorized`), plus `retryable: false` on the 409s.

**Not changed.** A final note sent **without** `baseVersion` over an existing final still files an amendment. Refusing it would break shipped clients that never send `baseVersion`. Once mobile sends `noteVersion` back, this can become a 409 `base_version_required`. That is a policy call.

200 (the session item):

```json
[
  {
    "noteVersion": 1,
    "id": "d620b8b0-b8c5-4d90-bd1f-081eeec84622",
    "learnerId": "d2fce090-c34e-4191-a635-c58d8f4ab625",
    "title": "Therapy session",
    "kind": "therapy",
    "startsAt": "2026-11-01T11:13:48.073Z",
    "endsAt": "2026-11-01T11:43:48.073Z",
    "durationMinutes": 30,
    "hasNote": true
  }
]
```

409 (stale `baseVersion`):

```json
{
  "error": "version_conflict",
  "currentVersion": 1,
  "currentBody": "Worked on /s/.",
  "code": "version_conflict",
  "retryable": false
}
```

## C8 Messages — `POST /api/comms/threads/:threadId/messages`

**Idempotency** (optional, so existing callers are unchanged):
- With an `Idempotency-Key`, the send is exactly-once per tenant + sender + key for 24 h.
- Same key and same `threadId`/`body`/`forLearnerId` replays the original 201 with `idempotent-replay: true`, and no second message is written.
- Same key with anything different is 409 `idempotency_key_reused`.
- A body `operationId` or `requestId` that differs from the header is 400 `idempotency_key_mismatch`.

**Atomicity.** The snapshot commits in the send's own transaction, after the access and authority checks. So only a committed send replays, and a refused send (403, or 409 `learner_mismatch`) does not burn the key. A concurrent twin that loses the unique-key race rolls back entirely and replays the winner's response.

**Delivery status** (additive). `delivery: { status: "sent", sentAt }`. `"sent"` means the message is committed to the thread, and every member whose access is current receives it on their next read or stream event. Per-recipient read state is not tracked per message, so none is claimed.

**Known edge.** A replay is answered before the access check runs. A sender whose access ended after a committed send still gets that send's original response back. That response is their own message, not new data.

201:

```json
{
  "message": {
    "id": "970c69e1-2069-4fa0-8007-a3f5f9222746",
    "senderUserId": "2ace8b16-441c-407c-87e5-fd5407e381ee",
    "body": "Great session today!",
    "createdAt": "2026-11-02T11:06:38.383Z",
    "mine": true
  },
  "delivery": {
    "status": "sent",
    "sentAt": "2026-11-02T11:06:38.383Z"
  }
}
```

409:

```json
{
  "error": "idempotency_key_reused",
  "code": "idempotency_key_reused",
  "retryable": false,
  "detail": "this Idempotency-Key was already used for a different message; nothing was sent"
}
```

## C8 Classwork — `GET /api/classroom-sync/learner/:learnerId/classwork` (integration-svc)

**Additive fields.**
- `providerConnection`: `"connected"`, `"disconnected"` or `"unknown"`.
- `providerConnectionReason`: `null`, `"no_provider_linked"`, `"pending_authorization"` or `"status_unreadable"`.
- `providers: [{ provider, status, lastSyncAt }]`.
- `readAt`.

**How the state is derived.** It comes from the `integration_connections` rows behind the learner's own synced assignments. When nothing has synced for the learner, it falls back to the tenant's classroom connections (`google_classroom`, `canvas_lms`, `schoology`).
- Any `active`, `syncing` or `authorized` connection makes it `connected`.
- All `disconnected` or `error` makes it `disconnected`.
- Anything else is `unknown`, with a reason.

A failure of the connection lookup itself is `unknown` / `status_unreadable`, because the feed it accompanies did load. A failure of the **feed** is now `503 temporarily_unavailable`; it was a 500. The 200 schema was opened (`additionalProperties: true`) so the serializer keeps the new fields. The route's five denials gained `code` (`learner_not_found`, `learner_access_denied`).

200:

```json
{
  "learnerId": "d6a6fec9-92f6-4160-833f-1327167a5ef2",
  "entries": [],
  "providerConnection": "connected",
  "providerConnectionReason": null,
  "providers": [
    {
      "provider": "google_classroom",
      "status": "active",
      "lastSyncAt": "2026-11-01T08:00:00.000Z"
    }
  ],
  "readAt": "2026-11-02T11:11:33.981Z"
}
```

200 (provider disconnected):

```json
{
  "learnerId": "d6a6fec9-92f6-4160-833f-1327167a5ef2",
  "entries": [],
  "providerConnection": "disconnected",
  "providerConnectionReason": null,
  "providers": [
    {
      "provider": "google_classroom",
      "status": "disconnected",
      "lastSyncAt": "2026-11-01T08:00:00.000Z"
    }
  ],
  "readAt": "2026-11-02T11:11:34.021Z"
}
```

503:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

## C8 ChangePassword — `PUT /api/auth/password` (identity-svc)

**Additive codes beside the unchanged `error` strings:**
- `current_password_incorrect`: 400, with `field: "currentPassword"` and `retryable: false`.
- `password_policy_violation`: 400, with `field: "newPassword"`.
- `account_not_found` / `password_not_set`: 404, the latter for passwordless or SSO accounts.
- `unauthenticated`: 401.

400 (wrong current password):

```json
{
  "error": "Current password is incorrect",
  "code": "current_password_incorrect",
  "field": "currentPassword",
  "retryable": false
}
```

## C8 LearnerHome — `GET /api/learning/learners/:learnerId/mission`

**What already existed.** `MissionNextAction` already carried `currentStepIndex`, `totalSteps` and `estimatedMinutesRemaining`. `estimatedMinutesRemaining` is deliberately always `null`: the lesson contract (`@aivo/lesson-shell`) has no per-step or per-lesson timing, so any minute figure would be invented (`estimatedMinutesRemainingFor`).

**Additive, beside the unchanged `mission` object:**
- `nextAction: { action, step, minutes }`.
  - `step` is `{ number (1-based), total, remaining }`, or `null` when no lesson is in progress.
  - `minutes` is `{ state: "declared", remaining }` once a lesson declares timing. Until then it is `{ state: "not_declared", reason: "lesson_declares_no_timing" | "no_lesson_in_progress" }`.
- `sources: { resume, teacherAssignments, classwork, decision }`, each `"ok"` or `"unavailable"`, and `degraded: boolean`. The mission still resolves when an evidence read fails, as before, but now says so instead of presenting a partial answer as whole.
- `readAt`.

**Not done.** Real minutes need lesson timing in the lesson contract. That is content/contract work, not a route change.

200:

```json
{
  "mission": {
    "kind": "chooseTutor",
    "nextExpectedAction": "choose_tutor",
    "offlineAvailability": "requires_network",
    "lessonId": null,
    "tutorSlug": null,
    "title": null,
    "currentStepIndex": null,
    "totalSteps": null,
    "estimatedMinutesRemaining": null,
    "lastActivityAt": null,
    "resumeSessionId": null,
    "dueAt": null,
    "dueSource": null,
    "recommendationReasonCode": null,
    "whyKey": "pickTutor",
    "whyParams": null
  },
  "nextAction": {
    "action": "choose_tutor",
    "step": null,
    "minutes": {
      "state": "not_declared",
      "reason": "no_lesson_in_progress"
    }
  },
  "sources": {
    "resume": "ok",
    "teacherAssignments": "ok",
    "classwork": "ok",
    "decision": "ok"
  },
  "degraded": false,
  "readAt": "2026-11-02T11:00:58.299Z"
}
```

200 (one source failed; still served, marked degraded):

```json
{
  "mission": {
    "kind": "chooseTutor",
    "nextExpectedAction": "choose_tutor",
    "offlineAvailability": "requires_network",
    "lessonId": null,
    "tutorSlug": null,
    "title": null,
    "currentStepIndex": null,
    "totalSteps": null,
    "estimatedMinutesRemaining": null,
    "lastActivityAt": null,
    "resumeSessionId": null,
    "dueAt": null,
    "dueSource": null,
    "recommendationReasonCode": null,
    "whyKey": "pickTutor",
    "whyParams": null
  },
  "nextAction": {
    "action": "choose_tutor",
    "step": null,
    "minutes": {
      "state": "not_declared",
      "reason": "no_lesson_in_progress"
    }
  },
  "sources": {
    "resume": "ok",
    "teacherAssignments": "unavailable",
    "classwork": "ok",
    "decision": "ok"
  },
  "degraded": true,
  "readAt": "2026-11-02T11:00:58.317Z"
}
```

## C8 LearnerDetail / ParentReports — `GET /api/family/learners/:learnerId/engagement`

**Additive `aggregates`.** These are computed from this learner's own `lesson_sessions` over this week and the previous 7 days, using the server's local midnight, the same boundaries as the existing `week` strip. They are counts and sums for one learner. No cohort is involved, so no k-threshold applies, and no other learner is read.
- `sessions`, `lessonsCompleted`, `activeDays`.
- `minutes`. Summed only over sessions with a **measured** duration; `null` (not 0) when a window has none. `measuredSessions` and `unmeasuredSessions` say how complete each sum is.
- `trend.{lessonsCompleted, activeDays, minutes}`: `"up"`, `"down"` or `"flat"`. It is stated only when the previous week has data; otherwise `null` with `trendReason: "insufficient_history"`.
- `sourceAsOf`.

**Other additive fields.**
- `minutesTodayIsEstimate: true`. The legacy `minutesToday` is `lessonsToday × 12`, an estimate. I kept it, because removing it would break shipped clients, and flagged it. The measured figure is `aggregates.minutes.today`.
- `readAt`.

**Failure.** A failed read is now 503 (was 500).

200 (`week` trimmed to two days):

```json
{
  "learnerId": "77798104-4916-4d28-b215-adbbeb96cdf0",
  "currentStreakDays": 0,
  "stars": 0,
  "minutesToday": 0,
  "lessonsToday": 0,
  "week": [
    {
      "date": "2026-10-27",
      "active": false
    },
    {
      "date": "2026-10-28",
      "active": false
    }
  ],
  "minutesTodayIsEstimate": true,
  "aggregates": {
    "window": {
      "days": 7,
      "thisWeekFrom": "2026-10-27T00:00:00.000Z",
      "previousWeekFrom": "2026-10-20T00:00:00.000Z",
      "to": "2026-11-02T11:13:48.450Z"
    },
    "sessions": {
      "today": 0,
      "thisWeek": 3,
      "previousWeek": 1
    },
    "lessonsCompleted": {
      "today": 0,
      "thisWeek": 2,
      "previousWeek": 1
    },
    "activeDays": {
      "thisWeek": 3,
      "previousWeek": 1
    },
    "minutes": {
      "today": null,
      "thisWeek": 30,
      "previousWeek": 15,
      "measuredSessions": {
        "thisWeek": 2,
        "previousWeek": 1
      },
      "unmeasuredSessions": {
        "thisWeek": 1,
        "previousWeek": 0
      }
    },
    "trend": {
      "lessonsCompleted": "up",
      "activeDays": "up",
      "minutes": "up",
      "trendReason": null
    },
    "sourceAsOf": "2026-11-01T11:13:48.440Z"
  },
  "readAt": "2026-11-02T11:13:48.455Z"
}
```

503:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

---

## Not done, and why

- **Messages: learner-scoped weekly highlights.** No source records "highlights". A summary would mean choosing and wording events: which lessons, which wins. That is content generation, and the addendum gives no rule for it. The honest parts already exist as aggregates in `GET /api/family/learners/:learnerId/engagement` (`aggregates`, above). A highlights read needs a product definition of what counts as a highlight first.
- **WebHandoff completion receipt / callback.** No backend record ties a mobile hand-off to a web completion: there is no hand-off id and no completion event to receive. Building one means a new table (migration 0381), a callback route and a web-side emitter in `apps/web`, which I may not edit. I did not start it rather than ship half a contract.
- **RoleReports KPI read + export job.** `GET /api/family/teacher/report-kpis` already exists, and data-governance-svc owns the export-job machinery (`routes/export-jobs.ts`, which is C2 scope). A PDF export of role reports needs a renderer and a job type there. That crosses WS boundaries and needs a decision on which service renders. I did not change the KPI read: it returns a bare array that shipped clients parse, and its `() => ok([])` fallback is client-side.
- **Parent Privacy per-learner consent state.** The consent ledger the Privacy screen acts on (`grantConsent`, `revokeConsent`, `setAiProcessingConsent`) lives in the **web app's own database** (`apps/web/src/server/services/compliance/consent.ts`, tables `consents` and `consent_events`). A per-learner state read already exists there: `GET /api/compliance/consent?learnerId=` returns `{ learnerId, active, thirdPartyAi }` (`getConsentStatus`). family-svc's `consent_records` is a different, parent-scoped store. A family-svc read would create a second source of truth that disagrees with the ledger the writes go to. The gap is that mobile does not call `getConsentStatus`, which is frontend work.
- **`location` on calendar events.** No source stores one; see the table above.
- **Minutes on the mission.** The lesson contract carries no timing; see above.

## Pre-existing issues seen, not changed

- `integration-svc` `authorizeLearnerRead` (the classwork feed) admits a PARENT or CAREGIVER only when `learners.parent_id` equals the caller. An invited caregiver with an accepted grant is therefore always refused. It also does not use the canonical `@aivo/db` learner policy. This is a policy change, so I flag it rather than make it.
- `GET /api/learning/projects/capabilities` has no authentication. It serves only the shipped catalog and review statuses, but it is the only learning-experience read without a caller check.
- learning-svc's legacy `requireLearnerAccess` still answers 404 when the access decision itself fails. Only routes moved to `requireLearnerAccessTyped` answer 503.

## Files

- family-svc:
  - `src/routes/teacher.ts`: calendar.
  - `src/routes/learner-voice.ts`: shared preview.
  - `src/routes/therapist.ts`: goal writes, `noteVersion`, typed note codes.
  - `src/routes/engagement.ts`: aggregates.
  - `src/routes/schemas.ts`.
  - `src/lib/mobile-receipt.ts`: new; receipted, idempotent mutation helper over `runAdminOperation`.
  - `src/lib/audit.ts`: two event types.
- learning-svc:
  - `src/lib/tenant.ts`: `requireLearnerAccessTyped`.
  - `src/routes/adaptive.ts`, `src/routes/portfolio.ts`, `src/routes/projects.ts`, `src/routes/mission.ts`.
- engagement-svc: `src/routes/levels.ts`.
- identity-svc: `src/routes/users.ts`, `src/routes/auth.ts`.
- comms-svc: `src/routes/messages.ts`.
- integration-svc: `src/routes/classroom-sync.ts`, `src/routes/classroom-sync-schemas.ts`.
- Tests:
  - `services/family-svc/test/ws5-mobile.test.ts`
  - `services/learning-svc/tests/ws5-mobile-read-states.test.ts`
  - `services/engagement-svc/tests/ws5-levels-reason.test.ts`
  - `services/identity-svc/tests/ws5-profile-and-password.test.ts`
  - `services/comms-svc/tests/ws5-idempotent-send.test.ts`
  - `services/integration-svc/src/__tests__/ws5-classwork-provider-connection.test.ts`
  - `services/family-svc/test/c01-fix4-task-requests-and-writes.test.ts`: one exact-body assertion updated for the additive `code`.
- Not regenerated: `packages/api-client` OpenAPI. The new family-svc goal routes carry schemas, and the family-svc OpenAPI coverage ratchet passes (240/305). The api-client dump was not re-run in this workstream.
