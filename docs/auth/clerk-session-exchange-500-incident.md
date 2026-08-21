# Incident evidence: POST /api/auth/clerk/session → HTTP 500

Status: classified — `exchange_failed` (identity-svc resolution throw), sanitized evidence below.
Prepared: 2026-08-21 (UTC), on branch `claude/clerk-session-exchange-500-ctzltq`.

## Binding to the deployed SHA

Production is NOT running current main. Evidence captured live:

| fact | value | source |
|---|---|---|
| Deployed SHA | `5e1aba4d1d7ba111ecf20ccd24341e1f2a121bdf` | `GET https://app.aivolearning.com/api/health` → `data.sha`, 2026-08-21T03:24:48Z |
| Repo main at analysis time | `22f2a3e8db63528ccd40941d71fb90d4c0bd1e7e` | `git rev-parse origin/main` |
| Delta deployed→main | `services/identity-svc/src/routes/clerk-exchange.ts` (+21 −1, commit `bc06d54` — post-incident cause logging) and ai-svc test files only | `git diff --stat 5e1aba4..22f2a3e` |
| Web bridge route at deployed SHA | byte-identical to main (`apps/web/src/app/api/auth/clerk/session/route.ts`) | `git diff 5e1aba4 22f2a3e -- <path>` (empty) |

Every code citation below was verified against `5e1aba4` (the deployed build).

## Reproduction (safe, unauthenticated — no account, no credentials)

1. `POST https://app.aivolearning.com/api/auth/clerk/session` with `{}` and no
   Clerk session → **401 `{"error":"unauthorized"}`**
   (`x-clerk-auth-status: signed-out`). The authenticated leg of the incident
   requires a live Clerk session and was NOT replayed against production from
   this environment; the classification below is derived from the deployed
   code's exhaustive exit map plus the safe probes.
2. `GET https://app.aivolearning.com/signin?plan=pro&returnTo=/parent/home` →
   `200` with `Set-Cookie: aivo_auth_state=…; HttpOnly; Secure; SameSite=lax`.
3. `GET https://aivolearning.com/signin` → **200 on the apex host** (no
   canonical redirect — host-drift evidence for workstream 4;
   `x-middleware-rewrite: /signin` shows the same web-learner Next.js app
   serves the apex).

No request id / correlation reference was recoverable from the outside at the
deployed SHA: the deployed bridge and identity-svc emit no `x-request-id`
response header and no in-body reference (fixed on this branch — see
"Remediation" below). Production pod logs and Clerk exchange metrics require
operator access and are listed as the confirming step for the on-call runbook.

## Classification: `exchange_failed`

The deployed bridge (`apps/web/src/app/api/auth/clerk/session/route.ts@5e1aba4`)
returns a JSON envelope on EVERY exit. Its complete 5xx surface:

| envelope | status | trigger |
|---|---|---|
| `identity_unconfigured` | 502 | `IDENTITY_SVC_URL` unset — checked BEFORE auth |
| `identity_unreachable` | 502 | fetch to identity-svc failed |
| `identity_temporarily_unavailable` | 502 | identity-svc's own 502 (Clerk Backend API) |
| verbatim identity-svc body | = upstream (500 = `exchange_failed`) | identity-svc 5xx passthrough |
| `session_write_failed` | 500 | cookie seal threw after a SUCCESSFUL exchange |
| `bridge_failed` | 500 | any other throw in the handler |
| `auth_provider_unavailable` | 503 | `AUTH_PROVIDER=legacy` |

Elimination, each step tied to live evidence:

- **`auth_provider_unavailable` (503)** — ruled out: probe 1 returned 401, and
  the mode check precedes it; production runs `AUTH_PROVIDER=dual`
  (`infra/helm/aivo-service/values-production.yaml`).
- **`identity_unconfigured` (502)** — ruled out: that check runs BEFORE the
  Clerk auth check; an unset `IDENTITY_SVC_URL` would have answered 502 to
  probe 1 instead of 401. Also, the incident status was 500, not 502.
- **`session_write_failed` (500)** — ruled out: probe 2 proves the deployed
  web pod signs the `aivo_auth_state` cookie, and that signature path
  (`encodeAuthState` → `sessionSecret()`, `signed-return.ts` /
  `cookie-crypto.ts`) is the exact key resolution `sealSession` uses; in
  production `sessionSecret()` throws on a missing/placeholder
  `COOKIE_SECRET`/`AUTH_SECRET` for BOTH paths equally. The secret is present
  and non-placeholder.
- **`bridge_failed` (500)** — implausible: every throwing operation in the
  handler is individually caught and mapped (body parse, auth state decode,
  exchange fetch, cookie write, audit mirror); the backstop exists for the
  unknown-unknown only.
