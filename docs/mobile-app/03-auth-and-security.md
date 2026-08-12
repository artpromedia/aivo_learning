# Auth and security

## Storage

`expo-secure-store` only — iOS Keychain / Android Keystore. There is **no**
`AsyncStorage` in the app (verified by grep). Tokens never reach logs,
analytics, URLs or crash breadcrumbs — including the first-party crash
reports (`src/crashReport.ts`): those are sent WITHOUT auth headers, and the
shared sanitizer redacts token-shaped blobs, emails and digit runs from
error messages/stacks before anything leaves the device
(client no-auth-header + on-device scrub: `crash-report.test.tsx`; the
server-side re-scrub of hostile reports:
`apps/web/src/server/__tests__/client-errors.test.ts`).

## Session lifecycle

`src/auth.ts` owns sign-in (email/password, SSO, MFA challenge, learner PIN,
password-invite acceptance), refresh, revocation and role switching.

- Refresh runs on every return to foreground. Tokens expire in 15 minutes (2
  hours for learners) and a phone routinely sleeps longer.
- A `signed-out` result is terminal — the refresh token was rejected and auth
  has already cleared credentials — so the shell drops to Login rather than
  letting a dead session fail every write with 401s.
- Sign-out clears the push registration, the active-learner selection and the
  navigation stack.

## Learner PIN

Fails closed. A network error or 503 does **not** grant a session: the previous
demo fallback let anyone enter a sibling's stage by typing any PIN in airplane
mode. Every non-ok result — wrong PIN, locked, offline — is surfaced to the
screen. Rate limiting is server-side; PIN values are never logged.

## Role switching (ADR 0020)

A switch verifies the role is in the session's authorized set, sends the
`x-aivo-active-role` header for the server to re-validate and re-scope, clears
the active learner, and **resets navigation**. A spoofed role is rejected
server-side; the client never grants.

## Identity is server-derived

The client displays the actor. It never supplies one. There are no editable
`actorRole` / `tenantId` fields in any mutation body — approval, signature,
consent, recommendation decisions and audit attribution all come from the
session the server already holds.

`useSessionUserId()` / `useSessionTenantId()` throw rather than substituting a
placeholder, so a screen cannot silently query the backend as a fabricated
identity.

## Authorization

Client-side gating mirrors server policy; it never *is* the policy. Every
learner-scoped read is re-authorized server-side per learner, caregiver
effective permissions are re-fetched on every mount (no cached permission
decision), and a revoked grant resolves to nothing rather than leaking a name.

Navigation is held to the same rule: restored and role-switched history is
pruned against what the current role may actually reach.

## What is never logged

Tokens, passwords, PINs, assessment answers, diagnoses, IEP text, therapy
notes, parent-private notes, raw profile payloads, message contents, uploaded
document contents. The `ErrorBoundary` logs only the error name, message and a
truncated component stack — never props, state or user data.
