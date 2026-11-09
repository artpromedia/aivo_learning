# Clerk adult-auth closure artifact — exact-SHA evidence and open gates

> **Status: ROLLOUT NOT DECLARED COMPLETE.** This artifact exists to make that
> statement precise: it pins what is proven, at which commit, and names the
> owner of every gate still open. Per the final-gate rule, the rollout is
> complete only when every eligible pre-Clerk adult is linked, explicitly
> quarantined, or assigned an owner for collision resolution — and the
> production migration flag flips only after the three gates in
> `infra/helm/aivo-service/values-production.yaml` (ID-023 block) are green.

## Evidence pin

### Staging configuration update (2026-10-07)

The live `rare-beagle-802.clerk.accounts.dev` development instance now enables
optional phone identification with SMS verification, plus Google, Apple, and
Microsoft sign-in using shared development credentials. The staging Helm and
web-overlay SMS flags are enabled together. Production Clerk settings are
unchanged.

This configuration update is not journey certification. Refresh the Vault
`CLERK_METHOD_CAPABILITIES` manifest, provision the imported-password fixture
and its staging GitHub secrets, and require all 21 Clerk journeys with no
matrix waiver before web production promotion. The evidence below remains
historical until a new exact-SHA run passes.

Invitation previews have a separate identity-service limit of 30 requests per
hour and 120 per day per IP hash. Server-rendered previews and acceptance now
forward the edge-appended (rightmost) client IP, matching the invitation BFF
path, rather than grouping visitors under the web server's address. Earlier
forwarded hops are not trusted. The limits remain unchanged; missing edge
identity uses a shared fallback bucket, not a new identity per request.

| Field | Value |
|---|---|
| Evidence commit | `05432f6f75c139e59f96558dbd92b38abbd0925e` |
| Branch | `claude/phone-social-auth-t19bk7` (base: `main` @ `b3f0bd5b0ac8`) |
| Date | 2026-08-20 |
| Design contract | `design_handoff_adult_authentication` (built against main tree `cb69f3ff22d6`) + ADR 0022 + docs/design/clerk-auth-ux.md |

## Deployed flags (committed state at the evidence commit)

| Flag | Staging | Production | Gate for change |
|---|---|---|---|
| `AUTH_PROVIDER` | `dual` | `dual` | cutover runbook |
| `CLERK_PARENT_SIGNUP_ENABLED` | `true` | `true` | executed (step 5, 2026-08-17) |
| `CLERK_SMS_ENABLED` | `true` | `true` | executed (2026-08-19; country allowlist US+CA per clerk-sms-operations.md §2) |
| `CLERK_SOCIAL_ENABLED` | `true` | `true` | shipped true |
| `CLERK_MIGRATION_ENABLED` | `true` | **`false` — prepared, NOT applied** | the three gates below |
| `CLERK_METHOD_CAPABILITIES` | unseeded (next seed-workflow run writes it) | unseeded | seed-clerk-vault.yml (mode=check re-verifies any time) |

## Enabled methods (capability posture)

Method surfacing is now certification-driven end to end
(`docs/auth/clerk-method-capabilities.md`): the verifier certifies
email_code / phone_code / password / passkey / google / apple / microsoft
against the live instance's environment document, writes the manifest both
start screens consume, and the no-secret pre-deploy gate
(`scripts/ci/clerk-capability-gate.mjs`, wired into both deploy workflows)
blocks any deploy whose committed flags would surface an unserved method —
the spec/07 stranding posture (SMS flag on, no phone_code factor) can no
longer reach users. Until the first manifest is seeded, surfaces run the
documented flags-only posture; the two supplied failure screenshots
(unclassified phone/social errors) can no longer occur as unclassified: every
phone and social failure now maps to a named state with working next actions,
or the method is absent.

## Test evidence (all at the evidence commit, run in this environment)

| Suite | Result |
|---|---|
| Web unit + component (vitest, incl. CSP postures, capability vectors, PhoneEntry regression incl. supportedFirstFactors-without-phone_code, UnifiedStart social matrix, CallbackScreen screen-D states, IdentityReview N1/N2, legacy-door action, analytics fuzz) | **2361+ passed / 0 failed** (283+ files) |
| Web typecheck | clean |
| identity-svc suite (node:test against live Postgres; incl. the 26-test exchange matrix: six-gate order, migration-ON email+phone JIT links, staff/admin refusals, existing-link-wins, non-active-link refusal, unverified-email-resolves-nothing, concurrent convergence, production-posture no-shadow-account; review-intake suite; observability/webhook-collapse suite; legacy clerk_required gate with org naming) | **533 passed / 0 failed** |
| identity-svc typecheck | clean |
| Mobile suite (incl. capability parity against the SHARED web vectors, social/phone mappers, review transport) | **725 passed / 0 failed**; typecheck clean; audit:e2e / audit:copy / audit:design green |
| Ops verifier self-tests (stdlib unittest) | **13 passed** |
| Pre-deploy capability gate self-tests | **10 passed** |
| Release gate (`run-all-audits`) | **45/45 PASS** (rbac, audit-trail, i18n — 10 locales at exact 469-key auth parity, journey inventory, design tokens, public claims, mutation, selftest 18/18) |
| WS-6 journey matrix (`e2e/tests/staging/clerk-adult-journeys.spec.ts`) | 21 journeys enumerate under their own `staging-clerk-chromium` project; green-skip without a target; **certification mode fails closed** (verified). Runs in `deploy-staging.yml`'s provisioning-gated Clerk step (gate 3 below) — PENDING until provisioned, certification-hard after. |

Defects found BY this evidence run and fixed within it: the review-intake
idempotency query's untyped Date binding (500 on the primary path); two real
analytics PII leaks (Clerk resource ids through every enum key; all-decimal
strings through domainHash). All three are covered by now-green tests.

