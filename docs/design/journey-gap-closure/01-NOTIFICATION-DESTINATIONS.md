# 01 — Exact notification destinations (web + Android)

Boards: 3a, 3b, 3c, 3d. Journey: `messages-notification-destinations` (P1, web + android).

## 1. What the code does today (reviewed at 4651262)

| Layer | File | Finding |
|---|---|---|
| Storage | `parent_in_app_notifications` (comms-svc) | Rows already store `learner_id`, `category`, `template`, `title`, `body`, `link` (web path, ≤1024, sometimes with an `evt=` dedupe marker), `read_at`. |
| Service read (web) | `services/comms-svc/src/routes/notifications.ts` `GET /api/comms/in-app-notifications` | Returns full rows (`items`) + `unreadCount`; supports `?unread=1&learnerId=`. |
| Service read (mobile alias) | `GET /api/comms/notifications/:userId` | Flat rows incl. `link`. Caller must be the subject. |
| Service write | `POST /api/comms/in-app-notifications/mark-read {ids[] \| all, learnerId?}` and `POST /api/comms/notifications/:id/read` | Idempotent (`WHERE read_at IS NULL`), caller-scoped. |
| Push | `pushToUser(...)` in `routes/notifications.ts` and `lib/in-app-notifications.ts` | `data: {category, template, link?, learnerId?}`. |
| Web adapter | `apps/web/src/lib/api/wire/comms.ts` `adaptNotifications` | **Drops** `learnerId/category/template/link`; hardcodes `kind: "message"`. |
| Web UI | `apps/web/src/components/parent/views/NotificationsView.tsx` | Row is one `<button>` whose only effect is `markRead`. |
| Android UI | `apps/mobile/src/screens/ParentNotifications.tsx` | Row press → `navigate(NOTIF_SCREEN[kind])` (a generic screen name, no resource id); kind is always `"message"` → always `messages`. |
| Android push tap | `apps/mobile/src/push.ts` → `App.tsx` → `linking.parseDeepLink` → `routeParity.resolveDeepRoute` | Already the right pipeline: first-party path allowlist, `RouteIntent` with named params, hold through sign-in (`pendingLink.ts`), `wrong_role` / `unsupported` recovery. |
| Manifest | `e2e/journeys/journey-manifest.yaml` | `backendReads: /api/iep/notifications` is stale for this inbox (07 §3). |

Conclusion: destination metadata **exists in storage**; it is dropped by the adapter and ignored by both clients. The fix is a contract, not a click handler.

## 2. Destination contract (versioned, validated)

Additive field on every notification row returned by both comms-svc read routes (07 §1):

```ts
destination: {
  v: 1;
  kind: "thread" | "recommendation" | "session" | "iep" | "report" | "billing" | "team" | "learner" | "none";
  path: string | null;       // canonical first-party RELATIVE web path, evt= marker stripped; null when kind = none
  learnerId: string | null;  // row.learner_id verbatim — never inferred
  resourceId: string | null; // the entity id captured from the canonical pattern (threadId, sessionId, …)
  reason?: "no_link" | "unresolved" | "foreign" | "learner_mismatch"; // only when kind = none
}
```

Web `Notification` contract (`apps/web/src/lib/contracts/types.ts`) gains `destination`, `learnerId`, `category`, `template`; `kind` is derived from `category`/`template` (mapping owned by the adapter, never from title text).

### Resolver rules (server; the web adapter may run the same pure function as an interim)

1. Input: `row.link`, `row.learner_id`, `row.category`, `row.template`.
2. Strip the `evt=` marker; keep other query params (`?run=`), keep the fragment (`#recommendations`).
3. Reject → `kind: none, reason: foreign`: absolute URLs, protocol-relative `//`, `javascript:`/`data:` schemes, backslashes, anything not starting with a single `/`.
4. Match against the **canonical pattern allowlist** (the same patterns `routeParity.ts` mirrors):

| Pattern | kind | resourceId |
|---|---|---|
| `/parent/messages/[threadId]`, `/parent/messages?thread=[threadId]` | thread | threadId |
| `/parent/learners/[learnerId]#recommendations`, `…/brain` | recommendation | — |
| `/parent/learners/[learnerId]/sessions/[sessionId]` | session | sessionId |
| `/parent/learners/[learnerId]/iep` | iep | — |
| `/parent/reports…`, `/parent/learners/[learnerId]/digest` | report | — |
| `/parent/billing…` | billing | — |
| `/parent/learners/[learnerId]/team`, `/parent/team` | team | — |
| `/parent/learners/[learnerId]` (+ declared fragments) | learner | — |
| anything else | none (`unresolved`) | — |

5. If the path names a `learnerId` and `row.learner_id` is set and differs → `none, learner_mismatch` (trust neither).
6. Legacy rows with no `link` → `none, no_link`. Backfill is a separate, data-proven job (07 §1); the UI never invents a thread.
7. Old dialects (`/dashboard/parent/…`, singular `learner/`) are normalised exactly as `routeParity.normalizeSegments` does before matching.

## 3. Web — NotificationsView "Other updates"

