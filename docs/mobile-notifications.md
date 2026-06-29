# Mobile notifications

Status: **in-app list partially present; push client implemented, backend
pending.**

## Current state

- `ParentNotifications` renders an in-app list from `api.listNotifications()`
  (shared client). Caregiver/teacher/therapist notification tabs map to
  `StandardPage` placeholders.
- **Push client (done, ships disabled-by-default):** `apps/mobile/src/push.ts`
  `registerForPush()` is called lazily after sign-in (`App.tsx`). It loads
  `expo-notifications` with a **guarded require** — if the module isn't installed
  (its current state), it is a **safe no-op**; otherwise it requests permission,
  acquires the Expo push token, and POSTs it to `/api/push/register`. Notification
  taps deep-link through the same handler as email links (see
  [deep linking](./mobile-deep-linking.md)).
- **Enablement (one step, intentionally not committed here):** add
  `expo-notifications` to `apps/mobile/package.json` + the `expo-notifications`
  plugin to `app.json`, then `pnpm install` and rebuild. This was left out of the
  repo because the package could not be resolved through this environment's
  registry proxy, and committing it would drift `pnpm-lock.yaml` and break a
  frozen-lockfile install. The client code is already in place and guarded, so the
  enablement is purely the dep + plugin + a native build.
- **Pending (server-side):** a `POST /api/push/register` route (persist device
  token per user), APNs/FCM credentials, and emitting push for the events below.

## Principles

- **Email + in-app remain authoritative** for critical actions (subscription,
  invitation, PIN-ready). Push is an enhancement, never the only channel — matches
  the web durable-outbox reliability model.
- Reuse the existing comms/notification backend; do **not** create a mobile-only
  event system.

## Target design

1. Add `expo-notifications`; request permission lazily (after sign-in, with a
   rationale screen), and degrade gracefully when denied.
2. Register the device token to a backend endpoint (e.g.
   `POST /api/push/register { token, platform, userId }`); de-register on logout.
3. Server emits push for the same events web emails (subscription confirmed,
   baseline complete, PIN ready, invitation created/accepted/revoked, learner
   assigned, curriculum assigned/changed, seat/pilot warnings, payment failure).
4. Notification payloads carry a deep link (see
   [deep linking](./mobile-deep-linking.md)); a tap routes via the shared linking
   layer.
5. In-app notification center reaches parity across personas (read/unread state
   from the same API web uses).

## Event coverage (audit target)

Subscription confirmation · onboarding continuation · baseline completed · PIN
ready · all invitation directions (create/accept/revoke) · learner assigned to
teacher/therapist · curriculum assigned/changed · seat-limit warning · pilot
expiration · payment failure · (admin-only) email delivery failure.

## Acceptance criteria

- Push permission denial never blocks account actions.
- Token registered on login, removed on logout; secure handling.
- Tapping a push opens the correct screen via deep linking.
- In-app center reaches caregiver/teacher/therapist parity, not just parent.
