# Redesign R1–R7 — backend handoff response

Response to the redesign R1–R7 backend handoff (B1–B4), base `main` @ `0522d205`. This document is the published shape for each route. Where it differs from the handoff, this document wins (as the handoff asks). Every payload below was produced by the route itself, captured from its test suite running against Postgres 16 on 2026-11-02. Arrays are trimmed where marked; nothing was hand-written.

| # | Route | Service | Status |
|---|---|---|---|
| B1 | `GET /api/admin-svc/platform/learning-evidence` | admin-svc | Shipped |
| B2 | `GET /admin/receipts` | admin-svc | Shipped |
| B3 | `GET /api/family/teacher/today` | family-svc | Shipped |
| B4 | school attendance exceptions (today) | — | Not built: no source data (see §B4) |

All three routes are session-scoped (tenant and actor come from the verified token, never the query), answer typed 403s, and fail closed with `503 {"code":"temporarily_unavailable"}` instead of an empty success.

## B1 — `GET /api/admin-svc/platform/learning-evidence`

**Auth.** The route is registered in admin-svc's platform namespace, so customer roles never reach the handler. It also needs `audit:read`, the permission the web `/api/evidence` route uses. The roles with `audit:read` are PLATFORM_ADMIN, DEVOPS, ENGINEERING and SECURITY, plus any token whose explicit permission bag carries it. Every denial is `403 {"error":"…","code":"platform.forbidden"}`. The namespace guard's 403 now carries the same `code` additively, so every platform route answers a typed denial.

**Query.**
- `days`: 1–400, default 42. Anything else is 422 `invalid_days`.
- `tenantId`: optional. Omitting it reads all tenants. A malformed value is 422 `invalid_tenant_id`.
- Cohort filters: `ageBand`, `profile`, `inputMethod`, `locale`, `deviceClass`, `context`. A malformed value is 422 `invalid_cohort_filter`.

**Response.** The response is the unchanged `EvidenceDashboardVM`. It carries aggregates only, with k-suppression applied, `release.gitSha`/`buildNumber`, and `sourceAsOf` kept separate from `generatedAt`. It contains no event rows, learner ids, session keys or cohort keys. The test asserts that none of the seeded learner ids, session keys or cohort keys appear in the body. The response is sent with `cache-control: no-store`.

**Audit.** Each read writes an `admin_audit_log` row before the body is returned:
- `action` is `PLATFORM_LEARNING_EVIDENCE_READ`;
- `actorId` is the operator (or the impersonator, with `onBehalfOfId` set);
- `resourceId` is the tenant filter, or `all_tenants`;
- `details` holds `{tenantFilter, days, cohortFilter, eventsRead}`.

If the audit write fails, the read is refused with 503 `reason: "audit_unavailable"`. An unaudited cross-tenant read is never served.

**Errors.**
- 401 when unauthenticated.
- 403 `platform.forbidden`.
- 422 for validation errors.
- 422 `evidence_window_too_large` when the window exceeds the row bound (`PLATFORM_EVIDENCE_MAX_ROWS`, default 500,000). The route refuses rather than aggregating a truncated window; narrow `days` or set `tenantId`.
- 503 `temporarily_unavailable` when the web event store is unconfigured or unreadable.

**Data source.** admin-svc reads apps/web's `web_learner_events` and `learning_cohort_keys` read-only, over the same `WEB_DATABASE_URL` handle that Focus Ops already uses (`lib/web-learner-evidence.ts`). The join to cohort keys happens in SQL, so learner ids never enter the service.

**Drift guard.** The model is a port of apps/web's `learningModels.ts` and `evidenceDashboard.ts` (`services/admin-svc/src/lib/learning-evidence.ts`). `tests/platform-learning-evidence.test.ts` runs both implementations over identical rows, across several windows and cohort filters, and asserts the models and view models are deep-equal. If web changes its model, that test fails.

**Web `/admin/evidence`: my recommendation is to remove it.** The district console cannot be limited to platform staff, because platform roles are refused by the enterprise wall and come in only through impersonation as a customer role. Once the PA page reads B1, delete both `apps/web/src/app/admin/evidence` and `GET /api/evidence`. When they go, the parity test above must switch to a fixed golden output, because its web side would no longer exist. I can make that change when you remove them.

Server-produced 200 (`?tenantId=tenant-b&days=7`; `scorecard.gates`, `metrics` and `accessibility.unsatisfied` trimmed to their first entries):

