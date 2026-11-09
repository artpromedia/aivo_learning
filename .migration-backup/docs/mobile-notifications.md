# Mobile notifications

Status: **in-app list partially present; push client implemented, backend
pending.**

## Current state

- `ParentNotifications` renders an in-app list from `api.listNotifications()`
  (shared client). Caregiver/teacher/therapist notification tabs map to
  `StandardPage` placeholders.
- **Backend (already exists):** comms-svc owns push —
  `POST /api/comms/devices` registers a native token (`registerDeviceToken`,
  `schemas.registerDeviceSchema`: `{ token, kind: fcm|apns, platform }`),
  `DELETE /api/comms/devices/:token` unregisters, and `POST /api/comms/push`
  fans out to a user's devices (with cross-tenant scope checks). Device tokens
  live in `services/comms-svc/src/lib/device-tokens.ts`.
- **Push client (done, ships disabled-by-default):** `apps/mobile/src/push.ts`
  `registerForPush()` is called lazily after sign-in (`App.tsx`). It loads
  `expo-notifications` with a **guarded require** — if the module isn't installed
  (its current state), it is a **safe no-op**; otherwise it requests permission,
  acquires the **native** device token (`getDevicePushTokenAsync` → kind
  apns/fcm), and POSTs it to comms via the BFF proxy
  (`/api/bff/comms/api/comms/devices`). Sign-out de-registers the token.
  Notification taps deep-link through the same handler as email links (see
  [deep linking](./mobile-deep-linking.md)).
- **Enablement (one step, intentionally not committed here):** add
  `expo-notifications` to `apps/mobile/package.json` + the `expo-notifications`
  plugin to `app.json`, then `pnpm install` and rebuild. This was left out of the
  repo because the package could not be resolved through this environment's
  registry proxy, and committing it would drift `pnpm-lock.yaml` and break a
  frozen-lockfile install. The client code is in place and guarded, so enablement
  is the dep + plugin + a native build.
- **Event → push emission (done, single chokepoint):** comms-svc's
  `/api/comms/internal/in-app-notify` now also fans out to the user's devices via
  `pushToUser` (`device-tokens.ts`) right after creating the in-app row. Every
  documented event already creates an in-app notification there, so they all push
  too — subscription, baseline complete, PIN ready, all invitation directions
  (create/accept/revoke), learner assigned, curriculum assigned/changed,
  seat/pilot warnings, payment failure. Best-effort + safe: a no-op when the user
  has no registered devices (i.e. before the client dep is enabled), never blocks
  the notification. Covered by `tests/device-tokens.test.ts`.
- **Remaining (ops only):** APNs/FCM provider credentials + the `expo-notifications`
  client dep + a native build. No further server code is required for push on the
  documented events.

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
