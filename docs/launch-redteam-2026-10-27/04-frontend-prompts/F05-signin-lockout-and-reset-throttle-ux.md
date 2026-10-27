# [F05] Sign-in lockout and password-reset throttle states

## Gaps closed
- G-022 (frontend half) Sign-in surfaces must render the new lockout response

## Prerequisites
B11 merged. Final API shape (identity-svc, reached through the existing web auth actions and `/api/bff/identity/...`):
```
POST /api/auth/login | /api/auth/admin-login | /api/auth/district-login
  429 { "code": "auth.locked", "retryAfterSeconds": <int> }   + Retry-After header
  (same body whether or not the account exists)
POST /api/auth/forgot-password
  always 202 { "status": "accepted" }   (throttled requests look identical by design)
```

## App and routes
- apps/web `(auth)`: `/signin` (adult legacy and Clerk-dual paths), `/forgot-password`, and the server actions in `apps/web/src/lib/auth/actions.ts`.
- apps/platform-admin `/login`.
- apps/mobile sign-in screen (grep `Login.tsx` under `apps/mobile/src/screens`).

## Context
After B11, repeated failed sign-ins lock the account for 15 minutes or more and return 429. Today the sign-in form shows a generic error for any failure, so a locked user keeps retrying and extends the lock. Forgot-password returns 202 even when throttled, so the UI must not imply an email was sent instantly every time. Users: parents and educators on phones and laptops; operators on desktop.

## Files to read first
1. `apps/web/src/app/(auth)/signin/*`, `apps/web/src/app/(auth)/forgot-password/*`
2. `apps/web/src/lib/auth/actions.ts`
3. `apps/platform-admin/src/app/login/*`
4. apps/mobile sign-in screen and `src/AppContext.tsx` auth calls
5. `apps/web/src/components/states/*`, form components used on `/signin`

## Required changes
1. Sign-in (web, platform-admin, mobile): on `auth.locked`, show an inline alert above the form and disable the submit button until `retryAfterSeconds` elapses (countdown shown in minutes, rounded up).
   - Title: "Too many sign-in attempts"
   - Body: "For your security, sign-in is paused. Try again in {minutes} minute(s), or reset your password."
   - Link: "Reset your password" → `/forgot-password`
   Do not reveal whether the email exists. Keep the email field value.
2. Forgot-password confirmation copy (all cases, since 202 is uniform): "If an account exists for {email}, we've sent a reset link. It can take a few minutes. Check your spam folder too." Add a "Send again" button disabled for 60 seconds after submit with the label "Send again in {seconds}s".
3. Map the 429 in `actions.ts` to a typed result; do not change request shapes.

## Design constraints
- Use existing design tokens and shared form and alert components. No new colors, spacing, or one-off components.
- Accessibility: the alert uses `role="alert"`; focus moves to the alert on lockout; disabled submit has `aria-disabled` with an associated description of when it re-enables; countdown not announced every second.
- Responsive: must work at 360px, 768px, and 1280px widths.

## Do not
- Do not modify API clients outside `apps/web/src/lib/auth/` and `apps/web/src/lib/api/` or change request shapes.
- Do not add dependencies.
- Do not add client-side lockout counters (server is authoritative).

## Tests to write
- `apps/web/src/lib/auth/__tests__/login-lockout.test.ts`: 429 maps to the typed lockout result.
- Component tests for the sign-in alert and the resend cooldown.
- Playwright `e2e/tests/ui/signin-lockout.ui.spec.ts`: mock 429 on sign-in; assert alert, disabled button, reset link.
- Mobile test for the lockout state.

## Verification
```
pnpm --filter @aivo/web typecheck && pnpm --filter @aivo/web lint && pnpm --filter @aivo/web test
pnpm --filter @aivo/platform-admin test
cd apps/mobile && npm test
cd e2e && npx playwright test tests/ui/signin-lockout.ui.spec.ts --project=ui-chromium
```
Manual on staging after B11: fail sign-in 5 times with a test account; confirm the alert and countdown; confirm the reset link works.

## Definition of done
- Verification passes.
- Screenshots of lockout and resend-cooldown states at 360, 768, 1280 attached to the PR.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.
