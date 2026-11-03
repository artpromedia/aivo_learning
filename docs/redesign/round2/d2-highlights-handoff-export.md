# Round 2 / D2 — weekly highlights, web hand-off completion, role-report PDF export

Implements three rows of `docs/redesign/backend-decisions-2026-11-02.md`: "Weekly highlights definition", "Web hand-off completion" and "Role-report PDF export". These were the three C8 items `addendum/ws5-mobile.md` §"Not done, and why" left open.

Every payload below was produced by the route itself. They were captured from the test suites running against Postgres 16 on 2026-11-02 (`D2_FIXTURES=1` for family-svc, `D2_FIXTURES_FILE=<path>` for reports-svc). Ids and timestamps come from the test run. Nothing was written by hand.

| Item | Routes | Service | Status |
|---|---|---|---|
| Weekly highlights | `GET /api/family/learners/:learnerId/weekly-highlights` | family-svc | Done |
| Web hand-off | `POST /api/family/handoffs`, `POST …/:id/complete`, `POST …/:id/cancel`, `GET …/:id` | family-svc | Done (backend only; see "Not done") |
| Role-report PDF export | `POST /api/reports/role-exports`, `GET …/:jobId`, `POST …/:jobId/download-link`, `GET /api/reports/role-exports/download` | reports-svc | Done |

**Conventions on every new route.**
- Tenant, actor and role come from the verified session only. No route accepts a tenant, role or actor id from the request.
- A learner scope is decided only by the canonical learner policy in `@aivo/db` (`authorizeLearnerRead` and its policy constants). Denials are typed: `403 { error, code }`, where `code` is the policy reason, for example `policy.denied_no_grant`.
- A store or policy lookup that fails is `503 { error: "temporarily_unavailable", code, retryable: true }`. It is never an empty success.
- Mutations return the addendum's OperationReceipt wire shape from `toOperationReceiptWire`, and are written by `runAdminOperation`: the state change, its audit row and its `operation_receipts` row commit in one transaction.
- Creates require `Idempotency-Key`. The same key with the same body replays the exact original response, with the header `idempotent-replay: true`. The same key with a different body is `409 idempotency_key_reused`, and nothing is written. Keys are scoped to the actor and tenant and kept for 24 hours.

---

## 1. Weekly highlights — `GET /api/family/learners/:learnerId/weekly-highlights`

**What it returns.** Facts only, taken from recorded rows, for the viewer's current week. The response contains no sentences. Each item names its source table (`source`) and row id (`sourceId`), carries the instant the source recorded it (`at`), and has a label key (`labelKey`) with `params` for the client's i18n. Nothing is chosen, ranked or summarised: an item is listed because it happened inside the window.

**Window.** Monday 00:00 to the next Monday 00:00 (half-open) in the viewer's time zone. The zone is resolved the same way as family-svc's therapist "today" (`resolveViewerTimeZone` in `lib/therapy.ts`): the zone stored on the viewer's profile, then a valid `?tz=` hint, then UTC. The server's own zone is never used. `window.timeZoneSource` says which rule applied. Day starts come from `startOfDayInZone`, so a week that contains a DST change is 167 or 169 hours long.

**Facts.**

| Fact | Source | Rule |
|---|---|---|
| `lessonsCompleted` | `lesson_sessions` | `completed_at` falls inside the window. |
| `skillsMastered` | `adaptive_mastery_evidence` | The skill's first evidence row with outcome `mastered_independent` or `mastered_with_support` falls inside the window. A skill first mastered before the window and confirmed again inside it is not listed. `skillName` comes from `@aivo/skill-graphs`. A skill id the graphs do not contain keeps `skillName: null` and `skillNameSource: null`. |
| `streak` | `learner_streaks` | The row as recorded: `currentDays`, `longestDays`, `lastActiveDate`. |
| `goalProgress` | `goal_progress_measurements` | `occurred_at` falls inside the window. |

Each list carries `count` (all matches) and `truncated`. Items are capped at 50 per fact.

**Not measured is not zero.** A fact with no source records at all is `null`, and `notMeasured` gives the reason:
- `lessonsCompleted`: `no_lesson_records`
- `skillsMastered`: `no_mastery_evidence`
- `streak`: `no_streak_record`
- `goalProgress`: `no_goals`, or `not_permitted` (see below)

A learner who has lesson records but completed none this week gets `count: 0`.

**Access.** The read is decided by `PROGRESS_READ`, so a caregiver can read it exactly when the parent's grant carries a progress key. Goal data is a separate tier (`THERAPY_GOALS_READ`, through `authorizeLearnerReadTiers`). A reader whose grant does not cover goals gets `goalProgress: null` with reason `not_permitted`.

**Other fields.** `readAt` is when the response was built. `sourceAsOf` is the newest `at` among the returned facts, or `null` when there is none. The response is sent with `cache-control: private, no-store`.

