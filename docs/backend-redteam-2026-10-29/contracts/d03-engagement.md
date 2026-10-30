# D03 engagement and factual summaries

Status: frontend consumption contract. Existing APIs are marked **real**; proposed endpoints are not implemented by this change.

## Real contracts consumed

### District engagement report

`GET /api/internal/reports/engagement?tenantId=<tenant>` on engagement-svc is an internal service read. The web-owned `GET /api/district/analytics/engagement-report` authenticates a district oversight actor with `progress:read`, derives `tenantId` only from that actor, and calls the internal route with `Authorization: Bearer $INTERNAL_SERVICE_TOKEN` and `ENGAGEMENT_SVC_URL`. The strict response is:

```json
{
  "tenantId": "string",
  "dau": 0,
  "wau": 0,
  "mau": 0,
  "xpDau": 0,
  "xpWau": 0,
  "xpMau": 0,
  "enrolledLearners": null,
  "cohortReturn30dPct": null,
  "learningMinutes": 0,
  "learningMinutesBasis": "server-defined basis",
  "attendanceProxyPct": 0
}
```

The web read is audited as `view_district_analytics`. Upstream authorization, availability, invalid JSON, schema mismatch, or tenant mismatch becomes a typed unavailable response; missing service URL or token is `503 engagement_report_unconfigured`. Activity DAU/WAU/MAU are distinct from reward-only XP counts. Null enrolled/cohort values render as “Unknown”; learning minutes retain the server-provided basis and are not called active time; attendance is labeled “Attendance (proxy)”.

### Lesson-shell pause, resume, break, and completion

- Pause-for-return uses the existing lesson-shell pause route. Only its accepted server response and `resumableUntil` establish a return point. Resume/prepare step indices come from the server response.
- Break transitions continue through the existing `POST /api/learning/lesson-shell/:sessionId/event` route with the existing `break_started` and `break_ended` vocabulary. Lifecycle event names are not valid on this route.
- Completion continues through the existing lesson-shell completion request and idempotency key. Rewards remain server-response-only.

## Proposed lifecycle event v1 (backend unavailable)

`POST /api/learning/lesson-shell/:sessionId/engagement-events`

- Authentication: learner session; backend must enforce `requireLearnerAccess` for writes. Tenant, learner, and session scope are derived/authorized server-side.
- Headers: `Idempotency-Key: <batchId>`. Replays with the same key within the 24-hour replay window return the same results. Event-level `clientEventId` is stable and unique within the persisted session-run.
- Version and size: `contractVersion: "lesson-engagement-events.v1"`; at most 50 events per request.
- Batch body:

```json
{
  "contractVersion": "lesson-engagement-events.v1",
  "runId": "<persisted UUID>",
  "events": [{
    "clientEventId": "<runId>:<seq>",
    "seq": 0,
    "type": "app_backgrounded",
    "occurredAt": "2026-10-29T12:00:00.000Z",
    "stepId": "optional",
    "planVersion": "optional string or null",
    "contentVersion": "optional string or null"
  }]
}
```

Types: `app_backgrounded`, `app_foregrounded`, `visibility_hidden`, `visibility_visible`, `meaningful_interaction`, `response_opportunity_presented`, `engagement_paused`, and `engagement_resumed`. `reason` is one of `background|hidden|idle|break|exit` and is permitted only on pause/resume. `interaction` is one of `answer_submitted|support_used|stage_input|navigation` and is permitted only for `meaningful_interaction`. Client payloads never include durations, active minutes, affect/emotion, response content, or answers.

- Success: HTTP 200 and strict JSON `{contractVersion:"lesson-engagement-events.v1",results:[{clientEventId,status:"recorded"|"duplicate"|"rejected",code?}]}`.
- Denials: 401 unauthenticated, 403 learner access denied, 404 session not found, 409 `not_a_lesson_shell_session` or `session_closed`, and 422 invalid event (per-event rejection).
- A missing route (404/405/501) is `unavailable` to clients, not a confirmation. Network/uncertain responses keep the exact persisted body and idempotency key. Only recorded/duplicate results are confirmed; rejected events are removed and counted.
- At the outbox cap, only the oldest unbatched events may be evicted; if every pending event is frozen in a batch, a new enqueue is refused with `failed` status and `droppedCount` incremented.
- No step-up is required for the learner write; impersonated and operator principals are refused.

## Proposed operator cohort outcomes v1 (backend unavailable)

