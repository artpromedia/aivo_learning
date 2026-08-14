# Before / after evidence — production-readiness remediation

Companion to `findings-ledger.md`. Each section shows the defective behavior
at baseline `cd78fb6` and the durable behavior on this branch, with the tests
that pin it.

## 1. Platform Admin notification persistence (Finding A)

**Before** (`apps/platform-admin/src/components/shell/NotificationsMenu.tsx@cd78fb6`):

```tsx
function markAll() {
  setItems((xs) => xs.map((x) => ({ ...x, read: true })));
  // fetch("/api/platform/notifications/read", { method: "POST" });
}
…
<div onClick={() => setItems((xs) => xs.map((x) => (x.id === n.id ? { ...x, read: true } : x)))} …>
```

Local state only; the backend call was commented out and pointed at a route
that did not exist; rows were clickable `<div>`s; `layout.tsx` collapsed an
unavailable admin-svc into an empty inbox with `.catch(() => [])`; the server
route hardcoded `read: false` / `read: true` per source
(`services/admin-svc/src/routes/platform.ts:1099,1117@cd78fb6` — its own
comment: *"mark read is client-local until a per-operator read-state store is
added"*).

**After**:

- `packages/db/drizzle/0223_platform_operator_notification_reads.sql` — the
  per-operator store (+ down migration; `db:check:down` green).
- `services/admin-svc/src/routes/platform.ts` — read/unread/read-all/dismiss
  routes, idempotent upserts keyed to the verified JWT sub, appendAudit'd,
  feed overlay + cursor pagination + 503 on unavailable.
- `apps/platform-admin/src/components/shell/NotificationsMenu.tsx` — semantic
  links + buttons, optimistic with rollback, distinct unavailable state.
- `/platform/notifications` page with URL-persisted filters.

**Proof** (`services/admin-svc/tests/platform-notification-reads.test.ts`):
mark one → **fresh GET** shows read (server state, not client memory);
idempotent double-mark; operator B unaffected by operator A's marks;
`read-all {beforeTs}` leaves an item newer than the bound unread; dismiss
hides per-operator; invalid ids 400. UI contract pinned in
`apps/platform-admin/src/components/shell/__tests__/notifications-menu.test.tsx`
(exact-count aria-label + 99+ cap, semantic rows, unavailable ≠ empty).

## 2. Help Center attachment persistence (Finding B)

**Before** (`apps/help-center/src/app/api/support/requests/route.ts:57-59@cd78fb6`):

```ts
if (file && file instanceof File && file.size > 0) {
  attachment = { name: file.name, size: file.size, type: file.type };
```

Only `{name, size, type}` survived; the bytes were dropped on the floor and
the user still received a requestId and a success screen.

**After**: upload-first pipeline (`apps/help-center/src/lib/attachments/*`):
magic-byte validation → clamd scan → object storage (S3 `HELP_ATTACH_S3_*`
with server-verified `ChecksumSHA256`, or the standalone container's local
volume) → metadata row → transactional claim with the request insert
(`dbInsertSupportRequestWithAttachments`, Postgres `sql.begin`) → confirmation
surfaces render the persisted record → authorized download endpoint streams
the bytes back with the sha256 in a header.

**Proof** (`apps/help-center/src/lib/__tests__/attachments.test.ts`):
uploaded bytes ≡ downloaded bytes **byte for byte** with matching sha256; an
`.exe` renamed `.png` is rejected by magic bytes; a claimed id cannot be
claimed twice or removed; a submit with a non-associable id fails 422 as a
whole (no silent drop); expired orphans are swept with their objects; scan
status is honest (`unscanned` without a scanner, never "clean").

## 3. check1.txt removal (Finding C)

**Before**: `apps/platform-admin/src/lib/platform-api/check1.txt` — truncated
TypeScript fragments (`export const SYNC_STAGES…`, `export f`) duplicating
`intel-shared.ts`, zero importers.

**After**: deleted. `scripts/check-source-hygiene.mjs` runs as the
`source:hygiene` release gate over all four app roots + services + packages;
`scripts/__tests__/auditor-mutation.test.mjs` plants a code-in-.txt probe, a
conflict-marker probe, and a `.orig` probe and asserts each fails the gate.

## 4. Audit coverage correction (Finding D)

**Before** (verified at baseline): `generate-journey-inventory.mjs` scanned
apps/web only; `check-route-audit.mjs` scanned apps/web + mobile;
`check-forms-audit.mjs` scanned apps/web + mobile; `check-no-coming-soon.mjs`
scanned web/mobile/services/packages with a dead
`apps/web/src/app/platform/` prefix; **no scanner read apps/help-center
source at all**; `docs/journey-inventory.json` had zero platform-admin or
help-center rows.

**After**: all five scanners cover the four production apps (clicks audit
additionally covers learner-ui / stage-ui / aac-bridge shared packages);
`docs/completion/route-control-contract.{json,md}` inventories
**286 routes + 76 screens, 237 API handlers, 1402 traced controls** with
per-app totals, drift-gated in `journeys:inventory`. Detection power is
probe-verified in this sweep (planted inert forms, dead clicks, clickable
divs, orphan routes, and dead hrefs in the newly covered apps each fail
their gate) and the release-gate mutation suite keeps proving the hygiene
gate on every run. The widened nets immediately caught real defects — see
"Findings surfaced by the widened scanners" in the ledger, all fixed.
