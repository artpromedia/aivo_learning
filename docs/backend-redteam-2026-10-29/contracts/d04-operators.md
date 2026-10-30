# D04: platform operator lifecycle contracts (frontend consumer + backend handoff)

Stream: D04 operators (platform-admin `/platform/access`). Owner split: Devin owns the
frontend consumer described here. Claude owns `services/identity-svc/**`,
`packages/db/**`, `infra/**` and the backend schemas. This stream changes no backend files.

**Status: the frontend is implemented and wired. Every v1 contract below is PROPOSED.**
The frontend implementing a v1 contract does not show that the backend exists. Until
identity-svc ships these routes, the console keeps running on the current B07 contract
("legacy mode"). Any v1 call that gets a 404, 405 or 501 renders as *unavailable*. It never
renders as success.

## Reconciliation with the backend handoff (`claude/fervent-thompson-90mq4f` @ `8c8cdc6f0`)

`docs/release/2026-10-30-devin-frontend-handoff.md` §D04 describes only the B07 contract this
branch already consumes in legacy mode:
- `assignable-roles` with all nine roles and `PLATFORM_ADMIN` `provisionable:false`
- directory `manageable`
- `credentialDelivery` `email_queued|email_failed` with reason/retryable/`reset-password` retry
- `403` privileged seat, `400` unknown role, `409` duplicate email, `409` self-deactivation, `404` PLATFORM_ADMIN target

Since the merge-base there are no changes under `services/identity-svc`, `packages/security` or
`packages/admin-contracts`. None of the v1 requests below has been satisfied, so all of them
stay **PROPOSED**. The legacy UI renders those B07 refusals as definitive rejections showing
the server's message. It never renders "email sent" from a 201, and it never shows `tempPassword`.

## Source and tests

| Area | File |
| --- | --- |
| v1 adapters, grant binding, receipts, idempotent journal | `apps/platform-admin/src/lib/platform-api/operator-lifecycle.ts` |
| Live UI wiring (directory, row actions, invite, pending recovery, receipts) | `apps/platform-admin/src/app/platform/access/AccessClient.tsx` |
| Dialogs and panels | `apps/platform-admin/src/app/platform/access/OperatorLifecyclePanels.tsx` |
| Actor-scope prop (`operatorId:wireRole:permissions`) | `apps/platform-admin/src/app/platform/access/page.tsx` |
| `Idempotency-Key` header support (optional 5th arg) | `apps/platform-admin/src/lib/platform-api/client.ts` (`bffMutate`) |
| Copy (own namespace `operatorLifecycle`, all 10 locales) | `apps/platform-admin/messages/*.json` |
| Unit: grant binding, 9-role authority, paging/query, receipts, denials, journal | `apps/platform-admin/src/lib/platform-api/__tests__/operator-lifecycle.test.ts` |
| UI: v1 flows (stubbed `fetch`, real transport/parsers) | `apps/platform-admin/src/app/platform/access/__tests__/access-lifecycle.test.tsx` |
| UI: legacy B07 flows, now run through the real directory fetcher | `apps/platform-admin/src/app/platform/access/__tests__/access-workflows.test.tsx` |

Run: `cd apps/platform-admin && pnpm run lint && pnpm run typecheck && pnpm exec vitest run`.
On this branch `bff-route-allowlist.test.ts` fails **by design** until the integrator adds the
three allowlist entries below. With those entries added locally, the extractor reports
`ok: 200 BFF call sites` and the BFF suites pass.

## Consumed today (real, B07)

- `GET identity/api/admin/staff` → `{staff:[{id,email,name,role,mustChangePassword,deactivatedAt,lastLoginAt,manageable,…}]}`.
  This is legacy mode. The client always sends `?contract=v1` plus the grid query. A response
  without `contractVersion` is treated as legacy. Legacy is accepted only for an unfiltered
  first page; any `q`/`f`/`tab`/`sort`/`cursor` gets *"can't search/filter/page yet"* plus a
  "Show the full list" link, never a silently unfiltered list. Legacy columns are not sortable.
