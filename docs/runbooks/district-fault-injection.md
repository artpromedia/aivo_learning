# District dashboard fault injection — the certification matrix, and how to run it

**Scope:** the release-blocking fault-injection certification for the
district-admin dashboard (`/admin?period=…`) and its owning backend
(`admin-svc`). This runbook is the operator's map: what each injected fault
is, where it executes, what MUST be true for the release to certify, and how
to reproduce any scenario by hand during an incident review.

**Companions:**
`docs/runbooks/district-dashboard-outage.md` (the 2026-08 incident this
class of testing exists to prevent), `docs/runbooks/district-overview-scale.md`
(read-path operations), `docs/runbooks/district-dashboard-rollback.md`
(rollback), `docs/ops/branch-protection.md` (the release gates that make all
of this blocking).

---

## 1. Where each layer of certification runs

| Layer | Executable | Runs in |
|---|---|---|
| Helm render + overlay drift | `scripts/ci/check-admin-svc-helm-render.mjs` (self-test: `scripts/ci/__tests__/check-admin-svc-helm-render.test.mjs`) | `ci.yml` verify |
| admin-svc full suite vs real Postgres (routes 401-not-404, typed 503, readiness floor, LKG tenant isolation, metrics hygiene) | `services/admin-svc/tests/*.test.ts` | `ci.yml` `admin-svc-district-certification` (required check) |
| Deep readiness + route-existence probe | `scripts/smoke/smoke-all.sh` (admin-svc block) | `reusable-smoke.yml` from deploy-staging / deploy-production |
| Authenticated staging fixture probe | `scripts/smoke/district-staging-probe.mjs` | `deploy-staging.yml` `district-fixture-probe` |
| Web-side fault matrix + journey + a11y (this document's §3) | `e2e/tests/ui/district-certification.ui.spec.ts`, `e2e/tests/ui/district-failure-model.ui.spec.ts` | `e2e.yml` "District dashboard certification journeys (blocking)" |
| Performance gate (500 schools / 260k learners) | `services/admin-svc/scripts/perf/bench-district-overview.mts` vs `thresholds.json` | `perf-district-overview.yml` |
| Branch governance | `scripts/ci/check-branch-protection.mjs` | `branch-governance-audit.yml` + `deploy-production.yml` `verify-branch-governance` |

No layer tolerates `continue-on-error`, and the e2e layer carries an explicit
zero-skip guard: the certification specs self-skip without their stub env, so
`e2e.yml` provisions that env in a dedicated blocking step — a skipped
certification is a failed certification.

## 2. The harness (how faults are injected)

The web-side matrix runs the REAL web server — transport, classification,
incident derivation, rendering — against an in-spec HTTP stub standing in for
admin-svc, identity-svc, and the comms task-center. Faults are injected by
switching the stub's scenario (`POST /__scenario {"name": "..."}`), never by
mocking the web code under test. Backend faults (database down, broken pool,
cross-tenant probes) are injected in `services/admin-svc/tests/*` against a
real Postgres with a deliberately broken aggregate pool — the snapshot store
stays healthy, exactly a database incident's posture.

Local reproduction of the whole web matrix:

```bash
cd e2e
E2E_PORT=3100 ADMIN_SVC_URL=http://127.0.0.1:4610 \
IDENTITY_SVC_URL=http://127.0.0.1:4610 COMMS_SVC_URL=http://127.0.0.1:4610 \
JWT_PRIVATE_KEY="$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048)" \
npx playwright test tests/ui/district-certification.ui.spec.ts --project=ui-chromium
```

## 3. The scenario matrix and its certification assertions

| # | Scenario (stub name) | Injected fault | Release-certifying assertions |
|---|---|---|---|
| 1 | `down` | admin-svc process unavailable (socket reset), no stale coverage | ONE incident banner; KPI grid pauses (names, never values — never zero); no "Data from…" claim; support reference offered; Retry available |
| 2 | `route_404` | Overview route absent — **the 2026-08 outage signature** | Non-retryable incident ("retrying won't bring it back"), NO retry button, support path, no customer-facing "404". Deploy-side: the smoke route probe FAILS the release on 404 |
| 3 | `feature_disabled` | Typed 503 kill-switch envelope | Deliberate-off treatment identical in safety to #2; header identity survives; never presented as an error wall |
| 4 | `db_unavailable` | Backend answers, database down, no LKG | ONE incident; "no earlier verified data" honesty; paused figures, never zeros |
| 5 | `one_source` | Exactly one sub-read fails (statement_timeout) | Only dependents degrade; every other figure stays LIVE; compact single-area notice, no page-wide banner |
| 6 | `timeout` | Upstream hangs past the transport budget | Bounded: ≤ 2 upstream attempts; one retryable incident; no spinner-forever |
| 7 | `contract_invalid` | 200 JSON violating the shared contract | Refused by contract; non-retryable; mistyped payload NEVER renders |
| 8 | `http_401` | Identity not accepted upstream | Access copy ("Limited access"), NO counts (zero included), no outage banner, web session intact |
| 9 | `http_403` | Permission refused upstream | Same access treatment; page identity intact |
| 10 | `http_429` | Throttled with Retry-After | Retry-After honored; ≤ 2 attempts (no storm); one incident |
| 11 | `http_503_plain` | Untyped 503 | Retryable upstream incident, single banner, bounded attempts |
| 12 | `stale_lkg` | Shared outage covered by snapshots | Values render AND are identified as earlier data (visible stamps) — stale is never silently current |
| 13 | `down` (no-stale posture of #1) | Stale data absent entirely | The page never fabricates: paused figures + honest copy (asserted in #1/#4) |
| + | `empty_district` | Healthy read, zero rows | REAL zeros render as zeros; no incident; no invented data; no contradictory failure copy |
| + | `nc_compliance` | Compliance genuinely not started | Setup treatment ("Not set up yet" / "Start setup"); page health stays current; never partial/incident |

Backend-side (in `services/admin-svc/tests/`): cross-tenant reads refuse and
count (`district_overview_authz_denials_total{reason="cross_tenant"}`); LKG
snapshots NEVER serve across tenants even when the sibling's snapshot is
fresher, and a purged tenant falls to honest unavailable; the readiness
probe fails on a missing migration floor, absent district routes, or a
disabled capability while web is enabled.

## 4. Reading a failure

- A matrix test failing on **copy** usually means an i18n key changed —
  check `apps/web/messages/en.json` `admin.dashboard.status.*` before
  suspecting behavior.
- A failing **hygiene** assertion (console errors / failed requests) is a
  REAL defect on the dashboard: on the certified surface the healthy
  journey must be spotless — the harness stubs comms precisely so even the
  BFF's designed `SERVICE_UNCONFIGURED` 503 cannot appear there. The ledger
  pauses only while the journey visits drill-down subpages (their depth is
  certified by admin-journeys.ui.spec); uncaught page errors are never
  paused, anywhere in the journey. Network entries belong to the page that
  issued the request, so a subpage read answering after the journey is back
  on the dashboard stays out, and every read the dashboard makes is judged.
  The spec's "hygiene ledger" test pins both halves.
- An **axe** failure names the WCAG rule and the offending node. The two
  scroll-region fixes shipped with this certification
  (`AdminRoleWorkQueue`, `ChartDataTable`) are the pattern: scrollable
  containers with no focusable content take `tabIndex={0}` + `role="region"`
  + a label.

## 5. Staging fixture (the authenticated real-backend probe)

`deploy-staging.yml` job `district-fixture-probe` runs
`scripts/smoke/district-staging-probe.mjs` after the backend smoke: an
AUTHENTICATED `GET /admin/districts/{tenant}/overview?period=7d` against the
staging admin-svc through a kubectl port-forward, contract-validated with
the shared zod schema.

The probe mints its bearer at run time. identity-svc access tokens live 15
minutes, so a stored bearer would already be dead at the next deploy; no
bearer is stored anywhere, and `STAGING_DISTRICT_ADMIN_TOKEN` is no longer
read. On each run the probe port-forwards identity-svc too, signs the fixture
in through `POST /api/auth/district-login` (DISTRICT_ADMIN is MFA-forced, so
the password opens a TOTP challenge), completes it at
`POST /api/auth/verify-mfa` with a code computed from the fixture's
authenticator secret, checks that the account is a `DISTRICT_ADMIN` of
`STAGING_DISTRICT_TENANT_ID`, calls the overview with that bearer, and signs
the session out (`POST /api/auth/logout`). The token stays in the probe's
memory, is masked in the Actions log (`::add-mask::`) and is never printed;
nor are the password, the TOTP secret or code, or the fixture's email.

It needs these `staging` settings. The fixture is the same DISTRICT_ADMIN
account `platform-login-gate` uses as its wrong-surface control:

| Setting | Kind | What |
|---|---|---|
| `STAGING_PLATFORM_GATE_DISTRICT_EMAIL` | variable | the fixture admin's sign-in email |
| `STAGING_PLATFORM_GATE_DISTRICT_PASSWORD` | secret | its password |
| `STAGING_PLATFORM_GATE_DISTRICT_TOTP_SECRET` | secret | its authenticator (TOTP) secret, base32 |
| `STAGING_DISTRICT_TENANT_ID` | variable | the fixture district's tenant id |

All four are staging values, never production credentials.

### Provisioning the fixture (operator action, once per staging rebuild)

1. Create a synthetic `B2B_DISTRICT` tenant and its `DISTRICT_ADMIN` through
   the product's own district onboarding on STAGING (no real people, a
   dedicated mailbox you control). Keep the tenant's password door open:
   org SSO not `enforced` and no Clerk-only cut-over, or the district sign-in
   refuses the password.
2. Sign in once as that admin and enrol an authenticator app (TOTP) under
   the account's MFA settings. Record the base32 secret shown at enrolment.
   An email-code MFA method does not work: nobody reads that mailbox during a
   deploy, and the probe fails with "MFA method is email, not totp".
3. Store the email and the tenant id as `staging` variables and the password
   and TOTP secret as `staging` secrets, under the names in the table.
4. Re-run **Deploy — Staging**. The job log must show
   `PASS district-staging-probe: 200 contract-valid overview ... bearer minted at run time`.

Until the three fixture credentials exist, the job fails LOUDLY. The only
sanctioned waiver is the repo variable
`DISTRICT_STAGING_PROBE_WAIVER=pending-fixture-provisioning`, which records a
`::warning` + step-summary line on every run it skips; any other value, or
none, fails the job. A silent waiver does not exist. Once all three
credentials are set the probe runs even if the variable is still present, but
remove the variable the moment the fixture is provisioned. A missing
`STAGING_DISTRICT_TENANT_ID` with the credentials present is never waived.

## 6. Injecting faults against a LIVE environment (game days)

Controlled staging-only drills, in order of blast radius:

1. **Kill switch** — set `AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE: "false"` in
   `aivo-enterprise-flags` (staging), roll admin-svc, watch:
   the typed 503 (never 404), web parity (console dark), the
   `DistrictFeatureDisabledInProduction` alert, and `/ready` reporting the
   capability disabled. Restore, roll back, confirm green.
2. **Database pause** — scale the staging Postgres (or its pooler) to zero
   for < 5 minutes. Expect: stale serving within one refresh
   (`district_overview_snapshot_events_total{event="stale_served"}`),
   `DistrictServingStale` after 15m (don't wait it out — restore), and NO
   cross-tenant bleed (spot-check two tenants' dashboards).
3. **Route regression rehearsal** — deploy an image with the routes
   deliberately unregistered to a THROWAWAY namespace only; verify the
   smoke's route probe and `DistrictRouteRegistrationMismatch` both fire.
   Never run this one in a shared namespace.

Each drill's evidence (alert screenshots, smoke output, request ids) files
into the drill ticket; the alert rules live in
`infra/prometheus/district-overview-alerts.yaml`, the dashboard in
`infra/grafana/district-overview.json`.