`GET /api/engagement/operator/cohort-outcomes?windowDays=30`, tenant from the authenticated operator token only; never accept tenant from query/body. Require district-admin read access; no step-up for reads; deny impersonation. Proposed version: `engagement-cohort-outcomes.v1`.

```json
{
  "contractVersion": "engagement-cohort-outcomes.v1",
  "tenantId": "string",
  "asOf": "2026-10-29T12:00:00.000Z",
  "windowDays": 30,
  "cohortSize": null,
  "abandonment": {
    "startedRuns": 0,
    "abandonedRuns": 0,
    "abandonmentPct": null,
    "basis": "server-defined basis"
  },
  "interventions": { "status": "not_measured" }
}
```

`abandonment` may instead be `{status:"not_measured"}`. `interventions` may be `not_measured` or `{reviewed,outcomes:[{interventionType,delivered,returnedWithin7d,returnPct}],basis}`. Missing dependencies and 401/403/404/501 render “Abandonment and intervention outcomes aren't available yet”; they never render an empty/green success state. Client reads use `viaService("engagement", …)` and scope responses to the current operator/tenant.

**BFF allowlist additions required before enabling this proposed endpoint:**

- `engagement: GET /api/engagement/operator/cohort-outcomes`
- `learning: POST /api/learning/lesson-shell/:param/engagement-events`

The allowlist is intentionally unchanged here.

## Proposed summary extensions

`SessionSummary` may later include optional `attempted: number` and `nextReview: { at: ISODate; reason?: string }`. The shared type is unchanged. Consumers validate fields at runtime and show “Attempted steps: not reported yet” and “Next review: not provided yet” when absent/invalid. `hintsUsed` remains independently reportable when scaffold details are absent; elapsed lesson time is not active learning time.

## Claude backend requirements

1. **`engagement-events` write:** enforce uniqueness per `(session, runId, clientEventId)`; derive tenant and learner from the lesson-shell session row; reject events for closed sessions with HTTP 409. If active time is computed, derive it server-side from event pairs with a server-owned idle cap and never trust client durations. Retain only minimized lifecycle facts for the documented period; do not store or accept lesson content, answers, response content, or affect data.
2. **`cohort-outcomes` read:** define abandonment on the server as started lesson-shell runs that were neither completed nor resumed within the 7-day resumable window. Keep interventions at `not_measured` until reviewed interventions from B10.3–B10.5 exist.
3. **Optional summary additions:** `SessionSummary.attempted` and `SessionSummary.nextReview` remain optional. Populate `nextReview` only from a real scheduler; do not infer or fabricate a review date.
4. **BFF allowlist for the integrator:** add `engagement: GET /api/engagement/operator/cohort-outcomes` and `learning: POST /api/learning/lesson-shell/:param/engagement-events` when the proposed routes are enabled.
5. **Web deployment configuration:** the web-owned district report route requires `INTERNAL_SERVICE_TOKEN` and `ENGAGEMENT_SVC_URL` in the web deployment environment.

Client outbox read-modify-write serialization is limited to in-process instances sharing the same store object; cross-tab browser safety is not proven.

## Source files and focused tests

- Lifecycle implementation: `apps/web/src/lib/lesson-shell/redteamD03/engagementLifecycle.ts`, `useLessonEngagementLifecycle.ts`, `useLessonSession.ts`, web `LessonShellClient.tsx`, native `TutorStage.tsx`.
- Purge paths: `apps/web/src/lib/lesson-shell/clientStoreScope.ts`, `apps/mobile/src/lib/offline.ts`.
- Operator report/panel: `apps/web/src/app/api/district/analytics/engagement-report/route.ts`, `apps/web/src/lib/api/engagement-report.ts`, `apps/web/src/components/admin/engagement/EngagementOutcomesPanel.tsx`.
- Parent read: `apps/web/src/components/parent/views/LessonShellSummaryCard.tsx`, `apps/mobile/src/screens/SessionReview.tsx`.
- Lifecycle unit coverage: `apps/web/src/lib/lesson-shell/redteamD03/engagementLifecycle.test.ts`, `useLessonEngagementLifecycle.test.tsx`, `apps/mobile/src/__tests__/components/engagement-lifecycle.test.tsx`.
- Additional focused coverage: operator report route/panel tests, factual parent summary tests, existing server-return-point tests, completion outbox replay and duplicate-completion tests, and the mobile theme refetch test.
- Remaining service-owned work: implement both proposed endpoints and their backend idempotency, authorization, retention, and audit contracts; publish OpenAPI/BFF allowlist updates under a separate backend change.
