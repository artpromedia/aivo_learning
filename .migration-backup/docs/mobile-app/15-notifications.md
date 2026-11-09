# Notifications, tasks and deep links

## Push

`src/push.ts` loads `expo-notifications` behind a guarded require, so an
absent native module or denied permission degrades rather than crashing
startup. On a real device build it asks permission lazily **after sign-in**,
obtains the native FCM/APNs token (not an Expo push token), and registers it
with comms-svc via `POST /api/bff/comms/api/comms/devices`. Sign-out
de-registers.

Permission is never a blocker: email and in-app notifications remain the
authoritative channels, and push is additive.

## One resolver for every link source

Cold-start URLs, foregrounded URL events and notification taps (foreground,
background, and taps that cold-start the app via
`getLastNotificationResponseAsync`) all flow through the **same** handler:

```
parseDeepLink → resolveDeepRoute(role, segments) → navigate(screen, { detail, stageTutor })
```

`resolveDeepRoute` matches the route-parity table the audit checks and
**rejects** a link addressed to a different role than the one signed in. A link
that arrives while signed out is held and applied after authentication.

Because the resolved learner/tutor travels *with* the navigation, backing out
of a deep link restores the previous screen's learner rather than leaving the
linked one in scope.

## Configuration

- iOS associated domain: `applinks:app.aivolearning.com`
- Android App Links: `https://app.aivolearning.com`, `autoVerify: true`
- Custom scheme: `aivo`

## Task centre

`ParentBrain` renders the server's durable task rows — never deleted, and a
failed delivery is displayed rather than hidden. Escalated and high-priority
states render **only** when the server sets `escalatedAt` / `priority`; the app
does not compute urgency. Each task deep-links through the same resolver, so it
can only reach a declared, role-scoped destination.

## Badges

See `02-navigation-and-deep-links.md`. Three sources are live from real server
counts; two have no server counter and deliberately render nothing.