```json
{
  "release": {
    "gitSha": null,
    "buildNumber": null
  },
  "generatedAt": "2026-11-02T03:33:21.713Z",
  "sourceAsOf": "2026-11-02T03:33:21.657Z",
  "cohortFilter": null,
  "scorecard": {
    "overall": "insufficient-data",
    "verdict": "insufficient-data",
    "openSev0": 0,
    "openSev1": 0,
    "gates": [
      {
        "gate": "G1",
        "status": "insufficient-data",
        "metricIds": [
          "M1",
          "M2",
          "M3",
          "M4",
          "M5",
          "M6",
          "M7",
          "M8",
          "M11"
        ]
      },
      {
        "gate": "G2",
        "status": "insufficient-data",
        "metricIds": []
      }
    ]
  },
  "metrics": [
    {
      "id": "M1",
      "title": "Activation",
      "gate": "G1",
      "authority": "adult_funnel",
      "status": "insufficient-data",
      "value": null,
      "definition": {
        "numerator": "sessions reaching activation_completed",
        "denominator": "app_opened sessions that reach welcome_viewed",
        "exclusions": [
          "internal/test builds",
          "restore flows"
        ],
        "threshold": "≥55% activation",
        "owner": "Growth PM",
        "correctiveAction": "funnel-step drill; fix the worst step; re-measure 2 weeks",
        "evidenceChannelSplit": false,
        "minEvidenceWeeks": 4
      },
      "weakestCell": null,
      "note": "insufficient data: needs >= 4 weeks (have 1)"
    }
  ],
  "accessibility": {
    "sha": "unknown",
    "requiredCombos": 36,
    "satisfiedCombos": 0,
    "complete": false,
    "unsatisfied": [
      {
        "config": "voiceover",
        "surface": "s2_learner_home",
        "status": "untested"
      },
      {
        "config": "voiceover",
        "surface": "s3_lesson_shell",
        "status": "untested"
      }
    ]
  },
  "dataQuality": {
    "totalEvents": 1,
    "excludedIncompleteCohort": 1,
    "weeksObserved": 1,
    "sampleSizeWarning": true
  },
  "awaitingServerOutcomes": [
    "M2",
    "M5",
    "M15",
    "M16",
    "M17",
    "M18",
    "M20"
  ],
  "provenance": {
    "source": "learner-analytics (pseudonymous, first-party)",
    "kAnonymity": 10,
    "retentionDays": 180,
    "note": "Aggregates only; cells below k are suppressed at the query layer; server-confirmed outcomes remain authoritative."
  }
}
```

503 (event store unreadable):

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

## B2 — `GET /admin/receipts`

**Auth.** The route sits behind the enterprise namespace wall. Its roles are DISTRICT_ADMIN, SCHOOL_ADMIN and SPED_LEAD (the existing receipt allowlist). The tenant comes from the session.
- **District roles** see the whole district. They can narrow it with the optional `?schoolId=`, which is resolved through the shared school-scope resolver.
- **SCHOOL_ADMIN and SPED_LEAD** see only the campus the resolver proves they are assigned to. That is the token's primary school, or `?schoolId=` when they hold several. A sibling campus is refused with `403 school_not_assigned`. In a single-campus tenant (`B2B_SCHOOL`), the tenant is the campus, so its whole receipt set is in scope, the same rule every other school-scoped route applies.

**Query.**
- `cursor`
- `limit`: 1–100, default 25
- `status`: `ok|partial|blocked|error`
- `kind`: the action key
- `actorId`
- `from` / `to`: ISO, with `from` inclusive and `to` exclusive
- `schoolId`: an additive narrowing filter

Invalid values return 422 with the codes `invalid_limit`, `invalid_cursor`, `invalid_status`, `invalid_from`, `invalid_to` and `invalid_range`.

**Response.** `{ items, nextCursor|null, readAt }`, newest first. The keyset is `(created_at, operation_id)`, compared at millisecond precision, so pages never skip or repeat rows. Item fields, and where they differ from the handoff:
- `kind` is the receipt's `actionKey`.
- `status` is the receipt `result` (`ok|partial|blocked|error`). Delivery truth is separate: **additive** `deliveryStatus` (`none|queued|delivering|delivered|partial|failed`) is recomputed live from the outbox, exactly as the single read does. `status: "ok"` with `deliveryStatus: "queued"` means committed but not yet delivered; the UI must not render it as finished.
- `actor.displayName` comes from `users.name`, then the user's email, then the stored receipt label when that is a real label. It is **null** when nothing real resolves, and is never an id. The UI shows its localized placeholder for null.
- **Additive** `impersonator: { id, displayName } | null`. Receipts must always show the operator behind an impersonated action.
- `scope` is `{ schoolId }` for campus operations and `{}` for district-level ones.
- `completedAt` is set only when the operation is finished. With no deliveries it is the commit time; when every delivery has landed it is the last delivery time. It is `null` while deliveries are queued or in flight, and also when they are partial or failed (`retryable` then says whether a retry can act).

**Errors.**
- 401 when unauthenticated.
- 403 `receipt_access_forbidden`, `tenant_claim_required`, `school_not_assigned`, `school_not_in_tenant`, `assignment_revoked`, or `enterprise.forbidden` (a non-admin role at the namespace wall). Each body now carries both `error` and `code`.
- 400 `school_not_selected` for a school role with no primary school and no `schoolId`.
- 422 for validation errors.
- 503 `temporarily_unavailable`.

The query lives in `packages/db` as `listAdminOperationReceipts`, next to the single-receipt read.

**Pre-existing gap, flagged and not changed here.** `GET /admin/receipts/:operationId` is tenant-pinned but not campus-pinned, so a SCHOOL_ADMIN can open a sibling campus's receipt by id. The new list never exposes those ids. Whether the single read should apply the same campus rule is a policy call; tell me and I will make it.

