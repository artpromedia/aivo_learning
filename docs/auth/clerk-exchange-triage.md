# Triage: Clerk verified the person, then AIVO wouldn't let them in

Every adult sign-in is TWO hops (ADR 0022): Clerk proves the identity, then
identity-svc exchanges that proof for an AIVO session. When someone gets past
the Clerk screens and is then stopped, the second hop failed — and the screen
they are looking at already narrows it to a handful of causes.

The failure copy is deliberately vague (design contract §8: enumeration-safe,
never "no such account"), so **the screen names the CLASS, this page names the
CAUSE**.

## 1. Read the screen

| What the adult sees | Contract state | HTTP from `POST /api/auth/clerk/session` |
|---|---|---|
| "Your session has expired" / back to sign-in | `unauthorized` | 401 twice (a token refresh was already retried) |
| "Let's double-check your account" | `collision` | 409 `identity_review` |
| "This account isn't available" | `account_unavailable` | 403 (other) |
| "Sign-ups are paused" | `signup_disabled` | 403 `signup_disabled` |
| "Use your school sign-in" | `legacy_only` | 403 `tenant_legacy_only` |
| **"We couldn't load your account details"** | `failed` / `unavailable` / `rate_limited` | **429, 5xx, a 15 s timeout, or a malformed 200** |

The bolded row is the only ambiguous one, because the client retries it three
times with backoff before showing the card. Everything else is already a
verdict.

## 2. One step that ends the ambiguity

Ask the person (or reproduce it yourself) to open DevTools → Network → the
`session` request, and read the **status code and the JSON body**. That request
is the bridge; its body is a one-word envelope. Since the bridge names every
fault it can hit, the body alone usually finishes the triage:

| Status + body | What actually failed | Fix |
|---|---|---|
| 502 `identity_unconfigured` | `IDENTITY_SVC_URL` is not set on the web deployment | `infra/k8s/web/base/svc-urls-configmap.yaml` is not reaching the pod |
| 502 `identity_unreachable` | The web pod could not reach identity-svc at all | identity-svc pods / service / network policy |
| 502 `identity_temporarily_unavailable` | identity-svc could not reach the **Clerk Backend API** | almost always the secret key — run the check in §3 |
| 503 `auth_provider_unavailable` | identity-svc is in `AUTH_PROVIDER=legacy` | the web app and identity-svc disagree about the rollout mode |
| 500 `session_write_failed` | The exchange SUCCEEDED; sealing `aivo_session` threw | `COOKIE_SECRET` (or `AUTH_SECRET`) is missing/placeholder on the web deployment — cookie-crypto fails closed in production |
| 500 `bridge_failed` | Anything else the bridge threw | the web pod log line `[clerk-session] bridge_failed: …` carries the message |
| 500 `exchange_failed` + `code` | identity-svc's resolution threw — `code` names the class | see the operator-code table below |
| 429 `rate_limited` | 30 exchanges/min for one Clerk subject, or 60/min per IP | usually a retry loop, not an attack |

Every one of those also writes a `[clerk-session] …` line to the web pod's
log, so `kubectl logs <web-pod> --since=15m | grep clerk-session` answers the
same question without the browser.

### 2b. Operator codes + the support reference (2026-08 incident hardening)

A 500 `exchange_failed` envelope now carries two extra fields:

- **`code`** — identity-svc's typed classification of the throw:

  | code | meaning | fix |
  |---|---|---|
  | `schema_missing` | migration `0228_clerk_adult_authentication` objects absent on this `DATABASE_URL` (Postgres 42P01/42703) | dispatch **migrations.yml**; `/ready` refuses readiness on the same gate; verify with `pnpm --filter @aivo/identity-svc run verify:clerk-schema -- --require-clerk` |
  | `db_permission` | service role lost privileges on a required relation (42501) | restore grants |
  | `db_unavailable` | connection/pool/startup class — genuinely transient | check Postgres capacity/network |
  | `clerk_key_invalid` | Clerk's Backend API **refused `CLERK_SECRET_KEY`** (a 401, or a 403 with a parsed Clerk error body) — revoked, mistyped, or another instance's key | reseed the key — §3 |
  | `resolution_error` | anything else | identity-svc error log (below) |

  `schema_missing`/`db_permission`/`clerk_key_invalid` are marked
  `deterministic: true` — the client shows the X.fault card immediately and
  never auto-retries them.