### Row anatomy (board 3a)

```
<li data-testid="notif-row" data-notification-id data-destination-kind data-read>
  <span icon aria-hidden>
  <a data-testid="notif-row-open" href={destination.path} aria-label="Open: {title}">   ← only when kind ≠ none
      title · learner chip · body · time · "{destLabel} ›"
  </a>
  — or, kind = none —
  <div data-testid="notif-row-notice"> title · "Notice" chip · body · time </div>
  <span unread dot aria-label="Unread" />                                            ← unread only
  <button data-testid="notif-row-mark-read" aria-label="Mark as read: {title}">✓</button>   ← unread only, SIBLING of the link
  <div role="status" data-testid="notif-row-retry"> Couldn't mark as read · Try again </div>  ← failed write only
</li>
```

- The open control is a real `<a>` (Next `Link`) so middle-click, copy link, and direct navigation work; the destination page authorizes.
- No nested interactive elements: link and button are grid siblings.
- Already-read rows keep the link; they show a quiet "Read" label and no button.
- Informational rows (`kind = none`): no link colour, no chevron, no hover underline, "Notice" chip. Still mark-readable.
- Filters live in the URL: `?unread=1&learner={id}`. Learner filter passes `learnerId` to the read (`?learnerId=`), so a refresh reproduces the list.

### Behaviour on open

1. Click → navigate to `destination.path` (Next router). In parallel `POST …/mark-read {ids:[id]}` (fire-and-forget with result capture).
2. On the destination page, the shell sets the active learner from `destination.learnerId` **before** content renders (`ParentLearnerContext`); if the id is not in the parent's roster, render the revoked state (no name).
3. A context strip (`notif-context-strip`) reads "For {learner} · opened from Notifications" with "Back to updates".
4. Mark-read failure: recorded in the inbox's local `failedIds`; on return the row is still unread with the inline status + Try again (`aria-live="polite"`). Navigation is never blocked or reverted by the write.
5. Deep link / refresh of the destination works without the inbox in history; the strip then shows only "For {learner}".

### Back restoration

- Filters: URL query (above).
- Scroll: on open, write `{scrollY, filter, learner}` to `sessionStorage["inbox:" + history.state.key]`; on `popstate` back to the inbox, restore after data resolves (fall back to top if the row set changed and the offset is beyond the list).
- The inbox read is re-issued on return; the just-opened row arrives `read:true` from the server, which is the only truth (local `readIds` remains an optimistic overlay).

### States (board 3b)

| State | Where | Copy (en, `parent.notifications.*`) | Recovery |
|---|---|---|---|
| loading | inbox | `states.loading` (common) | — |
| empty (after a successful read) | inbox | `emptyAll` "You're all caught up." · `emptyUnread` "Nothing unread." | — |
| read-persistence failure | row | `markReadFailed` "Couldn't mark as read" · `retry` "Try again" | retry (idempotent) |
| offline / stale | inbox banner `notif-stale` | `stale` "Showing saved updates from {time}. Reconnecting…" · `markReadPaused` "Marking as read is paused" | auto-retry; open cached rows allowed |
| missing destination | row | `notice` "Notice" | mark-read only |
| deleted content | destination `notif-gone` | `goneTitle` "This isn't available anymore" · `goneBody` "The item this update pointed to was removed. Your other updates are still here." | `backToUpdates` "Back to updates" |
| revoked access | destination `notif-revoked` | `revokedTitle` "You no longer have access to this" · `revokedBody` "Your access changed after this update was sent. Ask the family's guardian if that seems wrong." | Back to updates |
| wrong role | `link-recovery-wrong-role` | `wrongRoleTitle` "This link is for a different kind of account" · `wrongRoleBody` "You're signed in as a {role}. Open it from the account it was sent to." · `wrongRoleCta` "Go to my home" | home |
| wrong account | `notif-wrong-account` | `wrongAccountTitle` "Sent to a different account" · `wrongAccountBody` "This update was sent to {maskedEmail}. Switch accounts to open it." · `switchAccount` "Switch account" | switch (destination stays held) |
| held through sign-in | `notif-held` | `heldTitle` "Sign in to continue" · `heldBody` "We'll take you to your update right after." | sign in → destination |

Server failure on the list read renders `ErrorState` (existing), **never** the empty state. Cached rows are shown only for the same account/tenant, time-stamped, read-only; sign-out or a known revocation clears the cache.

### Keyboard / focus order (web)

Filters (tablist, arrow keys) → learner chip → each row: link, then mark-read button, then (if present) Try again. `Enter`/`Space` on the button marks read and moves focus to the row's link (the button disappears). Escape does nothing special. Live region: the retry status line is `role="status"`.

## 4. Android — ParentNotifications

### Row (board 3c)