**Errors.**
- 401: no session.
- 403 `{ error: "Access denied", code: <policy reason> }`. An unknown learner and an unrelated learner get identical answers.
- 503 `temporarily_unavailable` with `source` naming the source that failed (`authorization`, `lesson_sessions`, `adaptive_mastery_evidence`, …).

200 (viewer in America/Los_Angeles):

```json
{
  "contract": "learner-weekly-highlights.v1",
  "learnerId": "124eade3-cf8e-4307-bc91-a46654a74a63",
  "window": {
    "start": "2026-11-02T08:00:00.000Z",
    "endExclusive": "2026-11-09T08:00:00.000Z",
    "timeZone": "America/Los_Angeles",
    "timeZoneSource": "user_profile",
    "weekStartsOn": "monday"
  },
  "facts": {
    "lessonsCompleted": {
      "count": 1,
      "truncated": false,
      "items": [
        {
          "kind": "lesson_completed",
          "source": "lesson_sessions",
          "sourceId": "525d2fa1-faf9-412e-b62c-08f696a44c65",
          "at": "2026-11-02T08:21:00.000Z",
          "labelKey": "highlights.lessonCompleted",
          "params": { "subject": "math" }
        }
      ]
    },
    "skillsMastered": {
      "count": 2,
      "truncated": false,
      "items": [
        {
          "kind": "skill_mastered",
          "source": "adaptive_mastery_evidence",
          "sourceId": "12e87875-9f71-42f1-97c5-27b22379119a",
          "at": "2026-11-02T08:15:00.000Z",
          "skillId": "ccss-math.K.CC.A.1",
          "skillName": "Count to 100 by ones and tens",
          "skillNameSource": "skill_graph",
          "subjectKey": "math",
          "standardCode": null,
          "outcome": "mastered_independent",
          "labelKey": "highlights.skillMastered",
          "params": {
            "skillId": "ccss-math.K.CC.A.1",
            "skillName": "Count to 100 by ones and tens",
            "outcome": "mastered_independent"
          }
        },
        {
          "kind": "skill_mastered",
          "source": "adaptive_mastery_evidence",
          "sourceId": "c91a3770-0698-46e8-980a-253c82c122f1",
          "at": "2026-11-02T08:27:00.000Z",
          "skillId": "d2.unknown-skill",
          "skillName": null,
          "skillNameSource": null,
          "subjectKey": "math",
          "standardCode": null,
          "outcome": "mastered_with_support",
          "labelKey": "highlights.skillMastered",
          "params": { "skillId": "d2.unknown-skill", "skillName": null, "outcome": "mastered_with_support" }
        }
      ]
    },
    "streak": {
      "kind": "streak",
      "source": "learner_streaks",
      "sourceId": "02bcfc60-4c05-4341-9014-cfb067b18a02",
      "at": "2026-11-02T08:05:00.000Z",
      "currentDays": 4,
      "longestDays": 9,
      "lastActiveDate": "2026-11-01",
      "labelKey": "highlights.streak",
      "params": { "days": 4 }
    },
    "goalProgress": {
      "count": 1,
      "truncated": false,
      "items": [
        {
          "kind": "goal_progress_measured",
          "source": "goal_progress_measurements",
          "sourceId": "36912c95-deb2-4f04-acd6-672f44738444",
          "at": "2026-11-02T08:40:00.000Z",
          "goalId": "77a07f10-4dae-4b6b-965d-2cbdd2d4339d",
          "domain": "social",
          "measureKind": "frequency",
          "value": 3,
          "unit": "count",
          "direction": "increase",
          "evidenceChannel": "independent",
          "isBaseline": false,
          "labelKey": "highlights.goalProgressMeasured",
          "params": { "measureKind": "frequency", "value": 3, "unit": "count" }
        }
      ]
    }
  },
  "notMeasured": [],
  "readAt": "2026-11-02T13:44:14.830Z",
  "sourceAsOf": "2026-11-02T08:40:00.000Z"
}
```

200 (nothing recorded; viewer has no stored zone):

```json
{
  "contract": "learner-weekly-highlights.v1",
  "learnerId": "41cedac9-5005-4c4b-9e7f-1956d02e30d1",
  "window": {
    "start": "2026-11-02T00:00:00.000Z",
    "endExclusive": "2026-11-09T00:00:00.000Z",
    "timeZone": "UTC",
    "timeZoneSource": "fallback_utc",
    "weekStartsOn": "monday"
  },
  "facts": { "lessonsCompleted": null, "skillsMastered": null, "streak": null, "goalProgress": null },
  "notMeasured": [
    { "fact": "lessonsCompleted", "reason": "no_lesson_records" },
    { "fact": "skillsMastered", "reason": "no_mastery_evidence" },
    { "fact": "streak", "reason": "no_streak_record" },
    { "fact": "goalProgress", "reason": "no_goals" }
  ],
  "readAt": "2026-11-02T13:44:15.786Z",
  "sourceAsOf": null
}
```

