# B07: privacy export, homework durability and learner-support inbox contracts

Status: server work done. The client state repairs belong to D08, D09 and D10, listed at the end.

## 1. FERPA record export

`POST /api/learners/:learnerId/data-rights` with body `{ "action": "export" }`. The caller needs `iep:read`.

| HTTP | Body | Meaning |
|---|---|---|
| 200 | `{ status: "success", data: LearnerRecordExport }` | The validated record bundle. |
| 404 | `NOT_FOUND`, "Learner not found" | The learner is missing, in another tenant, or not readable by the caller (unlinked or revoked guardian, unlinked teacher). Every case gets the identical body. |
| 500 | `EXPORT_INVALID` | The assembled bundle failed its DTO contract. Nothing was returned, and no export request or audit row was written. |
| 401 / 403 / 429 | | Unchanged `authorize` answers. |

Rules:
- A success always carries the bundle. `data: null` is never sent; before this change it was sent for every inaccessible learner.
- Every export response carries `Cache-Control: no-store`.
- The DTO is `LearnerRecordExportSchema` in `apps/web/src/server/services/compliance/dataRights.ts`. Its type is `LearnerRecordExport` in `apps/web/src/lib/contracts/types.ts`. Top-level keys: `learner`, `iep` (nullable), `progress`, `brain`, `learn`, `transition`, `consent` and `generatedAt`. `learner.id` must equal the requested id.
- The validation log carries field paths only. A test asserts that no learner name or record value reaches the console on the success or denial paths.
- `correct` and `erase` denials are now `404 NOT_FOUND` instead of a generic 500. A non-correctable field is `400 FIELD_NOT_CORRECTABLE`.
- A teacher whose relationship check could not reach family-svc is still answered as `NOT_FOUND`, because `assertCanReadLearner` returns a boolean. Distinguishing "unavailable" there needs a scope-API change and is not part of this fix.

I did not add a job API. The synchronous export already existed, and B07 says to keep it.

## 2. Homework item events

I extended the existing route `POST /api/homework/assignments/:assignmentId/items/:itemIndex/events`. No new endpoint was added.

New optional body field: `clientEventId`, 8 to 100 characters of `[A-Za-z0-9._:-]`, unique per learner. The response is now `{ item, ack }`:

- `item` is the `HomeworkItemProgress` row and now includes `revision`.
- `ack` is a `HomeworkItemEventAck`: `{ eventId, revision, state, replayed }`.

Replay rules:

| Case | Answer |
|---|---|
| New id | Applied once under a row lock. `revision` is incremented and the id is recorded with the state and revision it produced. Returns `replayed: false`. |
| Same id again (lost response, Save & exit flush) | Answered from the ledger and not applied again. `ack` holds the state and revision that event produced; `item` is the current row, which may be newer. Returns `replayed: true`. |
| Same id used for a different item or event type | `409 EVENT_ID_REUSED`. |
| Same id sent concurrently | Applied once; the other requests receive the replay. |
| Concurrent different events on one item | Serialized, each with its own revision. Before this change, two concurrent events could lose an update. |
| No `clientEventId` | Applied once per request. A retry cannot be recognised (`ack.eventId: null`). Clients should always send an id. |
| Not the learner's own work | Unchanged: an adult gets 403, another learner's id gets 404. |

This mattered because `reopened` is not idempotent (`done → tried`, then `tried → seen`), so a retried request used to change the item's state.

`GET /api/homework/assignments/:assignmentId/items` now returns `revision` per row and `Cache-Control: no-store`.

The client `api.sendHomeworkItemEvent(learnerId, assignmentId, itemIndex, event, hintStep?, clientEventId?)` passes the id through.

Migration: `apps/web` `0068_homework_item_event_receipts` adds `web_homework_item_progress.revision` and the `web_homework_item_events` table.

## 3. Learner-support inbox (learner-voice shares)

I verified this against code rather than assuming APIs were missing. The inbox is family-svc learner-voice, reached through the web BFF (`/api/bff/family/...`):

