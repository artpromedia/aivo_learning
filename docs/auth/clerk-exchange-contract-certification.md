# Exchange → Dashboard contract: certification state

Companion to `clerk-session-exchange-500-incident.md` (evidence +
classification) and the design handoff `design_handoff_exchange_contract/`
(docs 01–10). This page tracks WHAT IS PROVEN, WHERE, and WHAT REMAINS
GATED for the "verified Clerk identity → valid AIVO session → correct
dashboard" journey, per workstream 8.

Deployed SHA at incident analysis: `5e1aba4d1d7b` (via `/api/health` `sha`).
Every live-production claim below must be re-bound to the THEN-deployed SHA
before being quoted as certification evidence — `/api/health` and
`/api/ready` both return it.

## Hermetic proof (runs in CI, no staging credentials)

| contract item | proof |
|---|---|
| 12-state failure taxonomy (platform_surface_required added by red-team WS-R1), retry classes, deterministic 0-retry, Retry-After single retry, malformed-200, 401-refresh-once | `apps/web/src/lib/auth/__tests__/clerk-exchange-client.test.ts` |
| never-stranded render matrix: every state → navigation or typed card with focusable primary; fault card immediate with copyable ref and internal codes NEVER in the DOM; truthful attempt caption; replace-never-push + refresh; offline auto-resume; rate countdown; review entry card; per-state focus + live-region semantics | `apps/web/src/components/auth/clerk/ExchangeRunner.state-matrix.test.tsx` (29 tests) |
| auth-route session guard redirects forward per role | `apps/web/src/lib/auth/__tests__/route-guard.test.ts` |
| reason/class enums closed under hostile server envelopes; allowlist agreement | `apps/web/src/lib/auth/__tests__/exchange-analytics-states.test.ts` + `auth-analytics-fuzz.test.ts` |
| support reference derivation identical both tiers (`AIVO-QVAB` vector) | `apps/web/src/lib/auth/__tests__/support-ref.test.ts`, `services/identity-svc/tests/support-ref.test.ts` |
| session-bridge readiness contract (cookie seal round trip, IDENTITY_SVC_URL, publishable key, provider mode, manifest posture) | `apps/web/src/lib/auth/__tests__/readiness.test.ts` |
| production fail-closed cookie secret (the session_write_failed trigger) | `apps/web/src/lib/auth/__tests__/cookie-crypto-fail-closed.test.ts` |
| apex/www → app 308, query allowlist, PII params stripped, POST never redirected, locale prefix preserved | `apps/web/src/lib/auth/__tests__/canonical-host.test.ts` |
| identity-svc typed fault envelope (`code`/`deterministic`/`ref`), x-request-id adoption, audit-failure → 409 not 500, 429 retry-after | `services/identity-svc/tests/clerk-exchange.test.ts` (DB-free lane + DB-gated lane) |
| Clerk schema gate reporting + caching | `services/identity-svc/tests/schema-readiness.test.ts` |
| operator adoption CLI decision layer (all refusals, evidence gating, idempotence) | `services/identity-svc/tests/clerk-migrate-planner.test.ts` |
| 0228 forward + rollback round trip against an isolated PG16 | executed 2026-08-21, transcript in `clerk-session-exchange-500-incident.md` |
| cohort resolution matrix (linked/ledger/invite/JIT/collision/staff/bootstrap-race) | `services/identity-svc/tests/clerk-exchange.test.ts` (DB-gated; CI applies the full journal first) |

Executed 2026-08-21 on this branch against an isolated PostgreSQL 16 with the
full 229-migration journal applied: the complete identity-svc suite — 589
tests, 0 failures, 0 skipped — including the 31-test Clerk exchange matrix
with the new `{error, ref}` envelopes, fault codes, x-request-id adoption,
and audit-failure→409 semantics. Not a typecheck-only claim.

## Deployment refusals (fail before users can)

| refusal | mechanism |
|---|---|
| missing/placeholder COOKIE_SECRET | web-learner readinessProbe → `/api/ready` (rollout stalls); reusable-deploy secret-length gate after ES sync |
| missing 0228 schema | identity-svc readinessProbe → `/ready` (helm per-service values); `verify-identity-schema` job on both deploy pipelines (`reusable-db-migrate.yml verify_only`); boot log names missing objects |
| ConfigMap drift (AUTH_PROVIDER / IDENTITY_SVC_URL) | `scripts/ci/verify-rendered-web-env.mjs` |
| canonical-host regression | `scripts/smoke/smoke-host-routing.sh` consuming `ci/components.json hostPathRedirects` (REQUIRED) |
| silent post-deploy auth-bridge hole | `scripts/smoke/smoke-all.sh` REQUIRED deep checks on `/api/ready` + `/ready` |
| first deterministic fault in production | Prometheus: `ClerkExchangeDeterministicFault` (identity tier), `IdentityBridgeDeterministicFault` (web tier) — page on first occurrence |