403 (caregiver without a grant):

```json
{ "error": "Access denied", "code": "policy.denied_no_grant" }
```

503 (the mastery evidence read failed):

```json
{ "error": "temporarily_unavailable", "code": "temporarily_unavailable", "source": "adaptive_mastery_evidence", "retryable": true }
```

---

## 2. Web hand-off — `/api/family/handoffs`

**Owner.** family-svc. Every route the mobile WebHandoff screen opens is backed by family-svc on the web side: quiz grading (`/teacher/quizzes/...`), access-grant review (`/teacher/access`) and IEP input (`/therapist/iep-input/...`, through task requests). The one exception is the review queue, which is backed by learning-svc. The hand-off record therefore lives with the service that owns most of the work it points at. It is stored in a new table, `web_handoffs` (migration 0375).

**Lifecycle.**
1. The mobile app mints a hand-off and opens `handoff.webPath`, which is the target path plus `handoff=<id>`.
2. The web app finishes the task and calls `complete` with the same signed-in user.
3. The mobile app polls `GET` until `state` is no longer `pending`.

**States.** `state` is one of `pending | completed | expired | cancelled`.
- A hand-off is short-lived (30 minutes) and single-use: it leaves `pending` exactly once.
- `expired` is derived when the hand-off is read (still pending and `expiresAt` has passed). It is never stored, so no sweeper job is needed.
- `handoff.receipt` is the receipt of the transition that ended the hand-off (completion or cancellation). It is `null` while the hand-off is pending or expired.

**Binding.** A hand-off belongs to the user and tenant that minted it. Every other caller, including another user in the same tenant, gets `404 handoff_not_found`, which is the same answer as for an unknown id, so ids cannot be probed.

### `POST /api/family/handoffs` (mint, mobile)

- **Header:** `Idempotency-Key` is required.
- **Body:** `{ purpose, targetPath, learnerId? }`.
- **Purposes:**
  - `quiz_submission_review` (TEACHER): `/teacher/quizzes/<id>/submissions/<id>[?learner=<uuid>]`
  - `access_grant_review` (TEACHER): `/teacher/access?learner=<uuid>&grant=<id>` or `/teacher/access`
  - `iep_input` (THERAPIST): `/therapist/iep-input/<id>?learner=<uuid>`
  - `review_queue` (TEACHER): `/teacher/review-queue[?learner=<uuid>[&pendingOnly=1]|?pendingOnly=1]`

  These mirror the mobile `WEB_ROUTE_ALLOWLIST`. Any other path is refused.
- **Learner scope:** when the path carries `learner=`, the body's `learnerId` must name the same learner. A `learnerId` is admitted only through `LEARNER_DETAIL_READ`, so a hand-off can never name a learner the caller cannot read.
- **Errors:**
  - 400 `idempotency_key_required`
  - 422 `invalid_purpose`, `invalid_target_path`, `invalid_learner_id` or `learner_scope_mismatch`
  - 403 `handoff_purpose_forbidden` (the purpose belongs to another role), or a policy reason
  - 409 `idempotency_key_reused`
  - 503

201:

```json
{
  "handoff": {
    "contract": "web-handoff.v1",
    "id": "9bcc79e5-c83f-4d58-b738-5b7d6bbc3ab7",
    "state": "pending",
    "purpose": "quiz_submission_review",
    "targetPath": "/teacher/quizzes/quiz-1/submissions/sub-9?learner=a3b652d0-7953-47fa-be3a-dad37273d73e",
    "webPath": "/teacher/quizzes/quiz-1/submissions/sub-9?learner=a3b652d0-7953-47fa-be3a-dad37273d73e&handoff=9bcc79e5-c83f-4d58-b738-5b7d6bbc3ab7",
    "learnerId": "a3b652d0-7953-47fa-be3a-dad37273d73e",
    "createdAt": "2026-11-02T13:44:16.625Z",
    "expiresAt": "2026-11-02T14:14:16.625Z",
    "completion": null,
    "cancelledAt": null,
    "receipt": null
  },
  "receipt": {
    "operationId": "2fcd5dd6-62bf-4378-9f47-132a592c0cad",
    "actionKey": "web_handoff.create",
    "actor": { "id": "f4ff344b-25bf-43c9-a9c6-2fef363821a4", "displayName": "Tess Teacher" },
    "impersonator": null,
    "at": "2026-11-02T13:44:16.628Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "e361703e-82f9-4023-ad72-6e6c20df5bd0",
    "reason": null,
    "reference": null,
    "deliveryStatus": "none",
    "resource": { "type": "web_handoff", "id": "9bcc79e5-c83f-4d58-b738-5b7d6bbc3ab7" },
    "scope": {},
    "receiptPath": "/api/family/handoffs/9bcc79e5-c83f-4d58-b738-5b7d6bbc3ab7"
  }
}
```

422:

```json
{ "error": "validation", "code": "invalid_target_path" }
```

