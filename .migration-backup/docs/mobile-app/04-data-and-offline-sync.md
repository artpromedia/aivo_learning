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

Flushing happens on foreground transitions and after a manual retry.
`startOutboxAutoFlush()` is armed **before** any copy promising background
retry is shown, so the promise is true.

**Offline-readable**: content already fetched and cached, including prepared
lesson content in the lesson cache. Cached content is groundwork for offline
resume, not a claim of offline play — the shell still needs the server to
score.

**Online-required**: everything else. Profile creation and approval, IEP
signatures, subscription changes, invitation acceptance, exports, payments and
destructive actions all show a connection-required state rather than queuing.

### Residual

Only two operations are queued today. Extending the queue needs a stable
operation id and a server-side idempotency contract per operation type —
queueing a write the server would replay non-idempotently is worse than
refusing it offline. This is listed as residual work in the inventory rather
than described as done.

## Cache scoping

Query keys include the learner id, so learner A's data cannot survive a switch
to learner B. Sign-out, role switch and learner switch each clear the state
they scope. The navigation stack is pruned on the same events.
