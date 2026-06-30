# Mobile security & tenant isolation

The super-app preserves the same security properties as web because it shares the
same backend and API contract. The server is authoritative; the client never
enforces permissions on its own.

## What's in place

- **Token storage**: bearer token + minimal user JSON in `expo-secure-store`
  (`apps/mobile/src/auth.ts`), not AsyncStorage. Cleared on logout.
- **Auth header injection**: `setAuthHeaderProvider` adds `Authorization: Bearer …`
  to every shared `api.*` call; web uses an httpOnly cookie instead — same backend
  verification path.
- **Learner PIN**: verified server-side (`/api/bff/identity/.../pin-login`) with
  identity-svc's authoritative lockout; no plaintext PIN stored on device.
- **Tenant isolation**: every learner-scoped read/write runs inside the backend's
  RLS + per-learner grant checks. A principal scoped to learner A gets nothing on
  learner B regardless of client.
- **RBAC**: roles/permissions come from the signed JWT; the mobile shell's
  role-gating is UX only — routes re-authorize server-side.
- **No secrets in source**: backend base URL via `EXPO_PUBLIC_API_URL`; no service
  keys in the app bundle.

## Invariants to uphold (and test)

1. No cross-tenant data via guessed IDs (server-enforced; add contract tests).
2. No role escalation from client state — flipping the local role must not grant
   server access.
3. No hidden admin routes reachable from mobile (admin consoles are web-only).
4. No plaintext PIN or invitation token persisted or logged on device.
5. Revoked access takes effect immediately on the next request (no stale grant).
6. Billing/subscription detail is hidden from teachers/caregivers/therapists
   unless explicitly permitted.
7. Shared invitations never expose siblings or unrelated learners.
8. Logout clears the token + user from SecureStore and in-memory state.

## Gaps / hardening backlog

- **Deep-link token handling**: validate server-side, never trust the URL; stash
  pending tokens in memory only (not persisted). See
  [deep linking](./mobile-deep-linking.md).
- **Unauthorized-access contract tests**: add tests asserting a mobile bearer
  token scoped to one tenant is rejected on another tenant's resources.
- **At-rest cache**: if any learner data is cached for offline, mark it stale and
  avoid persisting sensitive fields; do not queue sensitive mutations
  (invitation accept, PIN regen, billing, access changes) offline.
- **Jailbreak/root + screenshot considerations** for learner PII — evaluate per
  platform if required by the privacy review.