Server-produced 200 (district admin; items trimmed to this run's fixtures):

```json
{
  "items": [
    {
      "operationId": "b2-c75dd8e4-05",
      "kind": "school.classroom.create",
      "status": "ok",
      "actor": {
        "id": "b2b30000-3333-4000-8000-0000000000c3",
        "displayName": null
      },
      "impersonator": null,
      "scope": {
        "schoolId": "b2b30000-2222-4000-8000-0000000000b1"
      },
      "createdAt": "2026-11-02T02:38:12.591Z",
      "completedAt": "2026-11-02T02:38:12.591Z",
      "retryable": false,
      "deliveryStatus": "none"
    },
    {
      "operationId": "b2-c75dd8e4-04",
      "kind": "school.classroom.create",
      "status": "error",
      "actor": {
        "id": "b2b30000-3333-4000-8000-0000000000c1",
        "displayName": "Dana District"
      },
      "impersonator": null,
      "scope": {},
      "createdAt": "2026-11-02T02:37:12.591Z",
      "completedAt": "2026-11-02T02:37:12.591Z",
      "retryable": false,
      "deliveryStatus": "none"
    },
    {
      "operationId": "b2-c75dd8e4-03",
      "kind": "school.staff.invite",
      "status": "ok",
      "actor": {
        "id": "b2b30000-3333-4000-8000-0000000000c1",
        "displayName": "Dana District"
      },
      "impersonator": null,
      "scope": {
        "schoolId": "b2b30000-2222-4000-8000-0000000000b2"
      },
      "createdAt": "2026-11-02T02:36:12.591Z",
      "completedAt": "2026-11-02T02:36:12.591Z",
      "retryable": false,
      "deliveryStatus": "none"
    },
    {
      "operationId": "b2-c75dd8e4-02",
      "kind": "school.classroom.create",
      "status": "partial",
      "actor": {
        "id": "b2b30000-3333-4000-8000-0000000000c2",
        "displayName": "Sam School"
      },
      "impersonator": null,
      "scope": {
        "schoolId": "b2b30000-2222-4000-8000-0000000000b1"
      },
      "createdAt": "2026-11-02T02:35:12.591Z",
      "completedAt": null,
      "retryable": false,
      "deliveryStatus": "queued"
    },
    {
      "operationId": "b2-c75dd8e4-01",
      "kind": "school.classroom.create",
      "status": "ok",
      "actor": {
        "id": "b2b30000-3333-4000-8000-0000000000c2",
        "displayName": "Sam School"
      },
      "impersonator": null,
      "scope": {
        "schoolId": "b2b30000-2222-4000-8000-0000000000b1"
      },
      "createdAt": "2026-11-02T02:34:12.591Z",
      "completedAt": "2026-11-02T02:39:12.591Z",
      "retryable": false,
      "deliveryStatus": "delivered"
    }
  ],
  "nextCursor": null,
  "readAt": "2026-11-02T03:34:12.934Z"
}
```

403 (school admin asking for a campus it is not assigned to):

```json
{
  "error": "school_not_assigned",
  "code": "school_not_assigned",
  "message": "You are not assigned to this school."
}
```

## B3 — `GET /api/family/teacher/today`

**Auth.** The route accepts TEACHER and THERAPIST sessions. Any other role gets `403 {"code":"teacher_today.role_forbidden"}`, and anonymous requests get 401. Scope is the canonical, tombstone-aware care-team decision (`listCareTeamLearnerIds`). A learner whose link was revoked or suspended, or whose grant expired, contributes nothing, and the test covers a revoked learner. Optional `limit` is 1–50, default 20; other values return 422 `invalid_limit`. Responses are sent with `cache-control: private, no-store`.

**Sources, all stored facts.**

| kind | Source | Roles |
|---|---|---|
| `iep_task` | `sped_tasks` assigned to the viewer, `open`/`in_progress`; learner must be in the viewer's IEP-goals scope (or the task has no learner) | teacher, therapist |
| `review` | ungraded submissions on the teacher's own quizzes (the role-task feed's `grading_due` rule) + pending `domain_response_reviews` for learners in progress scope | teacher |
| `session` | `therapy_sessions` on the caseload starting in `[now, now + 60 min)` | therapist |
| `assignment_due` | the teacher's own active, non-withdrawn `teacher_lesson_assignments` due in `[now, now + 24 h)` | teacher |

`coverage` (additive) lists every kind with its verdict, `available` or `no_producer` plus a reason. Kinds with no source for a role are named, never presented as "nothing to do":
- **Teacher `session`:** no class schedule stores start times.
- **Therapist `review`:** the web app has no therapist review queue.
- **Therapist `assignment_due`:** therapists author no lesson assignments.

**Ranking.** Items come most urgent first, in four tiers. `ranking.tiers` in the response states the same order, so the UI can say why an item is first:
1. `iep_task_overdue`: an open IEP task whose `dueAt` is in the past. The most overdue comes first.
2. `review_past_sla`: a review waiting longer than `ranking.reviewSlaHours` (48). The oldest comes first.
3. `session_starting_soon`: a session starting within 60 minutes. The soonest comes first.
4. The rest: `iep_task_open` (due later, or undated, which sort last), `review_waiting` (inside 48 h) and `assignment_due_soon`. This tier is ordered by time: due time, or the time a review started waiting.

Ties break on kind, then id. **No review deadline is stored anywhere,** so a review's `dueAt` is `null`. The 48-hour SLA is a ranking threshold this route declares, not a deadline it invents. If product wants a different number, it is one constant (`REVIEW_SLA_HOURS`).

**Item shape.** `{ kind, id, learnerId?, title: { key, params }, dueAt|null, reasonKey, target: { route, params }, tier }`.
- `target.route` is an apps/web route pattern. Params named by a `[segment]` fill the path; the rest are query parameters.
- `title.params.learnerName` is the learner's display name resolved server-side, or null. It is never an id.
- Additive top-level fields: `role`, `coverage`, `truncated` (more ranked items existed than `limit` returned) and `ranking`.

**Failure.** If any source cannot be read, the whole read fails with `503 {"code":"temporarily_unavailable","source":"<kind>"}`. A queue missing its most urgent source would choose the wrong primary action, so the UI should fall back to "Open students".

Server-produced 200 (teacher):

