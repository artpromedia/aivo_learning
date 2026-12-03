# Data and offline sync

## Reads

One typed client, shared with the web app (`@/lib/api`). Screens call it
through `useData(fetcher, deps, empty)`, which returns a `Result` —
`loading | success | error` — never a bare value. A failed read is an error
state, never an empty array or a zero.

Every learner-scoped read passes the learner id explicitly and is
re-authorized server-side. Reads re-issue when the id in `deps` changes, which
is what makes a learner switch actually re-fetch rather than re-render stale
data.

## Writes

Mutations go through the same client. The rule the surfaces follow: **a write
is complete when the server says so.** Confirmation banners render from the
success envelope, and a rejection surfaces the server's own message rather
than a generic retry. Billing's subject picker is the canonical example — its
"Subjects saved" banner is gated on the success branch, and the contract test
asserts that gate structurally.

## Offline, honestly

`src/lib/offline.ts` composes the pure, unit-tested primitives in
`apps/web/src/lib/offline` with the device: a SecureStore adapter, the shared
auth headers, and `AppState`.

**Offline-queueable today** — operations that are safe and idempotent:

| Operation | Idempotency key | Caller |
| --- | --- | --- |
| Lesson-shell completion | `sessionId` (server replays the summary on duplicate completes) | `TutorStage` |
| Lesson-lock start / stop | `lessonlock-start:<lessonRef>` | `LessonLockProvider` |
| Offline reserve response | `responseId` (`POST /api/learning/lesson-reserve/responses`, idempotent via `claimRequestKey`) | `offline.ts` (`ReserveOfflineSyncManager`) |

Flushing happens on foreground transitions and after a manual retry.
`startOutboxAutoFlush()` is armed **before** any copy promising background
retry is shown, so the promise is true.

**Lookahead lesson reserve (WS6, Decision D5; owner direction 2026-12-03: target 5 lessons per enrolled subject, alert below 3)**:
- Backend routes in `services/learning-svc/src/routes/lesson-reserve.ts`
  (allowlisted in `apps/web/src/lib/services/bff-allowlist.ts`):
  - `GET /api/learning/lesson-reserve/envelopes`: relationship-checked and
    tenant-scoped inside `withReserveTenantContext` (`FORCE ROW LEVEL SECURITY`
    on `lesson_reserve_items`); returns up to 5 (`RESERVE_TARGET_LESSONS`)
    unexpired, gate-verified envelopes per subject with all answer keys
    stripped.
  - `POST /api/learning/lesson-reserve/responses`: idempotently replays queued
    offline responses and marks completed reserve items `claimed` with learner
    metering attribution.
- **Mobile (`apps/mobile/src/lib/offline.ts` + `reserveOfflineSync.ts`)**:
  `TutorStage` invokes `syncMobileReserveEnvelopes` after each completed online
  session (at most `MOBILE_RESERVE_TARGET_LESSONS`, still 3 per subject; raising
  it to 5 is a mobile change outside the backend PR), persisting envelopes
  encrypted at rest with a per-learner 256-bit
  key in `secureKeyValueStore` and ciphertext in `chunkedSecureKeyValueStore`
  (7-day TTL). Queued offline responses flush automatically via
  `flushAccountDurableQueues()`, `startOutboxAutoFlush()`, and
  `beginSignOutTeardown()`.
- **Web (`apps/web/src/components/learner/LearnerAppShell.tsx` +
  `apps/web/src/lib/offline/reserveServiceWorker.ts` + `/sw-lesson-reserve.js`)**:
  registers the reserve Service Worker on learner mount, prefetches the valid
  envelopes the server returns (up to 5 per subject) into the worker cache, and dispatches `PURGE_LEARNER_RESERVE`
  on learner exit/sign-out.

**Offline-readable**: content already fetched and cached, including prepared
lesson content in the lesson cache and verified lookahead reserve envelopes.

**Online-required**: everything else. Profile creation and approval, IEP
signatures, subscription changes, invitation acceptance, exports, payments and
destructive actions all show a connection-required state rather than queuing.

## Cache scoping and minor device data policy

Query keys include the learner id, so learner A's data cannot survive a switch
to learner B. Sign-out, role switch and learner switch each clear the state
they scope — including wiping encrypted reserve envelopes, queued offline
reserve responses, per-learner encryption keys (`purgeLearnerReserveOfflineData`),
and the web Service Worker reserve cache (`purgeLearnerReserveInWorker`). The
navigation stack is pruned on the same events.