- `GET identity/api/admin/staff/assignable-roles` (unchanged). It is also the client-side
  ceiling for any role the v1 grants offer: `PLATFORM_ADMIN` is never offered.
- `POST identity/api/admin/staff`, `…/:id/deactivate|reactivate|reset-password`. These stay
  exactly as before, but only in legacy mode (`manageable` + self guard + step-up `role.change`).

## PROPOSED v1: what identity-svc must implement

Common rules:
- Auth: platform session JWT via the BFF. Permission is `staff:provision` for writes and
  `user:read` for reads (same as B07). Every write requires step-up scope `role:change`
  (high-risk key `role.change`). Missing step-up → `401 {error:"step_up_required"}`. An
  expired, consumed or mismatched grant → `403 {error, code:"STEP_UP_EXPIRED"|"STEP_UP_INVALID"}`.
  The client re-runs the step-up and then re-sends the **same body and key**.
- Idempotency: writes carry `Idempotency-Key: <uuid v4>`. Store `(actorId, key) → sha256(canonical body) + receipt`
  for at least **24 h** (the client journal TTL). Same key + same body → replay the stored
  receipt with `replayed:true` and no second execution. Same key + different body →
  `409 {code:"IDEMPOTENCY_KEY_REUSED"}`. A step-up refusal must not consume the key.
- Persistence, audit and outbox enqueue commit in one transaction (existing `runAdminOperation` pattern).
- Never return passwords, invite URLs or tokens in any response or receipt.
- Use error codes exactly as written. The client maps `404 code:"NOT_FOUND"` (the BFF/allowlist
  denial) to *route unavailable*, so a missing target must use `404 code:"STAFF_NOT_FOUND"`.

### 1. Directory: `GET /api/admin/staff?contract=v1`

Query (the grid contract from `@aivo/admin-contracts/grid`): `cursor`, `size` (25|50|100, default 50),
`q` (server search over name+email), `sort=<name|email|role|status|lastActive>:<asc|desc>`,
`tab=active|suspended|invited`, `f=role:eq:<ROLE>` (repeatable), `f=state:eq:<accountState>`.
Without `contract=v1`, keep the legacy `{staff}` shape unchanged (the server-rendered StatStrip still reads it).

```jsonc
200 {
  "contractVersion": "platform-staff-directory.v1",
  "actorId": "<jwt sub the grants were computed for>",
  "asOf": "<ISO>",
  "rows": [{
    "id": "uuid", "email": "…", "name": "…", "role": "SUPPORT",
    "version": "<opaque string; changes on every lifecycle/role/invite mutation>",
    "accountState": "invited" | "active" | "suspended",
    "privilegedSeat": true | false,            // PLATFORM_ADMIN seats
    "invitation": null | { "invitationId": "…", "state": <InvitationState>, "expiresAt": "<ISO>|null" },
    "lastLoginAt": "<ISO>|null",
    "actions": [ <ActionGrant> … ]
  }],
  "nextCursor": "opaque|null", "prevCursor": "opaque|null", "total": 123 | null, "offset": 1,
  "filters": { "roles": ["PLATFORM_ADMIN", "SALES", …] },
  "create": <ActionGrant for "invite_create"> | null,
  "missingSources": []
}
```
`InvitationState` = `@aivo/admin-contracts` `INVITATION_STATES`
(`persisted|email_queued|email_delivered|email_failed|accepted|expired|revoked`), derived with
`deriveInvitationState` + `inviteDeliverySnapshots`. `accountState:"invited"` requires `invitation`.