### `POST /api/family/handoffs/:id/complete` (web)

- **Caller:** the same principal that minted the hand-off.
- **Body:** `{ outcome: "succeeded" | "failed" | "abandoned", resultRef?: { type, id } }`.
  - `type` matches `^[a-z][a-z0-9_]{0,63}$`.
  - `id` matches `^[A-Za-z0-9_.:-]{1,128}$`.
- **Idempotency:** idempotent on the hand-off itself. The same completion again answers the original 200 (`idempotent-replay: true`). A different completion is `409 handoff_already_completed`. Concurrent completions commit exactly one: the update is conditional on `state = 'pending'` and the expiry, and a loser re-decides against the winner.
- **Errors:**
  - 422 `invalid_outcome` or `invalid_result_ref`
  - 404 `handoff_not_found`
  - 409 `handoff_already_completed`, `handoff_cancelled` or `handoff_expired`
  - 503

200:

```json
{
  "handoff": {
    "contract": "web-handoff.v1",
    "id": "9bcc79e5-c83f-4d58-b738-5b7d6bbc3ab7",
    "state": "completed",
    "purpose": "quiz_submission_review",
    "targetPath": "/teacher/quizzes/quiz-1/submissions/sub-9?learner=a3b652d0-7953-47fa-be3a-dad37273d73e",
    "webPath": "/teacher/quizzes/quiz-1/submissions/sub-9?learner=a3b652d0-7953-47fa-be3a-dad37273d73e&handoff=9bcc79e5-c83f-4d58-b738-5b7d6bbc3ab7",
    "learnerId": "a3b652d0-7953-47fa-be3a-dad37273d73e",
    "createdAt": "2026-11-02T13:44:16.625Z",
    "expiresAt": "2026-11-02T14:14:16.625Z",
    "completion": {
      "outcome": "succeeded",
      "resultRef": { "type": "quiz_submission", "id": "sub-9" },
      "completedAt": "2026-11-02T13:44:16.838Z"
    },
    "cancelledAt": null,
    "receipt": { "…": "identical to the top-level receipt below" }
  },
  "receipt": {
    "operationId": "feb285e3-2240-437c-adf2-c6bbb43feb25",
    "actionKey": "web_handoff.complete",
    "actor": { "id": "f4ff344b-25bf-43c9-a9c6-2fef363821a4", "displayName": "Tess Teacher" },
    "impersonator": null,
    "at": "2026-11-02T13:44:16.837Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "1117f170-f9ae-4f7e-be6c-462a675be934",
    "reason": null,
    "reference": null,
    "deliveryStatus": "none",
    "resource": { "type": "web_handoff", "id": "9bcc79e5-c83f-4d58-b738-5b7d6bbc3ab7" },
    "scope": {},
    "receiptPath": "/api/family/handoffs/9bcc79e5-c83f-4d58-b738-5b7d6bbc3ab7"
  }
}
```

(`handoff.receipt` is shown abbreviated here. On the wire it is the full object, equal to the top-level `receipt`.)

409 (a second, different completion):

```json
{ "error": "conflict", "code": "handoff_already_completed", "retryable": false }
```

### `POST /api/family/handoffs/:id/cancel` (mobile)

- **Caller:** the same principal that minted the hand-off.
- **Idempotency:** cancelling again answers the original 200.
- **Errors:**
  - 404 `handoff_not_found`
  - 409 `handoff_already_completed` or `handoff_expired`
  - 503

200 (`handoff.receipt` abbreviated as above):

```json
{
  "handoff": {
    "contract": "web-handoff.v1",
    "id": "672e6bc4-9d62-4d78-8093-935ede0dbc88",
    "state": "cancelled",
    "purpose": "review_queue",
    "targetPath": "/teacher/review-queue",
    "webPath": "/teacher/review-queue?handoff=672e6bc4-9d62-4d78-8093-935ede0dbc88",
    "learnerId": null,
    "createdAt": "2026-11-02T13:48:46.982Z",
    "expiresAt": "2026-11-02T14:18:46.982Z",
    "completion": null,
    "cancelledAt": "2026-11-02T13:48:47.003Z",
    "receipt": {
      "…": "identical to the top-level receipt below"
    }
  },
  "receipt": {
    "operationId": "1e15d142-6a24-430c-939d-c13d8c155b56",
    "actionKey": "web_handoff.cancel",
    "actor": {
      "id": "2bc476fe-82fe-42f8-8eee-3214d84ae698",
      "displayName": "Tess Teacher"
    },
    "impersonator": null,
    "at": "2026-11-02T13:48:47.002Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "339f58ed-119b-4edb-ad36-8a151ce82cdb",
    "reason": null,
    "reference": null,
    "deliveryStatus": "none",
    "resource": {
      "type": "web_handoff",
      "id": "672e6bc4-9d62-4d78-8093-935ede0dbc88"
    },
    "scope": {},
    "receiptPath": "/api/family/handoffs/672e6bc4-9d62-4d78-8093-935ede0dbc88"
  }
}
```

