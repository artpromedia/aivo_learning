# Mobile deep linking

Status: **implemented; verify on a native build.** Invitation links (and, later,
notification taps) open the super-app on the invite acceptance surface.

## What's implemented

- **Native association** (`apps/mobile/app.json`): `"scheme": "aivo"`, iOS
  `associatedDomains: ["applinks:app.aivolearning.com"]`, Android `intentFilters`
  (autoVerify) for `https://app.aivolearning.com/accept-invite`.
- **Parser** (`apps/mobile/src/linking.ts`): `parseDeepLink(url)` handles
  `aivo://accept-invite?token=…`, the universal/app-link form, and the
  `/welcome/<token>` shape; degrades to `null` on a malformed link.
- **Handler** (`apps/mobile/App.tsx` `Shell`): `Linking.getInitialURL()` (cold
  start) + `Linking.addEventListener("url", …)` (foregrounded) → sets
  `pendingInviteToken` in `AppContext`.
- **Routing**: signed-out → `Login` auto-opens the invite view; signed-in → the
  adult shell renders `AcceptInvite` as a focused flow. Acceptance is always
  re-validated server-side (collaboration matches the verified email; the token
  is never trusted client-side).

## Verify on build (can't be proven by the static gates / CI here)

1. `pnpm --filter @aivo/mobile install` then an EAS/dev build (mobile RN/Expo deps
   aren't linked in this repo's CI, so `tsc`/Metro don't run on mobile here).
2. iOS: host `apple-app-site-association` at `app.aivolearning.com`; tap an email
   invite → app opens on the invite screen. Android: confirm `assetlinks.json`
   autoVerify; same tap test.
3. Custom scheme fallback: `npx uri-scheme open "aivo://accept-invite?token=TEST" --ios`.
4. App-not-installed: the universal link opens web `/accept-invite` (already works).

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