```json
{
  "items": [
    {
      "kind": "iep_task",
      "id": "0a515281-9131-4246-a8cc-fad928724c8d",
      "learnerId": "c84ffe93-bef2-4031-878d-ae62bed619a7",
      "title": {
        "key": "today.iepTask",
        "params": {
          "title": "Progress report",
          "taskKind": "progress_report",
          "learnerName": "Ada Learner"
        }
      },
      "dueAt": "2026-11-02T01:34:45.319Z",
      "reasonKey": "iep_task_overdue",
      "target": {
        "route": "/learners/[learnerId]/iep",
        "params": {
          "learnerId": "c84ffe93-bef2-4031-878d-ae62bed619a7"
        }
      },
      "tier": 0
    },
    {
      "kind": "review",
      "id": "quiz_submission:67195f05-2d16-4eea-aaa0-ba1b56f13d0e",
      "learnerId": "c84ffe93-bef2-4031-878d-ae62bed619a7",
      "title": {
        "key": "today.review.quizSubmission",
        "params": {
          "quiz": "Fractions",
          "learnerName": "Ada Learner",
          "waitingSince": "2026-10-30T03:34:45.319Z"
        }
      },
      "dueAt": null,
      "reasonKey": "review_past_sla",
      "target": {
        "route": "/teacher/quizzes/[id]/submissions/[submissionId]",
        "params": {
          "id": "a9f16e59-b3e4-41cd-8068-dc696e4a3175",
          "submissionId": "67195f05-2d16-4eea-aaa0-ba1b56f13d0e"
        }
      },
      "tier": 1
    },
    {
      "kind": "review",
      "id": "domain_review:cc996821-1ce9-482a-9a16-be5e29608335",
      "learnerId": "c84ffe93-bef2-4031-878d-ae62bed619a7",
      "title": {
        "key": "today.review.domainResponse",
        "params": {
          "learnerName": "Ada Learner",
          "waitingSince": "2026-11-02T02:34:45.319Z"
        }
      },
      "dueAt": null,
      "reasonKey": "review_waiting",
      "target": {
        "route": "/teacher/review-queue",
        "params": {
          "learner": "c84ffe93-bef2-4031-878d-ae62bed619a7"
        }
      },
      "tier": 3
    },
    {
      "kind": "assignment_due",
      "id": "0ed25211-1145-408b-9b92-cab7077dcb64",
      "title": {
        "key": "today.assignmentDue",
        "params": {
          "title": "Reading",
          "subject": "ela"
        }
      },
      "dueAt": "2026-11-02T05:34:45.319Z",
      "reasonKey": "assignment_due_soon",
      "target": {
        "route": "/teacher/assignments",
        "params": {
          "assignment": "0ed25211-1145-408b-9b92-cab7077dcb64"
        }
      },
      "tier": 3
    },
    {
      "kind": "iep_task",
      "id": "dd33a9f3-d93a-45d4-8228-15d2a2a9a162",
      "learnerId": "c84ffe93-bef2-4031-878d-ae62bed619a7",
      "title": {
        "key": "today.iepTask",
        "params": {
          "title": "Meeting prep",
          "taskKind": "meeting_prep",
          "learnerName": "Ada Learner"
        }
      },
      "dueAt": "2026-11-05T03:34:45.319Z",
      "reasonKey": "iep_task_open",
      "target": {
        "route": "/learners/[learnerId]/iep",
        "params": {
          "learnerId": "c84ffe93-bef2-4031-878d-ae62bed619a7"
        }
      },
      "tier": 3
    }
  ],
  "readAt": "2026-11-02T03:34:45.394Z",
  "role": "teacher",
  "coverage": [
    {
      "kind": "review",
      "verdict": "available"
    },
    {
      "kind": "session",
      "verdict": "no_producer",
      "reason": "no class-schedule source carries start times, so 'starting soon' cannot be derived for a teacher"
    },
    {
      "kind": "iep_task",
      "verdict": "available"
    },
    {
      "kind": "assignment_due",
      "verdict": "available"
    }
  ],
  "truncated": false,
  "ranking": {
    "order": [
      "iep_task_overdue",
      "review_past_sla",
      "session_starting_soon",
      "iep_task_open",
      "review_waiting",
      "assignment_due_soon"
    ],
    "reviewSlaHours": 48,
    "sessionSoonMinutes": 60,
    "assignmentDueWindowHours": 24
  }
}
```

