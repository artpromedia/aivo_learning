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
deploy-staging behind provisioning gates. Historical runs are not proof for a
new candidate: verify the exact SHA, run ID and latest attempt. Two further live lanes ship with
this branch under the `staging-contract-chromium` project:
`canonical-host.spec.ts` (apex→app 308 hops + PII-free-URL fuzz, gated on
`STAGING_APEX_URL` AND `STAGING_APEX_WWW_URL`; absent/skipped rows now fail route certification) and `exchange-contract-live.spec.ts`
(the handoff's 10 acceptance describes — live rows implemented, mock-only
rows kept as loud `fixme`s each naming the hermetic suite that proves them).
The canonical registry `e2e/fixtures/auth-traceability.expected.json` maps all
20 placeholders, the real history row, two comment-only live delegations and
the five host checks. `journey-evidence-summary.json.authTraceability` verifies
each exact file/title against the actual JSON report, full candidate checkout,
report SHA-256 and workflow run/attempt. It does not count placeholders twice.
Named render/client tests are HERMETIC; J11/J12/J19, J13 and J14 are DELEGATED
only when their real LIVE reports pass. A collected-only, skipped, red, flaky,
missing, duplicated or identity-mismatched execution remains BLOCKED.

An honest hermetic pass is not a deployed network/offline/429/write/bridge
fault. `launchStatus: HOLD` and `deploymentGap` retain those isolated-staging
requirements, the legacy tenant seam, two-learner restore/revocation and
browser axe/44px checks. `launchAuthVerdict` remains HOLD for missing proof,
health-SHA mismatch or any Clerk waiver; a staging marker is not production GO.
Certificate consumers must bind this artifact to the exact producer run/latest
attempt and image/schema identities rather than infer success from lane counts.

### External edge ownership and safe operator preparation

README documents public marketing as external; `ci/components.json` declares
the expected topology but is NOT a Cloudflare/DNS deployment. Repository
inspection cannot identify the external hosting project/account or its named
operator. The domain/edge administrator must confirm the actual apex/www
origin, DNS zone and redirect-rule owner **before** any mutation. The local
middleware's apex/www auth-API refusal only protects requests reaching this
app; it does not fix an external origin. Do not point staging evidence at
production apex hosts to make the lane green.

For the staging canonical-host lane, reserve these staging-only marketing
origins; do not substitute production apex or www hosts:

- Apex stand-in: `staging-marketing.aivolearning.com`
- WWW stand-in: `staging-www.aivolearning.com`

Create proxied Cloudflare DNS records for both names using the same record
type, target, and proxy mode as the existing `staging.aivolearning.com` record.
The `cloudflare-origin-tls` certificate in `aivo-staging` must include both
hostnames as SANs. The staging Ingress routes both to `web-learner:3000`.

Set these GitHub repository variables exactly:

- `STAGING_APEX_URL=https://staging-marketing.aivolearning.com`
- `STAGING_APEX_WWW_URL=https://staging-www.aivolearning.com`

The staging `web-learner` Deployment receives these runtime-only values:

- `AIVO_PUBLIC_HOST=staging-marketing.aivolearning.com`
- `AIVO_PUBLIC_WWW_HOST=staging-www.aivolearning.com`
- `AIVO_APP_HOST=staging.aivolearning.com`

They are deliberately not `NEXT_PUBLIC_*` build-time values: the same image
is promoted to production, whose Deployment must receive none of these
overrides and retain the production host defaults.

The approved edge owner and e2e-platform operator must:

1. Confirm the staging-only origins above, intended app origin and TLS/SAN/DNS;
   verify the registry's one-hop 308 paths at the true edge.
2. Set `STAGING_APEX_URL`, `STAGING_APEX_WWW_URL` and matching
   `STAGING_BASE_URL` only after owner approval. Routes must preserve benign
   allowlisted context, drop email/phone/token/subject fields on every hop, and
   refuse credential POST on BOTH marketing origins with 404/no Location.
3. Run the existing deploy-staging producer for the immutable candidate; retain
   five exact test results plus execution digests and same-SHA health/image
   identities. Canonical-host traces/videos/screenshots are disabled; assertion
   failures print booleans rather than leaking Location values. Never retain
   real credentials, request bodies or unsanitized edge logs in evidence.
4. For controlled auth faults use a disposable identity/database/Clerk tenant
   and isolated proxy, with owner-approved bounds and teardown. Observe retry
   timing, Clerk-session preservation, one refresh, fault alert/reference and
   successful recovery; no production fault endpoint or shared-session fault.
   Existing named render tests remain hermetic until these observations exist.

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