## Live staging certification — PROVISIONING-GATED (owner: e2e-platform)

The Clerk journey matrix (`e2e/tests/staging/clerk-adult-journeys.spec.ts`,
now 21 journeys — J19 adds the live staff-no-auto-link refusal, J20 the Clerk platform-surface handoff, J21 the legacy district-door containment) is wired into
deploy-staging behind gates that are NOT yet provisioned, so it has never
executed against a deployed staging SHA. Two further live lanes ship with
this branch under the `staging-contract-chromium` project:
`canonical-host.spec.ts` (apex→app 308 hops + PII-free-URL fuzz, gated on
`STAGING_APEX_URL` until apex DNS exists) and `exchange-contract-live.spec.ts`
(the handoff's 10 acceptance describes — live rows implemented, mock-only
rows kept as loud `fixme`s each naming the hermetic suite that proves them).
Required to light the matrix up:

1. `STAGING_FIXTURE_AUTH_TOKEN` (repo secret) — fixture/seed API token.
2. `STAGING_CLERK_TEST_MODE=1` (repo variable) — Clerk test-mode codes
   (+clerk_test / 424242) on the staging instance.
3. `E2E_CLERK_MIGRATED_EMAIL` / `_PASSWORD` — a migration-CLI-imported legacy
   test adult (J1 imported-password journey).
4. `STAGING_CLERK_SMS_JOURNEY=1` + Clerk SMS test configuration (J12).
5. `app.staging.aivolearning.com` DNS + origin-cert SAN (ingress rule now
   exists in-repo) so the canonical host is rehearsed pre-production.

Until provisioned, the lane FAILS the staging deploy unless the
`STAGING_CLERK_MATRIX_WAIVER` repository variable records an explicit,
summary-published operator waiver (deploy-staging.yml; red-team P1-4) and the
closure doc `clerk-adult-auth-closure.md` gate 3 remains open. The workstream-8
browser scenarios map to journeys J1–J21 (see the spec header); "missing
COOKIE_SECRET refusal" and "missing migration refusal" are deployment-refusal
tests by nature and are certified by the gates table above, not by a staging
browser run (staging holds real secrets/schema).

## CLERK_MIGRATION_ENABLED=true — prepared, NOT applied

The one-line change is documented in
`infra/helm/aivo-service/values-production.yaml` (MIGRATION block) with its
entry gates: dry-run cohort report reviewed, collisions triaged
(`pnpm auth:migrate:clerk` dry-run against production DATABASE_URL),
targeted adoption proven (`--user --adopt-clerk-user`, dry-run first),
staging journey matrix EXECUTED (gates above), rollback rehearsed
(`clerk-rollback-runbook.md`). Apply in one commit that flips this value and
nothing else.

## CLERK_AUTHORIZED_PARTIES — two-phase tighten

Phase 1 (this branch): apex/www auth paths 308 to the app host; apex/www stay
in the azp list so existing apex-origin sessions keep exchanging. Phase 2
(next release, prepared in the values files): tighten to the app host only.

## Required acceptance result (incident account) — operator checklist

Run AFTER deploying this branch and confirming `/api/health` sha matches:

1. `https://app.aivolearning.com/signin` → enter the existing email → verify
   the Clerk code.
2. Expect POST `/api/auth/clerk/session` → 200 with `Set-Cookie:
   aivo_session=…; HttpOnly; Secure; SameSite=lax` (DevTools), user id = the
   existing AIVO UUID, `next` = the authorized dashboard route.
3. If it still answers 500: the body now carries `code` + `ref`; grep
   identity-svc logs for the ref (`clerk-exchange: identity resolution
   threw`) — `code=schema_missing` means run migrations.yml (the deploy gate
   should have refused this state already).
4. Verify Back does not re-enter `/signin/*`, refresh keeps the dashboard,
   sign-out clears both sessions (`clerk-session-gate` behavior).
