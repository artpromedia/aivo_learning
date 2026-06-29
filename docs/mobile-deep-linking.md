# Mobile deep linking

Status: **scheme defined, handler not yet implemented** (P0 gap). This documents
the current state and the target design so invitation acceptance and notification
taps open the right super-app screen.

## Current state

- `apps/mobile/app.json` declares `"scheme": "aivo"`, iOS
  `bundleIdentifier: com.aivo.mobile`, Android `package: com.aivo.mobile`.
- `apps/mobile/src/routeParity.ts` already maps web routes → mobile screens for
  all five personas (the routing table a deep-link handler will consume).
- `api.getInvite(token)` and the accept endpoints exist and are reachable from the
  shared client; `AcceptInvite.tsx` can render an invite.
- **Missing**: no `expo-linking` config, no `Linking.addEventListener` /
  `getInitialURL` handler in `App.tsx`, no universal-link (iOS) / app-link
  (Android) association files.

## Target design

### URL forms

- Custom scheme: `aivo://accept-invite?token=…`
- Universal/App links: `https://app.aivolearning.com/accept-invite?token=…`
  (so the same email link opens the app when installed, web otherwise).

### Routing

1. Add `expo-linking` config (prefixes: `aivo://`, `https://app.aivolearning.com`).
2. In `App.tsx`, on cold start read `Linking.getInitialURL()`; while running,
   subscribe with `Linking.addEventListener("url", …)`.
3. Parse the path; map via a small `linking.ts` that reuses `routeParity.ts`:
   - `/accept-invite?token=…` → if signed out, route to `Login` with a
     `pendingDeepLink`; after auth, resolve to `AcceptInvite` (or the
     password set-up screen for an identity invite) carrying the token.
   - `/learner/...`, `/parent/learners/[learnerId]/...`, etc. → resolve the
     persona + screen from `routeParity.ts` and set the shell state.
4. Acceptance is validated **server-side** against the signed-in verified email
   (no client trust). Invalid/expired/revoked → the existing clear states.

### Fallbacks

- App not installed → universal link opens web `/accept-invite` (already works).
- Wrong account signed in → prompt to switch (mirrors web `AcceptInviteClient`).
- Deep link received before auth → stash token, complete after sign-in.

### Native association (for universal/app links)

- iOS: `apple-app-site-association` served from the web domain;
  `associatedDomains: ["applinks:app.aivolearning.com"]` in app config.
- Android: `assetlinks.json` + `intentFilters` with `autoVerify`.

## Acceptance criteria

- Email invite link opens the app (if installed) on the accept screen.
- Token survives a sign-in round-trip.
- Accept/decline drive the real backend; revoked/expired show correct states.
- A notification tap (see [notifications](./mobile-notifications.md)) deep-links to
  the same routing layer.
