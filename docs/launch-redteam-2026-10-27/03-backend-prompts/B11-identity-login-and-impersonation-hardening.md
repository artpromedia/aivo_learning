# [B11] identity-svc: login lockout, trusted client IP, reset throttle, impersonation consent and store

## Gaps closed
- G-022 No per-account login lockout; limiter keyed on spoofable `cf-connecting-ip`; forgot-password unthrottled (P1)
- G-021 Impersonation consent for minors taken from the request body (P1)
- G-057 Impersonation session store in-memory; stop does not revoke; any user can stop any session (P2)
- G-058 (identity half) `/oidc/rotate` fails open when `INTERNAL_SERVICE_TOKEN` unset (P2)

## Prerequisites
B06 (consent ledger writes authorized, so reading it for impersonation consent is meaningful).

## Context
identity-svc is the custom RS256 IdP (access 15 min, learner 2 h; refresh 30 d, hashed in `sessions`). Password login `POST /api/auth/login` (`services/identity-svc/src/routes/auth.ts:999-1161`), admin-login and district-login have no failed-attempt counter or lockout; MFA and learner PIN do (`services/mfa-lockout.ts`, `services/learner-pin.ts`). The global limiter (300/min) keys on the raw `cf-connecting-ip` header (`src/index.ts:368-373`) and `trustProxy: true` (`:271`) trusts `X-Forwarded-For` wholesale, so any request that reaches the origin without Cloudflare rewriting that header gets a fresh bucket. `POST /api/auth/forgot-password` (`auth.ts:2348-2412`) has no route limit or per-email cooldown. `@aivo/rate-limit` (Postgres-backed) already exists.
Impersonation: `src/lib/impersonation-wiring.ts:76-87` `resolveConsent` returns body booleans (`subject_consent`, `guardian_consent`, `open_incident`, `platform_override`) as verified facts. The session store `src/lib/impersonation-store.ts:72-77` is a process-local Map; `/api/impersonation/stop` (`routes/impersonation.ts:271-296`) lets any authenticated user stop any session id and does not invalidate the signed token, which stays valid until `imp_exp` (≤ 30 min). `routes/oidc-provider.ts:284-290` compares `x-service-token` to an env var that may be undefined (`undefined !== undefined` is false, so a missing header passes).

## Files to read first
1. `services/identity-svc/src/index.ts` (rate limit, trustProxy, boot env)
2. `services/identity-svc/src/routes/auth.ts` (login variants, forgot-password)
3. `services/identity-svc/src/services/mfa-lockout.ts` (pattern to mirror)
4. `packages/rate-limit/src`
5. `services/identity-svc/src/lib/impersonation-wiring.ts`, `impersonation-store.ts`, `lib/impersonation.ts`, `routes/impersonation.ts`
6. `services/identity-svc/src/routes/oidc-provider.ts`; `src/routes/internal-roster.ts:37-40` (fail-closed token pattern)
7. `infra/k8s/overlays/hetzner/*ingress*.yaml` (does ingress set or strip `cf-connecting-ip`?)
8. `packages/db/src/schema` for `impersonation_sessions` (table exists per the DB inventory)

## Required changes
1. Trusted client IP: add `clientIp(request)` that returns `cf-connecting-ip` only when the socket peer is in a configured trusted CIDR list (`TRUSTED_PROXY_CIDRS`, default: the ingress pod CIDR plus Cloudflare published ranges loaded from a committed file), else the socket address. Use it in the limiter key and in audit rows. Set `trustProxy` to that CIDR list instead of `true`.
2. Per-account lockout: on password-login failure increment a counter keyed `(lower(email), tenant)` in `@aivo/rate-limit`; after 5 failures in 15 minutes, lock for 15 minutes, doubling per subsequent lock up to 24 h; per-IP counter 50 failures per 15 minutes. Locked → `429 { code: "auth.locked", retryAfterSeconds }` with `Retry-After`, same body whether or not the account exists. Successful login resets the account counter. Admin and district login share the counter. Emit audit `auth.lockout` and notify the account owner by email once per lock via the comms internal route.
3. Forgot-password: per-email cooldown 60 s and 5 per hour; per-IP 20 per hour; response stays enumeration-safe `202` even when throttled (do not send the email).
4. Impersonation consent: resolve `hasGuardianConsent` from the consent ledger (data-governance internal read, type `support_access` or the purpose defined there; add the purpose if absent, coordinated in `consent-store.ts`), `hasSubjectConsent` likewise for adult subjects, `hasOpenIncident` from admin-svc incidents. Ignore body flags in production; keep them only behind `NODE_ENV=test`.
5. Impersonation store: implement a Postgres-backed store over `impersonation_sessions`; make `/stop` require the session's operator or a platform admin; on stop write `revoked_at`; add a check in the shared token verifier path used by identity-svc (and export a helper `isImpersonationRevoked(jti)` for B12 to use in other services, with a 30 s cache).
6. `/oidc/rotate`: use `matchesInternalServiceToken`; 503 when the token is unconfigured.

API contract changes (paste into F05):
```
POST /api/auth/login | /api/auth/admin-login | /api/auth/district-login
  429 { "code": "auth.locked", "retryAfterSeconds": <int> } + Retry-After
POST /api/auth/forgot-password
  always 202 { "status": "accepted" } (unchanged shape)
```

## Constraints
- Do not change token formats or lifetimes.
- Do not change Clerk exchange behavior.
- Migrations additive and reversible with down files.
- No new dependencies.
- Tests: `tsx --test tests/*.test.ts` after `@aivo/db` migrate.

## Tests to write
`services/identity-svc/tests/login-lockout.test.ts`: 5 failures → 6th attempt 429 even with correct password; unknown email gets identical 429 after 5; lock expires; success resets; spoofed `cf-connecting-ip` from an untrusted peer does not change the bucket.
`services/identity-svc/tests/forgot-password-throttle.test.ts`: second request within 60 s sends no email and returns 202.
`services/identity-svc/tests/impersonation-consent-ledger.test.ts`: body `guardian_consent: true` with no ledger row → refused; ledger row → allowed.
`services/identity-svc/tests/impersonation-store-db.test.ts`: session started on instance A is stoppable on instance B; non-operator stop → 403; revoked jti reported by helper.
`services/identity-svc/tests/oidc-rotate-fail-closed.test.ts`.

## Verification commands
```
pnpm --filter @aivo/identity-svc test
pnpm --filter @aivo/identity-svc exec tsc --noEmit
pnpm db:check:down
cd e2e && npx playwright test tests/auth-rbac.spec.ts --project=api
```

## Definition of done
- All verification commands pass.
- Credential stuffing against one account is locked after 5 tries regardless of forwarded headers; impersonation of a minor requires a ledger record.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B11`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. Report what the ingress actually does with `cf-connecting-ip`.