409 (cancelling after expiry):

```json
{"error": "conflict", "code": "handoff_expired", "retryable": false}
```

### `GET /api/family/handoffs/:id` (mobile poll)

`{ handoff, readAt }`. The response is sent with `cache-control: private, no-store`. Errors: 404 `handoff_not_found`, 503.

200 (after completion; `handoff.receipt` is the completion receipt above):

```json
{
  "handoff": {
    "contract": "web-handoff.v1",
    "id": "9bcc79e5-c83f-4d58-b738-5b7d6bbc3ab7",
    "state": "completed",
    "purpose": "quiz_submission_review",
    "targetPath": "/teacher/quizzes/quiz-1/submissions/sub-9?learner=a3b652d0-7953-47fa-be3a-dad37273d73e",
    "webPath": "/teacher/quizzes/quiz-1/submissions/sub-9?learner=a3b652d0-7953-47fa-be3a-dad37273d73e&handoff=9bcc79e5-c83f-4d58-b738-5b7d6bbc3ab7",
    "learnerId": "a3b652d0-7953-47fa-be3a-dad37273d73e",
    "createdAt": "2026-11-02T13:44:16.625Z",
    "expiresAt": "2026-11-02T14:14:16.625Z",
    "completion": {
      "outcome": "succeeded",
      "resultRef": { "type": "quiz_submission", "id": "sub-9" },
      "completedAt": "2026-11-02T13:44:16.838Z"
    },
    "cancelledAt": null,
    "receipt": {
      "operationId": "feb285e3-2240-437c-adf2-c6bbb43feb25",
      "actionKey": "web_handoff.complete",
      "actor": { "id": "f4ff344b-25bf-43c9-a9c6-2fef363821a4", "displayName": "Tess Teacher" },
      "impersonator": null,
      "at": "2026-11-02T13:44:16.837Z",
      "result": "ok",
      "auditStatus": "confirmed",
      "auditRef": "1117f170-f9ae-4f7e-be6c-462a675be934",
      "reason": null,
      "reference": null,
      "deliveryStatus": "none",
      "resource": { "type": "web_handoff", "id": "9bcc79e5-c83f-4d58-b738-5b7d6bbc3ab7" },
      "scope": {},
      "receiptPath": "/api/family/handoffs/9bcc79e5-c83f-4d58-b738-5b7d6bbc3ab7"
    }
  },
  "readAt": "2026-11-02T13:44:16.936Z"
}
```

404 (another user, or an unknown id):

```json
{ "error": "not_found", "code": "handoff_not_found" }
```

---

## 3. Role-report PDF export — reports-svc

**Why reports-svc, and which job mechanism.** reports-svc owns report formats (`runners/formats.ts`) and the run engine. A role export is a report run: its job record is a `report_runs` row with `report_id` `role.*`, so there is one run mechanism. Migration 0376 adds the export-job columns:
- `requested_by_role`
- `learner_id`, with the privacy erasure fence
- `operation_id`, which points to the receipt
- `error_class`
- `artifact_expires_at`
- `download_token_hash` and `download_expires_at`
- `download_count` and `last_downloaded_at`

The rendered PDF is stored in report artifact storage (`lib/report-artifact-store.ts`: S3 in production, SSE, sha256 recorded on the row). It is never stored in the row.

**Where the numbers come from.** A role report shows what the caller's own screen shows. reports-svc reads the same family-svc reads, with the caller's own session (`role-exports/family-source.ts`). family-svc's canonical policy therefore decides scope on those reads, exactly as it does for the screen. The class report's "Key figures" block is the `GET /api/family/teacher/report-kpis` answer, one line per KPI (`<label>: <value>`) in the same order. The PDF cannot carry a number the read did not return. The test parses the stored PDF and compares it with that read, line for line. The bearer is used only during the create request and is never stored.

| `kind` | Roles | family-svc reads |
|---|---|---|
| `teacher_class` | TEACHER | `GET /api/family/teacher/report-kpis`, `GET /api/family/teacher/reports` |
| `therapist_caseload` | THERAPIST | `GET /api/family/therapist/kpis`, `GET /api/family/therapist/reports` |
| `learner_reports` | PARENT, CAREGIVER, TEACHER, THERAPIST | `GET /api/family/learners/:learnerId/reports` |

`learner_reports` is also checked up front in reports-svc with `REPORTS_READ`. A caregiver can export exactly when the parent's grant carries reports.

**PDF.** The admin path (`runners/pdf.ts`) renders HTML through an optional Playwright worker. When no browser is present it returns HTML bytes, so it cannot promise a PDF. Role exports use `encodeRoleReportPdf` in `formats.ts`, which wraps a new dependency-free writer (`runners/pdf-document.ts`):
- PDF 1.4, A4, standard Helvetica fonts with WinAnsi text.
- Paginated, with a byte-accurate xref table.
- Deterministic for identical input.
- Characters WinAnsi cannot encode become `?`, and the count is recorded in the job's lineage.