`ActionGrant` is server-owned availability, bound and expiring:
```jsonc
{ "action": "role_change"|"suspend"|"reactivate"|"reset_credential"|"revoke_sessions"|"invite_resend"|"invite_revoke"|"invite_create",
  "allowed": true|false,
  "denial": "self"|"last_admin"|"privileged_seat"|"seat_limit"|"insufficient_permission"|"invalid_state",  // when allowed=false
  "actorId": "<same as envelope actorId>", "targetId": "<row id | null for invite_create>",
  "targetVersion": "<row version | null for invite_create>",
  "expiresAt": "<ISO, recommend now+5min>", "stepUp": "role.change" | null,
  "roles": ["SUPPORT", …]            // role_change / invite_create: roles THIS actor may assign
}
```
How the client enforces this:
- It drops a grant whose actorId ≠ the session operator, targetId ≠ the row, targetVersion ≠
  the row version, `expiresAt` ≤ now, or whose stepUp is unknown.
- It re-checks expiry when the action is clicked.
- It never derives authority from the role or `manageable`. The self row, the
  `canProvision` gate and a pending unknown operation always suppress actions.
- `role_change` is hidden for `privilegedSeat` targets. Its roles are intersected with the
  provisionable assignable roles minus the current role.
- Envelope `actorId` mismatch → the whole directory is refused. One malformed row → the page is
  refused, because dropping a row would hide an operator.

The server must compute these denials:
- `self`: the target is the actor.
- `last_admin`: suspending, role-changing or revoking sessions would leave zero active
  `PLATFORM_ADMIN`s, or zero active `staff:provision` holders.
- `privileged_seat`: the target is a PLATFORM_ADMIN seat and the change needs the
  privileged-seat process.
- `seat_limit`: no seat is available for the role.
- `invalid_state`: for example reactivate on an active account, or resend on an accepted invite.

### 2. Lifecycle mutation: `POST /api/admin/staff/:id/lifecycle`

Headers: `Idempotency-Key`, `x-step-up-token` (after elevation).
```jsonc
{ "contractVersion": "platform-staff-lifecycle.v1",
  "action": "role_change"|"suspend"|"reactivate"|"reset_credential"|"revoke_sessions"|"invite_resend"|"invite_revoke",
  "expectedVersion": "<row version the operator saw>",
  "reason": "<non-empty, audited>",
  "role": "FINANCE"            // role_change only; must be credential_invite and in the actor's assignable set
}
```
Semantics:
- `suspend` sets `deactivatedAt` **and revokes all sessions/refresh tokens** (report the
  result in `sessions`).
- `revoke_sessions` revokes without suspending.
- `reset_credential` replaces the temp-password email with a hashed-token reset/invite link
  through the outbox.
- `invite_resend` rotates the invite token and enqueues a new email.
- `invite_revoke` sets `revokedAt` and voids the token.
- `role_change` must re-check the last-admin rule, the privileged seat and assignability,
  and should revoke sessions so the new permissions take effect.

Responses:
- `200`/`201`/`202` → **OperationReceipt** (below).
- `409 {code:"VERSION_CONFLICT", currentVersion}`: nothing applied. The client reloads the directory.
- `409 {code:"LAST_ADMIN"}`, `403 {code:"SELF_ACTION"}`, `403 {code:"PRIVILEGED_SEAT"}`, `409 {code:"SEAT_LIMIT"}`.
- `403 {error:"Forbidden"}` (no permission), which the console shows as an authority-lost banner.
- `401|403` step-up as in the common rules. `409 IDEMPOTENCY_KEY_REUSED`.
- `404 {code:"STAFF_NOT_FOUND"}` and `400/422 {error, code:"INVALID_TRANSITION"|"VALIDATION"}`.
  The client shows the message as a definitive refusal.

### 3. Invitation create: `POST /api/admin/staff/invitations`

Headers: `Idempotency-Key`, `x-step-up-token`. Body:
`{ "contractVersion": "platform-staff-invitation.v1", "email": "<lower-case>", "name": "…", "role": "<credential_invite role>" }`.
This creates the user with `accountState:"invited"` and no usable password, plus a hashed-token
invitation (reuse `staff-invite-operations.ts` and the outbox), and returns an OperationReceipt
with `action:"invite_create"`, `targetId` = the new account id and `invitation` populated.
Errors: `409 {code:"EMAIL_IN_USE"}` and the common/denial codes. `PLATFORM_ADMIN` → `403 PRIVILEGED_SEAT`.