503 (a source unreadable):

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "source": "review",
  "retryable": true
}
```

## B4 — school attendance exceptions: not built

I did not build this route. No data could back it honestly:
- No table records school attendance: nothing stores present, absent or tardy, or explained versus unexplained absences.
- The `attendance-proxy` report (`services/reports-svc/src/registry/school.reports.ts`) is a proxy. It is the share of weekdays each active learner had in-app activity over 30 days, computed in engagement-svc.
- No class schedule exists, so "classes not taken" has nothing to compare against.

So `absentUnexplained`, `lateCount` and `classesNotTaken` would have to be invented. The handoff already allows the fallback: ship roster and attention items as the school-admin primary action. This route needs an attendance source first, either SIS attendance sync or a teacher-taken register.

## §3 verification ask (caregiver typed 403)

**Verified, and the gaps it found are fixed.** `services/family-svc/test/caregiver-typed-denials.test.ts` registers every family-svc route module and discovers every GET whose path carries `:learnerId`; there are currently 68. It calls each one as four caregivers:
- a caregiver with no relationship;
- one whose legacy `learner_caregivers` link was revoked;
- one whose canonical `learner_access_grants` caregiver grant was revoked;
- an accepted caregiver, as the positive control.

The three ungranted caregivers must get a 4xx carrying a machine code on every route: a top-level `code`, or the structured `{ error: { code } }` envelope the voice routes use. They must never get a 2xx (empty or not) or a 5xx. Two routes are exempt, and the test pins what each must answer instead:
- `/api/access/learner/:learnerId/effective` answers `200 {"grants":[]}`. It is the caller's own permission resolution and discloses no learner data.
- `/internal/learners/:learnerId/guardians` is a service-only route.

Holiday-plan routes are tested past their feature flag, so the access decision is exercised rather than the kill switch.

**What the probe found before the fix.**
- No route returned a 500, and no route returned an empty success to an ungranted caregiver.
- About 30 learner-scoped reads denied with only a message (`"Forbidden"`, `"Access denied"`, `"Not authorized for this learner"`, and others). The fix adds `code` and keeps every `error` string unchanged:
  - `parent_owner_required` on every check that admits only the owning parent or guardian (45 sites across 15 route files, including writes behind the same check);
  - `compliance_role_required` on compliance disclosures;
  - `learner_not_found` on the deliberate 404s of `/education-context` (absent and foreign answer identically, by design) and `/data-export`;
  - `plan_not_found` on the holiday-plan 404s, which an authorized caregiver could hit.
- tutor-svc homework (`/api/tutors/homework/learner/:learnerId`, read by the caregiver assignments page) denied untyped. It now sends `code: "learner_access_denied"` at all 10 sites of that check.
- comms-svc `/api/comms/threads` is fine as it is. It lists only threads the caller takes part in, so an empty list is a true "no threads", not a hidden denial.

The test fails against the old route code and passes against the new.

**Policy questions this raised, not changed:**
1. Several parent-shell reads admit only the owning parent, so a caregiver **with** an accepted grant is also refused (now with a typed `parent_owner_required`). These are calendar, tutors, IEP goals/documents/report/DAPE, interests, learner settings, milestones, streaks, what's-working, language profile, transition and team. If caregivers are merged into the parent shell, decide which of these should honour grant scope. `/learners/:id/calendar` is the clearest candidate: `/sessions`, which a granted caregiver can read, serves the same session rows.
2. tutor-svc homework admits only the parent and the learner, so the caregiver assignments page cannot load homework even with a grant.
3. Frontend, outside my ownership: `apps/web/src/lib/api/index.ts` wraps `listSessions` and `listCalendarEvents` in `degradeSetupToEmpty`. Depending on that helper, a typed 403 may reach the UI as an empty list.

## Addendum C1–C9

Response to `docs/redesign/backend-handoff-addendum.md`. The work was done in five workstreams and merged here. Each workstream doc holds the published shapes, one server-produced success payload and one typed error per changed route, and its own "not done" list:

| Doc | Covers |
|---|---|
| [`addendum/ws1-platform-mutations.md`](addendum/ws1-platform-mutations.md) | C2, C3, C4 for platform config, collaboration limits, email retry, export create, provider registry, settings reads |
| [`addendum/ws2-admin-console-reads.md`](addendum/ws2-admin-console-reads.md) | C6 rows served by admin-svc |
| [`addendum/ws3-cross-service-reads.md`](addendum/ws3-cross-service-reads.md) | C6 rows served by identity-svc, integration-svc, data-governance-svc, status-page-svc, tutor-svc and admin-svc support; C9 |
| [`addendum/ws4-district-school.md`](addendum/ws4-district-school.md) | C1, C2, C3, C5, C7 for district and school admin |
| [`addendum/ws5-mobile.md`](addendum/ws5-mobile.md) | C1 mobile bullets and C8 |

Where this section and a workstream doc disagree, this section wins: it records the changes made while merging.

### The receipt every mutation returns

All receipts come from one function, `toOperationReceiptWire` in `@aivo/admin-contracts` (re-exported by `@aivo/db`). Two workstreams had each written their own with different fields; they were merged into one superset. Mutations return it as an additive `receipt` field next to their existing body:

```ts
{
  operationId: string;
  actionKey: string;
  actor: { id: string; displayName: string | null };        // never an id; null when no real name resolves
  impersonator: { id: string; displayName: string | null } | null;
  at: string;
  result: "ok" | "partial" | "blocked" | "error";
  auditStatus: "pending" | "confirmed" | "delayed" | "failed";
  auditRef: string | null;
  reason: string | null;
  reference: string | null;
  deliveryStatus: "none" | "queued" | "delivering" | "delivered" | "partial" | "failed";
  resource: { type: string; id: string };
  scope: { schoolId?: string };
  receiptPath: string | null;                                // /admin/receipts/:id (customer) or /api/admin-svc/platform/receipts/:id (platform)
}
```

`deliveryStatus` is derived from the receipt's delivery counts with the same rule as B2's list, so a committed but undelivered operation never reads as delivered.

### Status per item

| Item | Status | Where |
|---|---|---|
| **C1** district lists, invitation counts, school staff `pendingInvites`, `channelConfigured` | Done. Every touched list already returned an object, so the state fields are additive; no `?contract=v2` was needed. A failed read is 503. | WS4 |
| **C1** mobile reads (BrainInsights, teacher calendar, learner levels, support requests, portfolio, project templates) | Done. Learner levels' `reason` is behind `?contract=v2`, because an existing test freezes the legacy envelope. | WS5 |
| **C2** platform config, collaboration limits, email retry, export create, provider registry | Done. | WS1 |
| **C2** district/school staff, invitations, curriculum policy (+ `version`, `operationId`, optional `expectedVersion`), school notification settings | Done. | WS4 |
| **C2** quote issue/authorize | **Not built: there is no deals/quotes/orders backend** in any service. The platform-admin client targets a contract (`docs/commercial/frontend-consumer-contract.md` §C) that admin-svc never shipped. | — |
| **C3** provider registry create/publish, collaboration limits PUT | Done (server step-up). | WS1 |
| **C3** school-admin staff revoke | Done: new scope `access:revoke` (operation key `staff.access.revoke`) on staff deactivate, school invite revoke and the legacy `DELETE /api/district/staff/:id`. | WS4 |
| **C3** school-admin learner-access revoke | **Nothing to gate.** The only learner-access revoke route, family-svc `POST /api/access/grants/:id/revoke`, admits only the issuing parent; no service exposes a school-admin learner-access revoke. | — |
| **C3** quote issue/authorize | Not built (no backend, as above). | — |
| **C4** settings sessions, API keys, webhooks, notification prefs, emails | Done: 503 on failure, `readAt`. `roleDisplayKey` not added: admin-svc has no profile read (the console's profile comes from the session). | WS1 |
| **C5** district/school schools, learners, staff, families, classrooms, usage, activity | Done. | WS4 |
| **C5** readiness, corrections, measurement | Not done: served by integration-svc, learning-svc and research-svc, which no workstream owned for this item. | — |
| **C6** AI costs, moderation, audit log (+ receipt link), audit verify (confirmed), compliance (+ vendor-risk and vulnerability reads), emails, leads, notifications unread count, pad waitlist, security range, deployments (+ typed launch scope, history, device signal), jobs lifecycle, item bank | Done. AI model registry mutations not built (tables owned by responsible-ai-svc and model-serving-svc). Pad waitlist `status` filter not built (status is derived after paging). | WS2 |
| **C6** impersonation history, support-view consent and revocation history, integrations drill-down, privacy jobs/requests/detail, status preview, support case detail, tutor ops outcomes/audit/typed 404 | Done. | WS3 |
| **C6** exports cursor + filters | Done (see "Exports list" below). | integrator |
| **C6** provision view-only grant | Not built. The Provision wizard makes one call (identity-svc `POST /api/admin/pilots`); there is no provisioning read to gate. Recommendation: map read-only to the existing `tenants.read`. | — |
| **C7** staff MFA/dormant/deactivate, `activeTotal`, families `total`, classroom teacher names, grade options, activity filters | Done. School classroom `capacity` omitted with reason `no_capacity_source` (no column exists). | WS4 |
| **C8** profile, therapist goals (receipted, idempotent), message send idempotency + delivery status, calendar time/duration, sessions version + conflict codes, classwork `providerConnection`, change-password codes, mission steps, engagement + trend aggregates | Done; mission minutes and silent final-note amend are partial (see WS5 doc). | WS5 |
| **C8** weekly highlights, web hand-off receipt, role-report PDF export, parent privacy consent read | Not done (no definition of a highlight; needs `apps/web`; needs a decision on the PDF renderer; consent ledger already readable in the web app's own database). | WS5 |
| **C9** provider registry, model readiness, tutor-ops fixtures | Done: guarded seed `db:seed:ops-fixtures`, refused unless `AIVO_LOCAL_FIXTURES=1`, `NODE_ENV` is development/test, no deployed-environment marker is set and the database host is local. | WS3 |

### Exports list — `GET /api/governance/exports` (and `/api/governance/org/exports`)

data-governance-svc. Additive: `jobs` is unchanged; `nextCursor`, `filters` and `readAt` are new.

- `cursor`: keyset over `(created_at, id)`, newest first, compared at millisecond precision in UTC so pages never skip or repeat rows.
- `limit`: 1–100; the default stays 100, the previous fixed page.
- `status`: one or a comma list of the **wire** statuses `queued|generating|ready|failed|expired|cancelled|awaiting-review`. `expired` includes a `ready` job whose `expiresAt` has passed and `ready` excludes it, exactly as each job's `status` is presented.
- `dataset`: exact dataset id.
- Errors: 422 `invalid_limit|invalid_cursor|invalid_status|invalid_dataset`; 503 `temporarily_unavailable` when the store cannot be read (it was an unhandled 500).

Tests: `services/data-governance-svc/src/__tests__/exports-list.test.ts` (in-memory and Postgres stores, including three rows in one millisecond).

Server-produced 200 (`?status=expired`, `jobs` trimmed to one):

```json
{
  "jobs": [
    {
      "id": "exj-4-fd2b758f8e49",
      "dataset": "platform.audit",
      "status": "expired",
      "requestedBy": "op-1",
      "requestedAt": "2026-11-01T10:00:03.000Z",
      "scopeSummary": "all tenants",
      "reason": "ops review",
      "reference": null,
      "rowCount": null,
      "sizeBytes": null,
      "checksum": null,
      "expiresAt": null,
      "errorClass": null,
      "auditRef": null,
      "downloads": []
    }
  ],
  "nextCursor": null,
  "filters": {
    "status": [
      "expired"
    ],
    "dataset": null
  },
  "readAt": "2026-11-02T12:48:59.228Z"
}
```

422 (`?status=done`):

```json
{
  "error": "validation",
  "code": "invalid_status",
  "allowed": [
    "queued",
    "generating",
    "ready",
    "failed",
    "expired",
    "cancelled",
    "awaiting-review"
  ]
}
```

503 (store unreadable):

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

### Changes clients must handle

These are not purely additive. Each is deliberate and tested.

- **Step-up now required** on collaboration-limits PUT (plus a required `reason`), provider registry create and publish, district/school staff deactivate, school invite revoke and the legacy `DELETE /api/district/staff/:id`. The current consoles do not send step-up on these calls yet, so they are refused with a typed step-up code until the frontend handles it.
- **Email retry** writes a new attempt row and marks the old one superseded; the response's `email.id` is the new row.
- **Collaboration-limit receipts are tenant-scoped**, so a district admin sees the change, with the platform operator's name, in their B2 receipt list.
- **Privacy jobs** without `tenantId` now return the permission-scoped global list (was 400); old offset cursors are refused.
- **DSAR queue** default page is 200 rows (was unbounded); unknown `status` is 422.
- **District classrooms** with a `schoolId` outside the district answer 404 `school_not_found` (was 200 with an empty list).
- **Audit failures** on the converted district/school mutations now fail the request; they used to be logged and ignored.
- **Deployments** `launchScope` is validated on write; unknown keys and wrong types are 422.
- **Malformed ids** on consent state, DSAR detail, support case detail and trace detail are a typed 404 (were untyped 500/503).
- **Shared 403 bodies in admin-svc** carry `code` (`capability_required`, `permission_required`, `platform.forbidden`); route families with their own contract code keep it.

### Migrations

`0369_collaboration_limit_change_metadata`, `0370_email_outbox_retry_lineage`, `0371_ws2_console_read_indexes`, `0372_ws2_job_run_requests`, `0373_privacy_erasure_fence_backfill_family_tables`. All additive, each with a down file; the ones that hold rows are in `down/destructive-exports.json`. The workstreams numbered theirs in separate ranges; they were renumbered to a contiguous sequence when merged.

`0373` fixes a gap that predates this branch: `care_support_evidence` (0351) and `sped_family_requests` (0368) were created without the `aivo_privacy_erasure_fence` trigger, so writes for a learner under erasure were not refused on them. `packages/db`'s launch-completion migration test was red on `main` for this reason. It mirrors `0366`, which fixed the same gap for seven earlier tables.

### Security fix made while merging

status-page-svc accepted an unsigned `x-actor-role` header as a credential in every environment, and as the fallback for a Bearer that failed verification, so anyone who could reach the service could write the public status page. The header is now honoured only under `NODE_ENV=test` (`services/status-page-svc/tests/rbac-header-role.test.ts`, which fails against the old code).

## Round 2 — after the product decisions (2026-11-02)

The product owner's decisions and the integrator's delegated decisions are in [`backend-decisions-2026-11-02.md`](backend-decisions-2026-11-02.md). Each workstream doc holds the final shapes, one server-produced success payload and one typed error per route, and what was not done:

| Doc | What it delivers |
|---|---|
| [`round2/s1-sales-workflow.md`](round2/s1-sales-workflow.md) | RT-08 sales workflow in admin-svc: lead → deal → versioned quote (issued quotes immutable) → accept → Finance authorization (a paid Stripe invoice is verified; otherwise a step-up attestation) → order → per-step idempotent fulfillment (contract, collaboration limits from the issued quote, seat pool, entitlements, deployment). New customers get their tenant created during fulfillment (separate `district:create` step-up). Expansion and renewal apply their delta once. Close-as-lost, cancel, Finance suspend/resume, expiry derived on read. |
| [`round2/s2-price-campaigns.md`](round2/s2-price-campaigns.md) | Price campaign console in billing-svc over the existing DISCOUNT coupons: draft → published → revoked, `expectedVersion`, provider sync recorded truthfully, outcomes from ledger-confirmed payments only. Checkout now enforces plan/channel eligibility and the per-customer cap. |
| [`round2/r-learner-release.md`](round2/r-learner-release.md) | School and district admins release a learner who left the district or graduated. School and district relationships and the district seat end; the parent keeps the learner, the history and their own grants, is notified and offered a household plan. Released families keep sign-in through a district suspension; released learners leave district and school aggregates and the families list. |
| [`round2/g-caregiver-grants.md`](round2/g-caregiver-grants.md) | Caregiver access follows the parent's grant: 20 parent-only family-svc reads, tutor-svc homework and integration-svc classwork decide on the canonical policy; writes stay parent-only; legacy caregiver permissions are honoured. |
| [`round2/d1-platform-fixes.md`](round2/d1-platform-fixes.md) | Bounded audit verify (range + batches), tutor-ops reads on `ai.read`, pad waitlist ISO dates, SIS connections resolve their real tenant, one revocation event per consent, authenticated project capabilities, masked IP/UA in impersonation history. |
| [`round2/d2-highlights-handoff-export.md`](round2/d2-highlights-handoff-export.md) | Weekly highlights (facts only), web hand-off mint/complete/cancel/read, role-report PDF export in reports-svc whose figures equal the screens' reads. |

### Changes made while merging

- **Step-up scopes are one per kind of action.** Price campaign publish/revoke reused `config:update`; they now require `pricing:publish`, so a billing-config grant cannot be replayed into a price change. The sales workflow uses `quote:issue`, `order:authorize` and `order:suspend`; learner release reuses `access:revoke` (operation `learner.district.release`).
- **Migrations are contiguous and ordered.** `0374_price_campaign_console`, `0375_web_handoffs`, `0376_role_report_exports`, `0377_sales_deals_quotes`, `0378_sales_orders_fulfillment`, `0379_learner_district_release`. Workstreams numbered them in separate ranges; they were renumbered so the journal has no gaps and every `when` is strictly increasing (the migrator skips a migration whose `when` is lower than the last applied one).
- **Legacy caregiver permissions:** the schema default, which no code path ever writes, counts as "not set"; any other stored value is applied exactly.

### Security fixes found while building round 2

Each is fixed on this branch with a test that fails against the old code.

- **OIDC provider minted tokens for any user** (`identity-svc` `GET /oidc/authorize`). The user id came from a plain `aivo_user_id` cookie that nothing in the platform sets, with any `client_id` and any `redirect_uri`, so a forged cookie yielded an id_token and access token for any user, delivered anywhere. The provider is now closed unless `OIDC_PROVIDER_CLIENTS` registers clients; the user must present a verified access token (impersonation refused); redirects only go to an exactly matching registered URI; a refresh token is bound to its client. `POST /oidc/rotate` let anyone rotate signing keys when `INTERNAL_SERVICE_TOKEN` was unset; it now fails closed. **Operations note:** any partner tool that relied on the provider must be registered in `OIDC_PROVIDER_CLIENTS` before deploy; none exists in the repo.
- **Tenant suspension was not enforced on most sign-in paths.** Password login without MFA, refresh, learner PIN, Google, SAML/OIDC SSO, invite accept/join, impersonation and LMS launches never checked it. One shared decision now gates every session door with `403 tenant_suspended`; released families stay exempt in their home tenant ([`round2/r2-suspension-enforcement.md`](round2/r2-suspension-enforcement.md)). Already-issued access tokens stay valid until expiry (15 minutes adult, 2 hours learner).
- **Google sign-in ignored deactivated accounts** (and linked the Google id first); it now refuses with `account_deactivated`. **OIDC SSO** gave a stored platform identity a customer session; it now refuses with `platform_surface_required`, as SAML does (that branch has no end-to-end test: the callback needs a signed IdP response).
- **status-page-svc** accepted an unsigned `x-actor-role` header (see the addendum section above).
- **Price-campaign step-up** reused `config:update`; it now has its own `pricing:publish` scope.
- **Role-report runs** were readable by any school admin of the tenant; only the requester can read them now (round-2 D2).

### What the frontend must change

- **Step-up and `Idempotency-Key`** on: quote issue, order authorize, order suspend/resume, new-customer fulfillment (`district:create`), price campaign publish/revoke (`pricing:publish`), learner release (`access:revoke`). Until then those calls are refused with a typed step-up code.
- **Allowlist entries** for the new routes listed in each round-2 doc (sales accept/authorize/fulfillment/close/cancel/suspend/resume/deal read; campaign detail; learner release; weekly highlights; hand-off routes; role-report export).
- **Marketing** holds the price-campaign read/draft capabilities, but the console page is gated by the coupons console, which Marketing cannot open.
- **Web hand-off:** the web pages read `?handoff=` and call `complete`; mobile mints, polls, and accepts `&handoff=` in its route allowlist.
- **`learner_released`** is a new typed 403 on school and district reads of a released learner.
- **`tenant_suspended`** now comes from every sign-in path (password, refresh, PIN, SSO, Google); web shows it as a generic failure today and should show the suspended-workspace card.

## Files

- admin-svc:
  - `src/routes/platform-learning-evidence.ts`, `src/lib/learning-evidence.ts`, `src/lib/web-learner-evidence.ts` (B1)
  - `src/routes/receipts.ts`, `src/routes/schemas.ts` (B2)
  - `src/lib/namespace-guards.ts`: additive `code` on both namespace 403s
  - `src/index.ts`: registration
  - `package.json`: adds `@aivo/learning-analytics` and `@aivo/accessibility-evidence`
- packages/db: `src/admin-operations.ts` (`listAdminOperationReceipts`)
- family-svc: `src/lib/teacher-today.ts`, `src/routes/teacher.ts`, `src/routes/schemas.ts` (B3)
- §3 typed denials: 15 family-svc route files; `services/tutor-svc/src/routes/{homework,curriculum}.ts`
- OpenAPI: `packages/api-client/{scripts/dump-openapi.mjs,package.json,openapi/*,src/*}`; `services/admin-svc/src/routes/{school-deployments,schemas}.ts` (unique operationIds)
- Tests:
  - `services/family-svc/test/caregiver-typed-denials.test.ts`
  - `services/tutor-svc/tests/homework-support-access-audit.test.ts` (typed-403 case)
  - `services/admin-svc/tests/platform-learning-evidence.test.ts`
  - `services/admin-svc/tests/receipt-list.test.ts`
  - `services/family-svc/test/teacher-today.test.ts`

**OpenAPI (`packages/api-client`).** I regenerated the specs and types from the running route code.
- **Onboarding:** admin-svc and tutor-svc were added to `scripts/dump-openapi.mjs`. Their committed documents had been one-off snapshots that no command reproduced, which is why B1 and B2 were missing from them.
- **Scripts:** `api:generate` and `api:check` now cover all five services.
- **No paths lost:** every new document is a strict superset of the old one. The counts went from 98 to 215 (admin), 48 to 83 (tutor), 267 to 271 (family) and 255 to 263 (identity). iep-svc is unchanged.
- **Reproducible:** a second dump is byte-identical.
- **Bug fixed:** generating admin-svc exposed duplicate `operationId`s. `patchSchoolDeployment` was shared with `refresh-signals`, and `postSchoolDeploymentMilestone` with all three milestone actions. That made the generated client fail to compile. Each route now has its own id: `postSchoolDeploymentRefreshSignals` and `postSchoolDeploymentMilestone{Attest,Block,Unblock}`.
- **Checks:** api-client compiles and its 16 tests pass. `api:check` still is not in CI.