**Job states.** `queued | generating | ready | failed | expired`.
1. The create commits the job (`queued`), its receipt and the idempotency snapshot in one transaction.
2. While the caller's session is in hand, the create renders inline: `generating`, then `ready` or `failed`.
3. `failed` carries `errorClass`, one of `source_denied`, `source_unavailable`, `render_failed`, `storage_unavailable` or `render_interrupted`, and `retryable`.
4. A job still `queued` or `generating` two minutes after creation is reported as `failed` / `render_interrupted`, because the session needed to finish it is gone.
5. `expired` is derived when the artifact's 7-day retention passes.

The create response is the acceptance snapshot (`status: "queued"`), so a replay returns identical bytes. The job read carries the outcome.

**Download.** This mirrors data-governance export downloads.
- The owner asks for a signed link: 32 random bytes, valid for 5 minutes. Only the token's sha256 is stored.
- The link alone authorizes `GET /api/reports/role-exports/download`. That path is exempt from the session auth hook.
- The download re-verifies the artifact checksum, increments `downloads.count` and is audited.
- Within its 5 minutes the link can be used more than once. This matches data-governance.

**Scope.** Only the requester, in the same tenant, can read, sign or download a role export. The generic `GET /api/reports/runs/:runId[/download]` routes now apply the same rule to `role.*` runs. Before this change, a school admin of the tenant could have reached them.

### `POST /api/reports/role-exports`

- **Header:** `Idempotency-Key` is required.
- **Body:** `{ kind, learnerId? }`.
- **Errors:**
  - 401 `user_session_required`: no bearer. A service credential or the dev `x-actor-*` headers cannot stand in for the user's session.
  - 403 `role_export_principal_unsupported`: the principal is not a uuid user in a uuid tenant.
  - 422 `invalid_kind`, `learner_id_required` or `learner_id_not_applicable`
  - 403 `role_report_kind_forbidden`, or a policy reason
  - 400 `idempotency_key_required`
  - 409 `idempotency_key_reused`
  - 503

202:

```json
{
  "job": {
    "contract": "role-report-export.v1",
    "id": "run_9c8e6d88-ab0c-493f-a7b7-54ae41c58fb6",
    "kind": "teacher_class",
    "title": "Class report",
    "format": "pdf",
    "status": "queued",
    "learnerId": null,
    "requestedAt": "2026-11-02T13:43:48.627Z",
    "completedAt": null,
    "expiresAt": null,
    "checksum": null,
    "errorClass": null,
    "retryable": false,
    "sources": [],
    "downloads": { "count": 0, "lastAt": null },
    "statusPath": "/api/reports/role-exports/run_9c8e6d88-ab0c-493f-a7b7-54ae41c58fb6",
    "downloadLinkPath": null
  },
  "receipt": {
    "operationId": "529f2854-51d5-4d22-b2f6-96f6f5432008",
    "actionKey": "report.role_export.create",
    "actor": { "id": "2178b7aa-d687-448e-bcdd-649f8773b08f", "displayName": "Tess Teacher" },
    "impersonator": null,
    "at": "2026-11-02T13:43:48.627Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "bc378830-384a-4cf9-8166-310ddddf3a8c",
    "reason": null,
    "reference": null,
    "deliveryStatus": "none",
    "resource": { "type": "report_export", "id": "run_9c8e6d88-ab0c-493f-a7b7-54ae41c58fb6" },
    "scope": {},
    "receiptPath": "/api/reports/role-exports/run_9c8e6d88-ab0c-493f-a7b7-54ae41c58fb6"
  }
}
```

403 (a therapist asking for a class report):

```json
{ "error": "forbidden", "code": "role_report_kind_forbidden", "allowedRoles": ["TEACHER"] }
```

403 (a caregiver without a grant asking for `learner_reports`):

```json
{ "error": "Access denied", "code": "policy.denied_no_grant" }
```

### `GET /api/reports/role-exports/:jobId`

