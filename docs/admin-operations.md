# The durable administrative mutation lifecycle

Admin-estate Prompt 4. One pattern for every privileged mutation across the
customer administration surfaces: **persistence, audit, and delivery are
three separate facts**, each recorded truthfully, none inferred from the
others. A successful database write is never presented as proof that an
email went out, a downstream sync landed, or the audit trail recorded it.

## The contract

`@aivo/admin-contracts/operation` defines:

- **`AdminOperation`** — the durable record: `operationId`, `correlationId`,
  `actor` + `impersonator` (both principals, never collapsed), `tenantId`,
  `schoolId` (canonical campus, Prompt 1), `capability`, `resourceType`/
  `resourceId`, `requestedAt`, and the three separated statuses:
  - `persistenceStatus`: `committed | rolled_back`
  - `auditStatus`: `pending | confirmed | delayed | failed`
    (@aivo/admin-contracts/receipt)
  - `deliveryStatus`: `none | queued | delivering | delivered | partial |
    failed`
  plus `warnings[]`, `retryable`, `rollbackAvailable`.
- **`AdminOperationSummary`** — the wire slice every mutation response
  carries alongside its payload (`operationId`, the three statuses,
  `result`, `receiptPath`, `replayed?`). UI renders success from this,
  never from the payload's existence.
- **`INVITATION_STATES` / `deriveInvitationState`** — the staff-invitation
  vocabulary with persistence and delivery separated: `persisted`,
  `email_queued`, `email_delivered`, `email_failed`, `accepted`, `expired`,
  `revoked`. Terminal membership facts outrank delivery; among delivery
  states the worst known truth wins.
- **`deliveryStatusFromCounts`** — outbox status counts → operation-level
  delivery status.

## The engine: `runAdminOperation` (`@aivo/db`)

```
BEGIN
  1. mutate            — the caller's state change (throw
                         OperationConflictError for 409s)
  2. audit             — hash-chained admin_audit_log append (savepoint);
                         a FAILED AUDIT ROLLS THE MUTATION BACK
  3. operation record  — operation_receipts row (the durable receipt)
  4. deliveries        — adaptive_event_outbox rows, enqueued transactionally
  5. idempotency       — response snapshot keyed by the client's
                         Idempotency-Key
COMMIT
```

Key semantics, all proven by
`packages/db/src/__tests__/admin-operations.integration.test.ts` against
live Postgres:

- **Audit is never fire-and-forget.** The old
  `void logAuditEvent(...).catch(() => {})` pattern is gone from the
  request paths. Audit failure ⇒ whole-transaction rollback ⇒ the client
  gets an error, not a mutation with a missing audit row. (Migration 0235
  also drops the `admin_audit_log.on_behalf_of_id → users` FK for the same
  reason `actor_id`'s was dropped: the ledger must never refuse a record
  over referential bookkeeping — a refused audit row now refuses the
  mutation.)
- **Refusals leave no trace.** `OperationConflictError` (stale
  `expectedUpdatedAt`, duplicate pending invite, deleted-underneath-you)
  rolls everything back; routes answer a structured 409 with **no**
  operation summary — nothing was persisted, and saying otherwise is the
  exact lie the lifecycle removes.
- **Idempotency**: a repeated `Idempotency-Key` within TTL replays the
  stored response (`operation.replayed: true`), including under
  concurrency (the loser's unique-violation resolves to a replay after its
  own transaction — mutation included — rolled back). Expired snapshots
  are replaced in-transaction, so a stale key re-executes cleanly.
- **Impersonation attribution**: the audit row keeps the table's
  documented semantics (`actor_id` = the real operator, `on_behalf_of_id`
  = the subject) while the receipt and the operation columns carry both
  principals explicitly.
- **Delivery truth is recomputed live.** `getAdminOperationReceipt`
  re-derives `deliveryStatus` and the receipt's `delivery` counters from
  the outbox on every read (refreshing the cached columns when drifted);
  `retryOperationDelivery` requeues an operation's dead-lettered rows —
  each replay gets exactly one more attempt.
- **Worker crashes are survivable.** Drains claim with a visibility lease
  (`claimLeaseMs`); `requeueStaleDeliveries` recovers rows stranded in
  `delivering` by a worker that died mid-flight. States live in Postgres,
  so everything survives restarts. Delivery handlers must stay idempotent
  (at-least-once).

## Background phases (imports, sensitive-read audits)

Work that runs outside a request transaction cannot roll anything back, so
its audit failure path is DURABLE instead of silent: try the direct append;
on failure enqueue an `admin.audit.append` outbox row (the drain worker
replays it into the ledger); only if even that fails, surface it — on the
import job's own `errors`, in an error log, and in the
`admin_sped_read_audit_lost_total` counter. Applied to:

- `learner-import` completion audit (admin-svc)
- `auditSpedRead` (school-overview) and the district read-audit queue's
  dead letters (admin-svc)

## Contract C-8: receipts have an address

- `GET /admin/receipts/:operationId` (admin-svc, enterprise namespace,
  DISTRICT_ADMIN/SCHOOL_ADMIN/SPED_LEAD): the `OperationReceipt` object
  plus `persistenceStatus`/`deliveryStatus`/`warnings`/`retryable`.
  Tenant-pinned; a missing id and a foreign tenant's id answer the SAME
  403 — receipts are evidence and existence must not leak. apps/web's
  `/admin/receipts/[operationId]` page renders straight off this endpoint.
- `POST /admin/receipts/:operationId/retry`: audited manual replay of the
  operation's dead-lettered deliveries (the retry itself follows the
  lifecycle: its audit row commits with the requeue or the retry fails).
  Works across services — receipts are stored centrally, so admin-svc can
  requeue an identity-svc delivery; identity's worker picks it up.

## Staff invitations (finding 7), identity-svc

`POST /api/school/teachers` runs the full lifecycle: invite row + audit +
receipt + the **email as an outbox delivery**, committed together. The
response carries the summary (`deliveryStatus: "queued"` — the UI says
"queued", never "sent") and the one-time `inviteUrl` for copy-link.

- `GET /api/school/teachers` joins delivery truth into `pendingInvites`
  (`state` from `deriveInvitationState` + the `delivery` counters).
- `POST …/invites/:id/resend` — rotates the token, enqueues a fresh email.
  Durable per-admin/tenant rate limits + a 60s per-invite cooldown that
  deliberately ignores dead-lettered sends (recovering from a failure must
  not wait out the failure's own cooldown).
- `POST …/invites/:id/link` — copy-link. The row stores only the token
  hash, so producing a link **rotates** the token (earlier links die);
  audited, no email.
- `DELETE …/invites/:id` — revocation cancels not-yet-delivered emails in
  the same transaction (dead-lettered with an explicit reason, not
  deleted).

**Invite-URL secret handling**: the raw URL exists in exactly two places —
the one-time create/link response, and the outbox payload (a durable retry
cannot rebuild it from the stored hash). It is scrubbed from rows on
delivery; dead-lettered rows keep it so manual retry works, bounded by the
invite's expiry/revocation which void the token regardless. It never
appears in receipts, audit details, or idempotency snapshots (idempotent
replays of the create deliberately omit it).

Workers: `admin.outbox-drain` (admin-svc) and `identity.outbox-drain`
(identity-svc) run under `startSafeCron` — fleet-safe advisory-lock
scheduling, stale-lease requeue before each batch, per-service delivery
handlers that dead-letter unknown event types immediately.

**Leader lock (g5)**: the advisory lock is a *session* lock, so
`@aivo/scheduling` takes and releases it on one dedicated single-connection
session, never through the pool. Before this fix a pooled unlock usually ran
on another backend, the lock stayed held, and every later tick of the job on
every replica answered `not-leader` and skipped silently. That was how new
leads stopped reaching the CRM handoff. A tick now reports what happened:
`ran`, `not-leader` (another replica or tick holds the job), `not-due`, or
`ran` with `lock-lost` (the lock session died mid-run, so the job was not
exclusive throughout; an error is logged). The lock session closes whenever
the process holds no lock, so a crashed pod cannot strand one. Proof against
real Postgres: `services/admin-svc/tests/scheduler-leader-lock.test.ts`
(pg_locks, racing replicas, terminated backend, two-pod
`admin.outbox-drain` lead handoff).

## Test map

| Claim | Proof |
| --- | --- |
| Transactional commit/rollback, both audit paths | `packages/db/src/__tests__/admin-operations.integration.test.ts` |
| Idempotency (sequential, concurrent, TTL expiry) | same |
| Receipt tenant-pinning + live delivery recompute + manual retry | same |
| Worker crash → lease requeue → delivery | same |
| Route summaries, Idempotency-Key header, 409 shape, C-8 authz, impersonation | `services/admin-svc/tests/admin-operations-routes.test.ts` |
| Invitation states queued→delivered / failed→resend / copy-link / revoke-cancels-email / URL scrubbing | `services/identity-svc/tests/teacher-invite-lifecycle.test.ts` |
| Invitation state derivation + status aggregation (pure) | `packages/admin-contracts/src/operation.test.ts` |