- Row = horizontal group of **sibling** Pressables inside the Card: `notif-row-open` (fills the row; `accessibilityRole="button"`, `accessibilityHint` "Opens the update" only when `kind ≠ none`) and `notif-row-mark-read` (44–48dp, `accessibilityLabel` "Mark as read", unread only). Trailing chevron only for destination rows. Notice rows: plain text + "Notice" in the meta line.
- `onOpen(n)`: build segments/query/fragment from `destination.path`; `resolveDeepRoute(role, segments, {query, fragment, source: "internal_link"})`:
  - `match` → if `destination.learnerId` ∈ guardian roster, `setActiveLearnerId(destination.learnerId)`; then `navigate(intent.screen, { intent })`. Params ride in `intent.params` (`threadId`, `sessionId`, `learnerId`), never a bare screen name. If not in roster → revoked state.
  - `wrong_role` / `unsupported` → `link-recovery` (existing screen) with its reason.
  - Duplicate taps dedupe by `routeIntentKey`; the row is `accessibilityState={{busy:true}}` while resolving.
- Mark-read: existing `markRowRead` (F24) unchanged, invoked in parallel with navigation; failure shows on return.
- Replace `NOTIF_SCREEN[kind]` and the `kind → screen` map entirely.

### Push / OS notification tap

- `attachNotificationTapHandler` already funnels foreground, background and cold-start taps into the same handler. Add: read `data.notificationId` and `data.recipientUserId` (07 §2); dedupe by `notificationId` for the process lifetime; after sign-in compare `recipientUserId` with the session user → wrong-account state when different.
- Signed out: the path is held by `pendingLink.ts` (already persists across process death) and re-validated after sign-in (role, recipient, roster).
- Learner context on arrival: same as in-app (`intent.learnerContext` → roster check → active learner + context strip on the destination).

### Back

The destination is a navState entry carrying the intent; Back pops to the inbox entry, which restores its filter/learner and list offset (store `scrollOffset` on the inbox entry on open; restore on focus). Cold-stack Back uses `intent.parentDestination` (`notifications`).

### Copy keys (en, `mobile.pages.parentNotifications.*`)

`openHint` "Opens the update" · `markReadOnly` "Mark as read" · `notice` "Notice" · `opening` "Opening…" · `stale` "Showing saved updates from {time}" · `markReadPaused` "Marking as read is paused while offline" · `goneTitle/goneBody`, `revokedTitle/revokedBody`, `wrongAccountTitle/Body`, `switchAccount`, `heldTitle/heldBody` as in §3 (shared vocabulary; reuse the `parent.notifications` keys where the mobile screen already imports that namespace).

## 5. Action table

| Action | Owning route | Authorization | Persistence | Error state | Acceptance test |
|---|---|---|---|---|---|
| List inbox (web) | `GET /api/comms/in-app-notifications?unread&learnerId` | JWT subject = parent_id | none | `ErrorState` w/ retry; offline → stale cached | rows carry `destination`; server error ≠ empty |
| List inbox (Android) | `GET /api/comms/notifications/:userId` | subject = `:userId` (or `PLATFORM_ADMIN`, or a `DISTRICT_ADMIN` of that user's own tenant; anyone else 403) | none | `DataState` error; stale cache | same |
| Open destination | client navigation → destination read (`/api/comms/messages/[threadId]`, `/api/lesson-shell/summaries/[sessionId]`, `/api/iep/[learnerId]`, …) | resource read: recipient, tenant, role, relationship at read time | none | 404 gone · 403 revoked · wrong_role recovery | exact `threadId`/`sessionId` asserted; possession never grants |
| Mark read (web) | `POST /api/comms/in-app-notifications/mark-read {ids:[id]}` | subject = parent_id | `read_at` set once | inline retry; navigation unaffected | persisted `readAt` asserted after reload |
| Mark read (Android) | `POST /api/comms/notifications/:id/read` | subject = parent_id | same | inline retry (F24) | same |
| Mark all read | `…/mark-read {all:true, learnerId?}` | same | all unread rows | banner + announce (existing) | count asserted |
| Push tap | OS → `attachNotificationTapHandler` → resolver | recipient check after sign-in; resource read | none (mark-read fires after resolve) | wrong account · wrong role · gone · revoked | tap enters through the notification-response boundary (not `openLink`) |
| Hold through sign-in | `pendingLink.ts` (native) · `returnTo` (web) | re-checked after sign-in | single-use hold | drop the hold on a terminal denial | land on destination after sign-in and after relaunch |

## 6. Acceptance tests (C2 PROOF)

1. Unread row → exact `threadId` opens; `readAt` persisted (reload shows read).
2. Already-read row → still opens the exact resource; no write issued.
3. Mark-read write fails (fault-injected) → destination still opens; row shows retry on return; retry succeeds once.
4. Wrong learner / tenant / recipient / role → the four distinct honest states; no name or participant leak.
5. Revoked access → 403 state; cached content never shown; sign-out clears cache.
6. Deleted target → gone state; row marked read.
7. Malformed / foreign / `javascript:` metadata → informational row; nothing navigates; no error.
8. Duplicate tap → one navigation, one write.
9. Cold start from an OS notification tap (real notification-response path) → destination, with recipient check.
10. Held through sign-in and app relaunch → destination after sign-in.
11. Back → inbox with filters (URL/entry) and scroll offset restored.
12. Legacy row with no link → informational, never clickable; backfilled rows only where a stored relationship proves the destination.