### 4. Receipt lookup: `GET /api/admin/staff/operations/:idempotencyKey`

Readable only by the actor who created the key. `200` → OperationReceipt.
`404 {code:"OPERATION_NOT_FOUND"}` means the key was never committed, so the client may re-send
the same body under the same key. `403` applies to other actors.

### OperationReceipt (shared by 2–4)

```jsonc
{ "contractVersion": "platform-staff-operation.v1",
  "operation": {
    "operationId": "…", "idempotencyKey": "<echo>", "action": "<echo>", "actorId": "<jwt sub>",
    "targetId": "<staff id>", "persistence": "committed" | "queued" | "rolled_back",
    "replayed": false, "targetVersion": "<new version>|null",
    "accountState": "invited"|"active"|"suspended"|null, "role": "SUPPORT"|null,
    "invitation": null | { "invitationId", "state": <InvitationState>, "expiresAt" },
    "delivery": { "state": "none"|"queued"|"provider_accepted"|"delivered"|"failed", "reason": "comms_http_502"|null, "retryable": true|false },
    "sessions": { "state": "none"|"revoked"|"queued"|"failed", "count": 2|null },
    "receiptPath": "/admin/receipts/<operationId>"
  } }
```
The client confirms a write **only** when the receipt's key, actor, action and target (for
non-create actions) match the request. A malformed or mismatched 2xx is treated as *unknown*.
These states are shown separately:
- persisted vs queued vs rolled back
- email queued vs provider-accepted vs delivered vs failed (with the retry hint)
- sessions revoked vs queued vs failed (failed is an alert: "may still be signed in")
- replayed

## Client recovery behaviour

- Before each write, the client journals the exact body, the key, a label and the actor
  scope in `sessionStorage["aivo.access.pendingOperation.v1"]` (24 h TTL, scoped to
  `operatorId:wireRole:permissions`). The journal never holds a step-up grant.
- An unknown outcome (network, 5xx, malformed 2xx) shows a focused alert panel.
  1. **Check status** calls `GET …/operations/:key`.
  2. On `OPERATION_NOT_FOUND`, or if the receipt route is unavailable, it offers **Send the
     same request again**, with the same key and byte-identical body.
  3. It never sends a new key for an unresolved operation, and it blocks other lifecycle
     actions and invites until the operation resolves.
- Definitive outcomes (receipt, conflict, denial, step-up refusal, unavailable) clear the journal.
- On an actor or permission change the client remounts (page `key`) and resets state. A late
  response for the previous actor is dropped. A journal for another scope is discarded.

## BFF changes for the integration agent (not made here)

Add to `PLATFORM_BFF_ALLOWLIST.identity` in `apps/platform-admin/src/lib/platform-api/bff-allowlist.ts`
(no wildcards):
```ts
{ method: "POST", pattern: "/api/admin/staff/:param/lifecycle" },
{ method: "POST", pattern: "/api/admin/staff/invitations" },
{ method: "GET", pattern: "/api/admin/staff/operations/:param" },
```
No `MANUAL_REVIEW` entry is needed. The generic proxy already forwards `idempotency-key` and
`x-step-up-token` verbatim and query strings unchanged. Regenerate
`docs/i18n/platform-i18n-matrix.json` (`node scripts/i18n-audit.mjs`; the audit passes with 0
findings) on the integrated branch. The regenerated copy was intentionally not committed here.

## Still unavailable (until the backend ships the v1 routes)

- Legacy mode only:
  - no server search, filter or paging
  - no role change, session revocation, or invitation resend/revoke/expiry
  - no expected-version protection
  - no create idempotency (the B07 uncertain-create directory check remains)
  - `email_queued` is still not delivery.
- Provider-accepted/delivered states and session revocation on suspend depend on identity-svc + comms-svc.
- Deployed nine-role positive/denial evidence (B06/D06) is still not-run. The tests here are
  frontend contract-conformance tests against stubbed `fetch`, not real-service evidence.