`{ job, readAt }`. The response is sent with `cache-control: private, no-store`. Errors: 401, 404 `export_not_found` (unknown id, or another principal's job), 503.

200 (`ready`):

```json
{
  "job": {
    "contract": "role-report-export.v1",
    "id": "run_9c8e6d88-ab0c-493f-a7b7-54ae41c58fb6",
    "kind": "teacher_class",
    "title": "Class report",
    "format": "pdf",
    "status": "ready",
    "learnerId": null,
    "requestedAt": "2026-11-02T13:43:48.627Z",
    "completedAt": "2026-11-02T13:43:48.792Z",
    "expiresAt": "2026-11-09T13:43:48.792Z",
    "checksum": "2e7ce3b47a3f51790cead318092cfdb3788b7cfa1ac2f16fd75f0904b5c57415",
    "errorClass": null,
    "retryable": false,
    "sources": [
      { "query": "GET /api/family/teacher/report-kpis", "readAt": "2026-11-02T13:43:48.731Z", "service": "family-svc", "queryVersion": "v1" },
      { "query": "GET /api/family/teacher/reports", "readAt": "2026-11-02T13:43:48.790Z", "service": "family-svc", "queryVersion": "v1" }
    ],
    "downloads": { "count": 0, "lastAt": null },
    "statusPath": "/api/reports/role-exports/run_9c8e6d88-ab0c-493f-a7b7-54ae41c58fb6",
    "downloadLinkPath": "/api/reports/role-exports/run_9c8e6d88-ab0c-493f-a7b7-54ae41c58fb6/download-link"
  },
  "readAt": "2026-11-02T13:43:48.893Z"
}
```

200 (`failed`, family-svc unreachable):

```json
{
  "job": {
    "contract": "role-report-export.v1",
    "id": "run_d908808f-03de-4db1-9afe-98c1354c4dac",
    "kind": "teacher_class",
    "title": "Class report",
    "format": "pdf",
    "status": "failed",
    "learnerId": null,
    "requestedAt": "2026-11-02T13:43:51.592Z",
    "completedAt": "2026-11-02T13:43:51.624Z",
    "expiresAt": null,
    "checksum": null,
    "errorClass": "source_unavailable",
    "retryable": true,
    "sources": [],
    "downloads": { "count": 0, "lastAt": null },
    "statusPath": "/api/reports/role-exports/run_d908808f-03de-4db1-9afe-98c1354c4dac",
    "downloadLinkPath": null
  },
  "readAt": "2026-11-02T13:43:51.652Z"
}
```

404 (another principal):

```json
{ "error": "not_found", "code": "export_not_found" }
```

### `POST /api/reports/role-exports/:jobId/download-link`

`{ url, expiresAt }`. Errors:
- 404 `export_not_found`
- 409 `export_not_ready` or `export_failed`, with `status`
- 410 `export_expired`
- 503

200:

```json
{
  "url": "/api/reports/role-exports/download?job=run_9c8e6d88-ab0c-493f-a7b7-54ae41c58fb6&token=690396a340d02c9f6ba90810b1c5498dcd0ccb6379ca5f4e0d4cbc2da83a067a",
  "expiresAt": "2026-11-02T13:48:48.920Z"
}
```

410:

```json
{ "error": "gone", "code": "export_expired" }
```

### `GET /api/reports/role-exports/download?job=&token=`

No session; the token is the credential. Responses:
- 200 with the PDF bytes.
- 400 `job_and_token_required`
- 403 `invalid_download_token` or `download_link_expired`
- 410 `export_expired`
- 409 `export_not_ready`
- 500 `artifact_checksum_mismatch`
- 503 `artifact_unavailable`

200 (headers of a real download; the body is 1,942 bytes starting `%PDF-1.4`):

```json
{
  "content-type": "application/pdf",
  "content-disposition": "attachment; filename=\"class-report-run_40a5b5a3-89c4-4725-9149-b7b1ea6e0f00.pdf\"",
  "cache-control": "private, no-store"
}
```

The text of that PDF, read back from the stored bytes, next to the `report-kpis` read made by the same teacher:

```json
{
  "reportKpisRead": [
    { "label": "Reports", "value": "3", "partial": false },
    { "label": "Students covered", "value": "3", "partial": false },
    { "label": "Avg mastery", "value": "65%", "detail": "Across 2 of 3 learners", "partial": false },
    { "label": "On IEP", "value": "1", "partial": false }
  ],
  "pdfLines": [
    "Class report",
    "Generated 2026-11-02T13:46:01.989Z for the teacher who requested it.",
    "Source: family-svc GET /api/family/teacher/report-kpis, read at 2026-11-02T13:46:01.967Z.",
    "Source: family-svc GET /api/family/teacher/reports, read at 2026-11-02T13:46:01.988Z.",
    "Key figures",
    "Reports: 3",
    "Students covered: 3",
    "Avg mastery: 65%",
    "Across 2 of 3 learners",
    "On IEP: 1",
    "Reports",
    "Ada Learner — Progress Report - progress - 2026-11-02T13:46:01.987Z",
    "Ben Learner — Progress Report - progress - 2026-11-02T13:46:01.987Z",
    "Cy Learner — Progress Report - progress - 2026-11-02T13:46:01.987Z",
    "Page 1 of 1"
  ]
}
```

403:

```json
{ "error": "forbidden", "code": "download_link_expired" }
```

---

## Migrations

Both are numbered in the range given to this workstream; the integrator renumbers them when merging. Each has a down file, and the rows each one destroys are listed in `drizzle/down/destructive-exports.json`.

- **`0375_web_handoffs`.** New table `web_handoffs`:
  - check constraints on `state` and `outcome`, and on which fields a completed or cancelled row must carry;
  - a `(tenant_id, principal_user_id, created_at)` index;
  - the `aivo_privacy_erasure_fence` trigger on `learner_id`.

  The down migration drops the table; its rows are exported first.
- **`0376_role_report_exports`.** Adds the export-job columns listed in section 3 to `report_runs`, a `(requested_by, created_at)` index, and the erasure fence trigger, because `report_runs` now has a `learner_id`. The down migration drops the columns, the index and the trigger. The role-export columns are exported first, for rows where `requested_by_role IS NOT NULL`.

The drizzle schema is updated (`packages/db/src/schema/web-handoffs.ts`, `reports.ts`) and `@aivo/db` is rebuilt.

## Tests

- **family-svc:** `services/family-svc/test/d2-highlights-handoffs.test.ts` (node:test, real Postgres). It covers:
  - the week boundary in the viewer's zone, including a DST week and the same rows read from two zones;
  - newly mastered skills only, with names from the graph or `null`;
  - unmeasured facts as `null` with a reason;
  - a progress-only grant with the goal tier withheld;
  - typed denials: a caregiver without a grant, a stranger, an unknown learner and no session;
  - 503 when a read fails;
  - hand-off mint → complete → read, with receipts;
  - idempotent mint (replay, and key reuse with a different body);
  - idempotent completion, and a different completion refused;
  - expiry, cancellation, and concurrent completions committing exactly one;
  - the wrong principal answered with 404;
  - validation and scope denials at mint, and 503 on a store outage.
- **family-svc, existing:** `caregiver-typed-denials.test.ts` discovers the new learner-scoped GET automatically and passes. The OpenAPI coverage ratchet reports 245/310 routes with a response schema; all five new routes have one.
- **reports-svc:** `services/reports-svc/tests/role-exports.db.test.ts` (vitest, real Postgres, real family-svc routes on an ephemeral port). It covers:
  - create → render → signed download, checking the real PDF bytes and the checksum;
  - the KPI block equal to the `report-kpis` read, line for line;
  - therapist and learner exports for the parent, a granted caregiver and the teacher;
  - idempotent create (replay, key reuse and a missing key);
  - scope denials, with nothing written;
  - another principal refused on read, link and generic download;
  - a forged token, an expired link and an expired artifact;
  - a family-svc outage producing a typed, retryable failed job.

  `tests/pdf-document.test.ts` covers the writer itself: WinAnsi round-trip, escaping, the count of replaced characters, determinism and the xref offsets.
- **reports-svc, existing:** `tests/persistence.test.ts` now also applies 0376 to its scratch database. The drizzle insert names the new columns, so without 0376 that suite fails.

## Not done, and why

- **The web emitter and the mobile caller of the hand-off.** Both are in `apps/**`, which this workstream may not edit. Concretely:
  - The web pages behind the four purposes must read `?handoff=<id>` and call `POST /api/family/handoffs/:id/complete` when their task finishes.
  - The mobile WebHandoff screen must mint before opening, open `handoff.webPath` and poll.
  - The mobile `WEB_ROUTE_ALLOWLIST` regexes reject an extra query parameter today, so `webPath` (`…&handoff=<id>`) needs those patterns widened.
  - The web BFF allowlist needs entries for these routes.
- **A review-queue completion event from learning-svc.** The review queue's work (domain reviews) lives in learning-svc. A hand-off for it is recorded in family-svc, and the web page completes it like any other. No learning-svc event marks it complete on its own.
- **Highlights prose, ranking or "wins".** These are excluded by decision: facts only. Clients render `labelKey` + `params`. The keys `highlights.lessonCompleted`, `highlights.skillMastered`, `highlights.streak` and `highlights.goalProgressMeasured` are new and need catalog entries in `apps/**`.
- **Goal text in highlights.** Goal progress items carry `goalId` and `domain`, not the goal's free text. The text is clinician-authored. The client can read it through the existing goal reads under their own policy.
- **Streak freshness.** `streak` reports the stored row as it is. If `lastActiveDate` is old, the recorded `currentDays` is still returned, because recomputing a streak would be a derived claim, not a recorded fact. `lastActiveDate` is returned so the client can tell.
- **An asynchronous worker for role exports.** Rendering needs the caller's session to read family-svc as that caller, and a session is never stored. The job therefore renders inline during the create, and a job whose renderer died is reported as `render_interrupted` (retryable) instead of being retried. A worker would need a stored delegation, which is a security decision that has not been made.
- **Admin `pdf` format.** The existing admin-report `pdf` format still falls back to HTML bytes without Playwright. I did not change it. That is a behaviour change for another workstream's reports.
- **OpenAPI documents in `packages/api-client`.** I did not regenerate them. The new family-svc routes carry schemas; reports-svc is not in `dump-openapi.mjs`.
- **Parent role-report KPIs.** No parent KPI read exists. Parents export `learner_reports`, which is the report list their screen shows. I invented no parent KPI figures.