## Cohort accounting, collision count, unresolved users

The migration planner (`pnpm auth:migrate:clerk`, dry-run by default) emits
the authoritative cohort report — totals by role/hash-scheme/planned-action,
duplicate-identifier groups, collision ledger states — and the runbook's §4.4
ledger SQL reconciles it post-apply. **No production dry-run report is
committed at this SHA** (reports are vault-held per runbook §2), therefore:

| Quantity | Value at this SHA | Source of truth when produced |
|---|---|---|
| Eligible pre-Clerk adults | *not yet counted in an auditable artifact* | `clerk-migration-plan-<runId>.json` totals |
| Collisions (`review_duplicate_identifier` + `review_collision`) | *pending the same report* | plan report + `clerk_migration_ledger` |
| Unresolved users | *pending* | runbook §4.4 queries |
| Runtime collisions to date | `clerk_identity_collision_total{kind}` (Prometheus) + `CLERK_IDENTITY_COLLISION` audit rows | live metrics/audit |

## Open gates — each with an owner

1. **Production migration dry-run report** — run `pnpm auth:migrate:clerk`
   (dry-run) against production, commit/vault `clerk-migration-plan-<runId>`
   totals, and update the table above. *Owner: identity platform on-call.*
2. **Collision review** — triage every duplicate group per runbook §6; each
   ends linked, quarantined, or owner-assigned. The operator intake now
   exists (`POST /api/auth/clerk/review` → `CLERK_IDENTITY_REVIEW_REQUESTED`
   audit rows keyed to collision events, surfaced with the IR- reference).
   The dedicated platform-admin review QUEUE UI remains unbuilt (flagged per
   spec/08) — until it ships, operators work the audit stream directly; the
   on-screen "one business day" promise stands only while that stream is
   actively watched. *Owner: support engineering lead.*
3. **Staging journey certification** — the matrix ships as its own Playwright
   project (`staging-clerk-chromium`) behind a provisioning-gated
   deploy-staging step: set the `STAGING_FIXTURE_AUTH_TOKEN` secret and the
   `STAGING_CLERK_TEST_MODE=1` repository variable (optionally
   `E2E_CLERK_MIGRATED_EMAIL`/`_PASSWORD` and `STAGING_CLERK_SMS_JOURNEY=1`)
   and the step runs certification-hard (all 21 must run, zero skips).
   WITHOUT them the step now FAILS the deploy — blocking the
   staging-certified marker — unless an operator records an explicit reason
   in the `STAGING_CLERK_MATRIX_WAIVER` repository variable, which the job
   summary publishes (red-team P1-4: the old silent PENDING could certify a
   release whose Clerk journeys never ran).
   The social-OAuth consent leg carries dated debt in the journey manifest
   (owner `e2e-platform`, expires 2026-09-30); the IdP SSO round-trip is
   documented as a deviation on the `clerk-district-staff-sso` manifest
   entry, with the controlled pre-link lane executed. *Owner: e2e-platform.*
4. **Capability manifest seeding** — run seed-clerk-vault.yml (mode=check
   first) for staging and production so `CLERK_METHOD_CAPABILITIES` goes
   live and stale-certification semantics take effect. The field is
   `refresh-optional` in the Vault seeder: every verifier run REPLACES the
   stored manifest, so re-running the workflow after any Clerk dashboard
   change is the freshness mechanism. *Owner: devops.*
5. **`CLERK_MIGRATION_ENABLED=true` in production** — apply the prepared
   one-line change ONLY after gates 1–3 are green (the values file documents
   the exact change and its gates). *Owner: identity platform lead, with the
   cutover runbook's step-6 entry criteria.*

Until gate 5 executes, production keeps today's safe posture: gate 6 of the
resolution hierarchy answers every known adult with the generic 409
identity_review — never a duplicate bootstrap — and the safe-adoption screen
(N1) turns that answer into a handled, human-backed path instead of a dead
end.

## 2026-08-21 amendment — session-exchange 500 incident branch

The `claude/clerk-session-exchange-500-ctzltq` branch (incident evidence:
`clerk-session-exchange-500-incident.md`; certification state:
`clerk-exchange-contract-certification.md`) changes the gate landscape:

- **Gate 2 gains its sanctioned completion tool**: the operator adoption
  mode `pnpm auth:migrate:clerk -- --user=<uuid> --adopt-clerk-user=<user_…>`
  (dry-run first, both-direction ownership checks, atomic ledger claim,
  durable `CLERK_MIGRATION_ADOPTED` audit, `--privileged-evidence` required
  for non-PARENT roles). Hand SQL remains forbidden.
- **Gate 3's missing rehearsal host now exists in-repo**: the staging
  ingress carries `app.staging.aivolearning.com` (origin cert needs the SAN)
  and `CLERK_AUTHORIZED_PARTIES` staging values are staged for the two-phase
  tighten alongside production.
- **New standing protections independent of the gates**: deterministic
  exchange faults are typed (`code`/`deterministic`/`ref`) end to end and
  never auto-retried; readiness refuses pods missing the cookie secret
  (web `/api/ready`) or the 0228 schema (identity `/ready`); both deploy
  pipelines verify the schema against the target `DATABASE_URL` before helm;
  first-occurrence Prometheus pages exist on both tiers; the exchange is
  correlated browser→bridge→identity-svc by one x-request-id whose hash is
  the user-visible support reference.
- **Incident root-cause note for gate-1 planning**: at the incident SHA the
  resolution throw's cause was unloggable (`logger:false` no-op) — the
  dry-run report run should be preceded by
  `pnpm --filter @aivo/identity-svc run verify:clerk-schema -- --require-clerk`
  against the production `DATABASE_URL`, which now names any missing 0228
  object directly.