- **identity-svc 500 passthrough (`exchange_failed`)** — the remaining and
  matching candidate. At the deployed SHA,
  `services/identity-svc/src/routes/clerk-exchange.ts` answers
  `500 {"error":"exchange_failed"}` from exactly one producer:
  `resolveClerkIdentity(...).catch(() => null)` — an identity-resolution
  THROW with the cause swallowed (throws elsewhere hit the app error handler
  and answer `{"error":"Internal Server Error"}` instead, a different body).
  The client state machine maps that 500 to the transient `failed` state and
  renders the "Almost there" exchange-failed interstitial — precisely the
  incident presentation.

Corroboration: the first post-incident commit on main (`bc06d54`,
2026-08-20) adds cause logging to exactly this catch, and its message states
the triage finding: "The Clerk exchange route caught resolution failures with
`.catch(() => null)` and answered 500 exchange_failed … the underlying
exception reached no log at all."

### Sub-cause (requires production log confirmation)

Inside `resolveClerkIdentity` at the deployed SHA, the evidenced throw classes,
most→least plausible for a pre-Clerk adult with `CLERK_MIGRATION_ENABLED=false`:

1. **Missing 0228 schema objects** — the FIRST statement of every exchange
   selects `identity_links` including the 0228-added `issuer`/`status`/
   `migration_source` columns → Postgres `42P01`/`42703` on every request if
   migration `0228_clerk_adult_authentication` (newest journal entry,
   authored ~1 day before cutover) was never applied to the production
   `DATABASE_URL`. Production migrations are a separately-dispatched manual
   workflow; no deploy-path gate forced it.
2. **Audit append failure on the collision path** — with migration OFF, every
   known pre-Clerk adult's exchange traverses `auditCollision`, which awaited
   `appendAudit` WITHOUT a catch at the deployed SHA: any audit-chain error
   converts the contract's 409 `identity_review` into this 500.
3. Driver/permission/connection errors (`42501`, `08xxx`, pool exhaustion).

The deployed build cannot distinguish these from logs (that is the incident's
own diagnostic hole). First operator action after deploying this branch: read
the `clerk-exchange: identity resolution threw` error log (fields
`name/code/table/constraint/faultCode/ref`) and/or run
`pnpm --filter @aivo/identity-svc run verify:clerk-schema -- --require-clerk`
against the production `DATABASE_URL`.

### PII statement

No email, phone, OTP, Clerk token, session token, child data, or Clerk subject
appears in this document or was captured during reproduction. Probes used
empty bodies and no credentials; cookie values were redacted at capture.

## Migration 0228 forward + rollback proof (isolated database)

Executed 2026-08-21 against a fresh PostgreSQL 16.13 instance (empty database,
repository tooling only — no ad hoc SQL):

1. `pnpm --filter @aivo/db run db:migrate` — applied the FULL journal (229
   migrations) cleanly from empty; `drizzle.__drizzle_migrations` count = 229.
2. `pnpm --filter @aivo/identity-svc run verify:clerk-schema -- --require-clerk`
   → exit 0, "all 0228_clerk_adult_authentication objects present".
3. `pnpm --filter @aivo/db run db:migrate:down -- --steps 1 --yes` — rolled
   back `0228_clerk_adult_authentication` (10 statements, 17 ms), database
   left at `0227_iep_ingestions`.
4. verify script → **exit 1**, naming exactly: `clerk_migration_ledger`,
   `user_contact_methods`, `clerk_webhook_events`, `identity_links.issuer`,
   `identity_links.status`, `identity_links.migration_source`,
   `tenants.auth_provider` — i.e. the gate reports precisely the state
   hypothesized for production at incident time.
5. `db:migrate` again → re-applied only 0228; verify → exit 0.

## Remediation shipped on this branch

- identity-svc: typed operator codes (`schema_missing`/`db_permission`/
  `db_unavailable`/`resolution_error`) + support reference (`ref`) on refusal
  envelopes; resolution-throw logging through the REAL logger (Fastify runs
  `logger: false`, so the `req.log` line added in `bc06d54` was a no-op);
  audit-append failures no longer convert typed outcomes into 500s;
  `/ready` refuses readiness when Clerk is enabled and 0228 objects are
  missing; first-occurrence Prometheus alerts.
- web: `/api/ready` boot/readiness contract (cookie-seal round trip,
  IDENTITY_SVC_URL, publishable key, provider mode, manifest posture);
  x-request-id threading browser→bridge→identity-svc; deterministic faults
  never auto-retried client-side and render the X.fault card with the
  support reference; apex/www auth paths 308 to app.aivolearning.com.
