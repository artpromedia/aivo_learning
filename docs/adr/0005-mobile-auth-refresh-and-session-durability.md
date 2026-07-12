# ADR 0005 — Mobile auth refresh: native refresh-token bridge, single-flight, fail-closed

**Status:** Accepted — implemented on `claude/prompt-implementation-kw09an`
**Context tags:** identity, mobile sessions, token refresh, SecureStore, fail-closed
**Relates to:** `docs/mobile-web-super-app-parity-audit.md` (auth-durability P0 cluster),
[ADR 0002](./0002-invitation-and-provisioning-model.md).

## Question

Adult access tokens live 15 minutes and learner PIN tokens 2 hours; identity-svc's
`POST /api/auth/refresh` read the refresh token exclusively from an httpOnly
cookie that never reaches a device (the BFF strips `Set-Cookie`), and mobile
`restoreSession()` rehydrated expired tokens unchecked — sessions silently died
mid-lesson. How does mobile get durable sessions without weakening web's
cookie model?

## Answer

**Bridge the existing refresh flow to native callers; do not fork it.**

- identity-svc: token-issuing flows (`login`, `pin-login`, `verify-mfa`,
  `accept-invite`) additionally return the refresh token in the JSON body
  **only** when the caller sends `x-aivo-client: native`; `/api/auth/refresh`
  accepts `{ refreshToken }` in the body **only when no cookie is present**.
  Both transports funnel into the single existing hash → sessions-table →
  gating code path. Web responses are byte-identical without the header.
- Web BFF `/api/auth/token` forwards the native header and passes
  `refreshToken` through for native callers only.
- Mobile (`apps/mobile/src/auth.ts`): persists `aivo.refreshToken` in
  SecureStore; `refreshAccessToken()` is **single-flight** (concurrent callers
  share one in-flight promise) and **fail-closed** — 401/403 clears the whole
  session (signOut semantics); network/5xx errors return false WITHOUT
  clearing, preserving the session for retry. `ensureFreshToken()` refreshes
  lazily inside a 60-second expiry window (no timers); `restoreSession()`
  never returns a dead session. The app re-checks on every AppState `active`
  transition and returns to Login when the session is terminally expired.

## Consequences

- Normal-length learner activity survives token expiry, app kill, and
  backgrounding; a revoked session is enforced at the next refresh.
- No tokenless session path remains anywhere in the mobile app (the demo
  `login()`/`loginLearner()` context entries are deleted; the signed-out
  learner picker runs on device-remembered family display data with real
  server-side PIN verification).
- Known follow-up (pre-existing, unchanged by design): the shared refresh
  path mints a 15m users-table token, so a refreshed LEARNER session lacks the
  `learnerId` claim pin-login's original token carried; endpoints keying on
  that claim need a follow-up before learner sessions rely on refresh beyond
  the 2h PIN token.
- Pinned by 3 mobile source-contract tests and 6 DB-backed identity-svc tests
  (`services/identity-svc/tests/refresh-body.test.ts`).
