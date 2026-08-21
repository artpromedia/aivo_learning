# Outage analysis: every sign-in method stuck on "Almost there" (2026-08-21)

Status: classified to the envelope class from outside; the one confirming
operator step is §3. Prepared on branch
`claude/dashboard-oauth-login-issue-emjkk1`.

## Report

Production (`app.aivolearning.com`): Google, Microsoft, Apple, **password and
SMS** sign-ins all end on the exchange interstitial's X.failed card — "Almost
there … Identity confirmed ✓ / Family and school access — couldn't load ⚠ /
Attempt 4 of 4 — we retried 3 times for you already." Reproduced across
browsers, screenshots on `/signin/callback/complete` (OAuth) and
`/signin/email/verify` (code). Method-independence rules the providers out:
every method mints a valid Clerk session and dies at the SAME second hop, the
context exchange (`POST /api/auth/clerk/session`).

## Binding to the deployed build

| fact | value | source |
|---|---|---|
| Deployed SHA | `1d4da3b36b1f791432e4dd1ba7c18f9bd494fe0e` | `GET /api/health` → `data.sha`, 2026-08-21T17:56Z |
| That SHA includes the 500-incident remediation | yes — `1c4f585` (typed fault codes, deterministic flags, readiness gates) is an ancestor | `git log` |
| Web bridge readiness | `{"ok":true,"mode":"dual","problems":[],"warnings":[]}` | `GET /api/ready` |

So the web tier's boot contract holds (cookie seal, `IDENTITY_SVC_URL`,
publishable key, capability manifest), and the typed-envelope machinery is
LIVE. That makes the card itself diagnostic.

## What the card proves (elimination by contract)

The client state machine (`clerk-exchange-client.ts`) auto-retries ONLY
transient classes; the screenshot shows 3 auto-retries burned. At the deployed
build that eliminates:

- **401 paths** — would render "Your session expired", not this card. So
  identity-svc VERIFIED the Clerk token (networkless, `CLERK_JWT_KEY`).
- **Deterministic faults** (`session_write_failed`, `bridge_failed`,
  `identity_unconfigured`, `identity_unreachable`, `exchange_failed` with
  `schema_missing`/`db_permission`) — all marked `deterministic: true` by the
  deployed bridge/identity-svc → X.fault card with a support ref, ZERO
  auto-retries. Not what users see. (Also clears migration 0228: missing
  schema would be `schema_missing`, and identity-svc `/ready` gates on it.)
- **403/409/429-exhausted states** — different cards entirely.

Remaining candidates, all rendering exactly this card:

1. **502 `identity_temporarily_unavailable`** — identity-svc verified the
   token, then its Clerk **Backend API** call failed
   (`resolveClerkIdentity` → `fetchProfile`). Hits EVERY adult without an
   `identity_links` row — every first-time Clerk sign-in and sign-up, every
   method — while already-linked adults keep signing in (path 1 needs no
   profile fetch), keeping aggregate error dashboards quiet.
2. 500 `exchange_failed` + `code: db_unavailable` / `resolution_error`.
3. Per-attempt 15 s timeouts (identity-svc hanging).

## Leading cause (unconfirmed from outside; §3 confirms in one step)

Candidate 1 with a **dead `CLERK_SECRET_KEY`** — revoked, rotated in the
dashboard without reseeding Vault, or another instance's key. Why it leads:

- The SAME fault class took staging down THE SAME DAY: deployed commit
  `1d4da3b`'s message — "the fault class this outage was made of: Vault held
  a revoked key while sign-in kept working and every exchange 502d."
- `docs/auth/clerk-exchange-triage.md` §3 documents the trap: production
  verifies session tokens networkless, so a dead secret key produces working
  sign-in screens ("Identity confirmed") and a broken exchange, forever, with
  no boot error.
- DB trouble (candidates 2/3) is weakened by `/api/health` reporting
  `db: "ok"` from the web tier, and would also break LINKED adults — a much
  louder outage than one user report.

## §3 — Confirm and fix (operator, in order)

1. **Actions → "Seed Clerk secrets to Vault" → environment: production,
   mode: check.** Names which of publishable/secret/JWT key disagrees with
   the live instance, prints no secret values.
2. If the secret key is refused → **reseed it** (same workflow, mode: seed;
   break-glass path per triage §3 — production Vault path
   `secret/aivo-prod/identity`), force-sync the identity ExternalSecrets,
   restart identity-svc.
3. If the keys agree, read the ground truth:
   - `kubectl logs <identity-pod> --since=2h | grep "clerk backend api unavailable\|identity resolution threw"`
   - `sum by (reason) (increase(clerk_exchange_failure_total[2h]))` — a
     `clerk_api_error` stream is candidate 1; then check identity-svc egress
     to `https://api.clerk.com`.
   - `sum by (code) (increase(clerk_exchange_fault_total[2h]))` — candidates
     2/3.
4. Verify: a fresh sign-in completes; `clerk_exchange_success_total`
   resumes; the affected user's methods all work (their Clerk identity is
   intact — nothing to restore).

## Hardening shipped on this branch

At the deployed build a refused key is indistinguishable from a Clerk outage:
presented to users as "try again in a moment" forever, cause swallowed by the
catch, no alert below the 5 % aggregate threshold. This branch makes the
class visible and truthful:

- identity-svc: a Backend API **401 (or 403 with a parsed Clerk body)** now
  classifies `clerk_key_invalid` — deterministic `500 exchange_failed`
  envelope (`deterministic: true`, support ref) → the client shows the
  X.fault card with the reference and stops auto-retrying; pages on first
  occurrence (`ClerkExchangeDeterministicFault`). Genuinely ambiguous
  failures (network, Clerk 5xx/429, edge/WAF 403 with no Clerk body) keep
  the retryable 502 contract — but now log
  `clerk-exchange: clerk backend api unavailable` with
  `status`/`clerkTraceId`/`code` instead of vanishing.
- New sustained alert `ClerkBackendApiFailing` on
  `clerk_exchange_failure_total{reason="clerk_api_error"}` — the signal the
  5 %-aggregate alert structurally missed while linked adults kept signing
  in.
- Triage doc §2b/§3 updated; web client treats `code: clerk_key_invalid` as
  deterministic even if a proxy strips the boolean flag.
- Validation: identity-svc suite 592/592 against PostgreSQL 16.13 (full
  migration journal applied from empty; `verify:clerk-schema --require-clerk`
  exit 0), including new coverage: Backend-API 401 → deterministic
  `clerk_key_invalid`; WAF-style bare 403 → still transient 502.

## PII statement

No email, phone, OTP, token, child data, or Clerk subject appears in this
document. Probes were unauthenticated GETs of `/api/health` and `/api/ready`.