| Route | Purpose |
|---|---|
| `GET /api/family/learners/:learnerId/voice/shared` | The adult's list of shares. |
| `POST /api/family/learners/:learnerId/voice/shares/:id/acknowledge` | Body `{ status: "acknowledged" \| "routed_for_review" }`. |
| `GET /api/family/learners/:learnerId/voice/support-card/shared-view` | The newest support card shared with the adult. |
| `POST /api/family/learner/voice/shares` | The learner creates a share. `clientRequestId` is required and unique, so it is idempotent. |

There is no adult reply endpoint; adults can only acknowledge a share or route it for review.

Existing error vocabulary, all `{ error: { code, message, retryable } }`:

| Code | HTTP | Meaning |
|---|---|---|
| `learner_not_found` | 404 | Learner missing or in another tenant. |
| `relationship_required` | 403 | Same tenant, but no active relationship. |
| `share_not_found` | 404 | The share is not visible to this adult. |
| `illegal_transition` | 409 | The acknowledgement is not allowed from the share's current state. |
| `stale_version` | 409, retryable | A concurrent change won; re-read and retry. |
| `feature_disabled` | 503 | The learner-voice feature flag is off. |

The BFF adds `SERVICE_UNCONFIGURED` (503) and `SERVICE_UNREACHABLE` (502). Acknowledging is idempotent by state: repeating the same status returns 200 with `replayed: true`, and the receipt is the updated `share`, including `ackStatus` and `acknowledgedAt`.

Server changes in this task (`services/family-svc/src/routes/learner-voice.ts`):
- Every voice route, including its error responses, now sends `Cache-Control: private, no-store`.
- If the access decision itself fails (for example, a database error), the route returns `503 authorization_unavailable` with `retryable: true`. It used to be an untyped 500, which clients rendered as an empty inbox.

## Client work for Devin

### D08: privacy export
- **Web**: the export pages already download only on success. Show "learner not found or no longer accessible" for `NOT_FOUND`, and a retryable error for `EXPORT_INVALID` and 5xx.
- **Native**: `apps/mobile/src/screens/Privacy.tsx:56` calls `api.exportLearnerData` and **discards the bundle**. The user sees "exported" without receiving anything. Native must write the returned JSON to a file and offer the system share sheet. The bundle comes from the same authorized call; no new endpoint is needed.

### D09: homework Save & exit
`useHomeworkItemProgress.ts:137-179` keeps a single `persisted` boolean, so a later success hides an earlier failure. Change it to:
1. Generate a `clientEventId` per event and keep a per-event pending map.
2. Retry with the same id.
3. Mark an event saved only when its own `ack` arrives, not when hydration or another event succeeds.
4. Flush pending events on Save & exit (`HomeworkWorkspace.tsx:408-424`). If any remain unacknowledged, say so and keep them identifiable.
5. On resume, reconcile against `GET .../items` using `revision`.

### D10: support inbox
- **Web** (`AdultSupportRequests.tsx:26-62`):
  - Add a request-generation or abort guard so a late response for a previous account or learner cannot overwrite the list.
  - Clear rows when the learner set changes.
  - Render `SERVICE_UNREACHABLE`, `SERVICE_UNCONFIGURED`, `authorization_unavailable` and `feature_disabled` as unavailable, not empty.
  - Do not wipe the whole inbox when a single acknowledgement returns 404 or 403.
  - Handle `stale_version` by re-reading.
  - Use the returned `share.ackStatus`.
  - Disable the button while a request is in flight.
- **Mobile** (`ParentSupportRequests.tsx:13-19`):
  - Add a cancelled flag on learner switch.
  - Show errors instead of the empty notice.
  - Bind each acknowledgement to the learner the row was loaded for.
  - Keep acknowledged rows; the server still returns them with `ackStatus: acknowledged`.

## Evidence (local; no device or browser runs)

| Suite | Tests | Backing |
|---|---|---|
| `apps/web/src/server/__tests__/b07-data-rights-export.test.ts` | 8 | Seeded PGlite through the real route |
| Existing data-rights, compliance and consent-ledger suites | 14 | Unchanged, passing |
| `apps/web/src/server/__tests__/homework-item-progress-route.test.ts` | 21 (7 new) | PGlite; concurrent requests serialize on its single connection, so the cross-connection race path is exercised by design rather than by load |
| `services/family-svc/test/lx-e5-learner-voice.test.ts` | 9 (2 new) | Real Postgres 16 |