- **`ref`** (e.g. `AIVO-K4F7`) — shown on the user's fault card with a Copy
  button. It is a short hash of the request id, PII-free. To resolve it:
  `kubectl logs <identity-pod> --since=1h | grep <ref>` — the matching
  `clerk-exchange: identity resolution threw` line carries
  `name/message/code/table/constraint/faultCode/request_id`. The SAME
  x-request-id (and therefore the same ref) appears in the web pod's
  `[clerk-session] …` lines, because the bridge forwards its request id to
  identity-svc.

Prometheus mirrors: `clerk_exchange_fault_total{code}` (alerts
`ClerkExchangeDeterministicFault` — pages on first occurrence — and
`ClerkExchangeResolutionThrowing`) and `clerk_audit_append_failure_total`
(an audit-chain failure no longer converts a 409 into a 500, but it pages
ops via `ClerkAuditAppendFailing`).

## 3. When it points at the Clerk Backend API

Both of these mean token verification PASSED and the follow-up call to
`api.clerk.com` failed — the difference is whether Clerk *answered*:

- **500 `exchange_failed` + `code: clerk_key_invalid`** (deterministic) —
  Clerk answered and **refused the secret key** (401, or 403 with a parsed
  Clerk error body): revoked, mistyped, or another instance's key. Pages on
  first occurrence (`ClerkExchangeDeterministicFault`); the identity-svc log
  line `clerk-exchange: identity resolution threw` carries
  `status`/`clerkTraceId`.
- **502 `identity_temporarily_unavailable`** — Clerk did not clearly refuse:
  network failure, a Clerk 5xx/429, or an edge/WAF 403 with no Clerk body
  (Cloudflare blocks some datacenter callers before auth — the
  `clerk_verify_instance.py` User-Agent lesson). Sustained failures page via
  `ClerkBackendApiFailing`; each one logs
  `clerk-exchange: clerk backend api unavailable` with
  `status`/`clerkTraceId`/`code`.

In production the deterministic case is nearly always a **key that belongs to
a different Clerk instance or was rotated in the dashboard without reseeding
Vault**, because production verifies networkless (`CLERK_JWT_KEY` is mandatory
there), so the secret key is not exercised until this point — a dead key
produces working sign-in screens and a broken exchange, forever, with no boot
error. Adults who already hold an identity link keep signing in (resolution
path 1 needs no profile fetch), so **the aggregate error rate can stay low
while every NEW sign-up and first-time Clerk sign-in is stuck** — do not let a
quiet dashboard talk you out of the user report.

Run **Actions → "Seed Clerk secrets to Vault" → environment: production, mode:
check**. It verifies, before touching Vault, that the publishable key, the
secret key and the JWT key all describe one live instance
(`scripts/ops/clerk_verify_instance.py`), and names which one disagrees. It
prints no secret values. Reseed with the same workflow (mode: seed), or — when
Actions is unavailable — the break-glass single-field path
`scripts/ops/reseed-clerk-key.ps1 -Environment production -Bastion <host>`
(proves the key against the Backend API before writing, then force-syncs the
identity ExternalSecrets and restarts identity-svc).

The other cause is egress: identity-svc must be able to reach
`https://api.clerk.com`.

## 4. Metrics

```promql
sum by (reason) (increase(clerk_exchange_failure_total[2h]))
sum(increase(clerk_exchange_requests_total[2h]))
sum(increase(clerk_exchange_success_total[2h]))
```

Read them together, because **the failure counter only counts refusals
identity-svc itself issued**:

- `clerk_api_error` — §3.
- `internal_error` — resolution threw; identity-svc pod logs.
- `identity_review` — collisions (see §5), not an outage.
- `clerk_unconfigured` — 503; the service is in legacy mode.
- **requests ≈ successes while adults are still stuck** — identity-svc is
  fine and the failure is on the web bridge (§2: `session_write_failed`,
  `bridge_failed`) or in the browser. This is the case a `failure_total` query
  alone will tell you nothing about.

## 4a. "Your session expired" for a session that plainly is not

That copy is the `unauthorized` terminal state and nothing else: identity-svc
answered 401 twice, once after a forced Clerk token refresh. It means the token
itself was refused — signature, issuer, shape, or **freshness**.

Freshness is the one that bites. A Clerk session token lives **60 seconds**
(`exp - iat == 60` on a freshly minted token — measure it, do not assume), and
`MIN_REMAINING_SECONDS` in `verify.ts` refuses anything with less than that
much left. Set anywhere near 60 it refuses EVERY token, because `remaining` is
already 59 by the time a real request lands — a total, silent outage of the
Clerk door that looks exactly like an expired session. It is 5 s for that
reason; if you ever raise it, raise it against a measured token lifetime.

The other 401 causes are `issuer_mismatch` (the app's instance is not
`CLERK_ISSUER` — §3's check names it), `token_invalid` (a stale `CLERK_JWT_KEY`
after a dashboard rotation — also §3), and `wrong_token_type`. All of them land
in `clerk_exchange_failure_total{reason}`.

## 5. "Let's double-check your account" for someone who plainly has one

A verified email or phone that AIVO already holds is a **collision**, not a
signup — the exchange refuses with the generic 409 and writes a
`CLERK_IDENTITY_COLLISION` audit row, whatever `CLERK_MIGRATION_ENABLED` says.
That flag gates AUTO-LINKING, never collision detection: with it off, an
existing adult arriving through the Clerk door is reviewed rather than given a
second, empty account. (`users.email` carries only a non-unique `lower(email)`
index, so nothing in the database would have stopped the duplicate.)

So on production, which runs `CLERK_MIGRATION_ENABLED=false`, an existing adult
signing in through Clerk **before their identity link exists** lands here by
design. The two supported ways forward:

1. Create the link first — `pnpm auth:migrate:clerk` (migration runbook §4).
   This is the intended order, and it is what cutover step 6 does.
2. Or enable resolution — `CLERK_MIGRATION_ENABLED: "true"` in
   `infra/helm/aivo-service/values-production.yaml`, which lets a UNIQUE
   verified email/phone link a **PARENT** account on arrival. Staff and admin
   roles still never auto-link, and an ambiguous match still refuses. This is
   cutover step 6 action 3; do not flip it without reading that step's entry
   criteria.

Find the collisions waiting for a decision:

```sql
SELECT created_at, resource_id AS clerk_subject, details->>'kind' AS kind
FROM audit_events
WHERE event_type = 'CLERK_IDENTITY_COLLISION'
ORDER BY created_at DESC
LIMIT 50;
```

## 6. Mobile

The Expo app runs the same exchange through the cookieless passthrough
(`/api/auth/clerk/exchange`, which forwards to identity-svc verbatim and sets
no cookie) and lands in the same classes. Its interstitial carries per-phase
test IDs — `auth-exchange-loading`, `-failed`, `-terminal` — plus a
`auth-exchange-reason-<reason>` marker on a terminal refusal, so a failing E2E
run names the outcome in the hierarchy dump instead of only timing out. The
reasons are the seven in `ExchangeTerminal` (`apps/mobile/src/screens/
ClerkAuth.tsx`): `account_deactivated`, `tenant_suspended`,
`tenant_legacy_only`, `signup_disabled`, `account_unavailable`, `forbidden`,
`unauthorized`.

`auth-exchange-reason-unauthorized` means the exchange answered 401 twice (once
after a forced Clerk token refresh). That is a token problem and NOT a cause by
itself — take it to §2 with the same table. Note that native sessions carry no
`azp` claim at all and are accepted on purpose; the reasoning is in
`services/identity-svc/src/lib/clerk/verify.ts`.
