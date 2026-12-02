# E2E suite (API + real-browser UI journeys)

Black-box tests for `apps/web` in three Playwright projects:

- **`api`** — **HTTP** specs using Playwright's `request` fixture. They prove the ported
  enterprise surfaces over the wire: deny-by-default RBAC (401/403) and real, computed response
  shapes (not fixtures). Sessions are minted in `utils/session.ts`.
- **`ui-chromium`** (WS6) — **real-browser UI-login journeys** under `tests/ui/`. The session
  cookie is minted by the app's own sign-in surfaces (learner profile tile + PIN pad; the adult
  email form fails closed without identity-svc) — never by the harness. Provisioning (PIN +
  device profile) goes through the app's own guardian write paths (`utils/ui-login.ts`).
- **`staging-chromium`** (WS7) — **exact-SHA journey evidence** under `tests/staging/`:
  read-only black-box journeys against a DEPLOYED environment (`E2E_BASE_URL`; the local
  webServer is skipped). `deploy-staging.yml` runs this project after the rollout health gate
  and before stamping `staging-certified-<sha>`, with `E2E_EXPECT_SHA` binding `/api/health`'s
  `sha` to the deployed commit. Self-skips without `E2E_BASE_URL`.

## Why standalone

This package is **deliberately outside the pnpm workspace** (the root `pnpm-workspace.yaml` only
globs `apps/web`, `packages/*`, `services/*`). It has its own `package.json` and
`package-lock.json` so the root `pnpm install --frozen-lockfile` CI gate is never touched. The
empty `pnpm-workspace.yaml` here is what makes that work in both directions: it stops
`pnpm install` run from `e2e/` from walking up to the repo root and installing the workspace
instead of this package. The `api` project needs no browser binaries; `ui-chromium` needs
Chromium (`npx playwright install chromium`).

## Dependencies

npm is the package manager for this package and `package-lock.json` is its lockfile. Every CI
install is `npm ci --no-audit --no-fund` (the workflow steps and the `*/scripts/run.sh`
launchers), which installs exactly the locked tree and fails if the lockfile and `package.json`
disagree. `scripts/__tests__/e2e-install-lockfile.test.mjs` fails on any other install command.

A plain `npm install` without a lockfile resolves the caret ranges against the registry on every
run. On 2026-12-02 that made the `discovery-ui` job fail before any test ran: `@clerk/testing`
2.3.11 had been published five minutes earlier and the registry was not yet serving the
`@clerk/shared@4.51.0` tarball it depends on.

To change a dependency, edit it here and commit `package.json` and `package-lock.json` together:

```bash
cd e2e
npm install --save-dev @clerk/testing@<version>   # one package
npm update                                        # everything, within the ranges in package.json
```

Generate the lockfile with the npm that ships with the Node version in `.nvmrc`. Prefer versions
that have been on the registry for at least a day (`--before=<ISO date>` limits resolution to
versions published by then). `renovate.json` covers this `package.json` and its lockfile (the
npm manager and the weekly lockfile maintenance) whenever Renovate runs on the repository;
otherwise updates are made by hand as above.

## Run

```bash
cd e2e
npm ci                          # installs the locked tree (@playwright/test etc.) here only
npx playwright test --project=api           # HTTP suite (no browser binaries)
npx playwright install chromium             # once, for the UI journeys
npx playwright test --project=ui-chromium   # real-browser UI-login journeys
npx playwright test                         # both hermetic projects
npm run typecheck                           # tsc over specs/utils/configs (DOM lib + ESM resolution; CI gate)

# exact-SHA journeys against a deployment (what deploy-staging.yml runs):
E2E_BASE_URL=https://staging.aivolearning.com \
E2E_EXPECT_SHA=<deployed commit sha> \
npx playwright test --project=staging-chromium
```

The worksheet-sharing journey runs in `--project=staging-homework-oversight-chromium`
with a disposable private worksheet on staging or loopback. Supply `E2E_BASE_URL`,
`E2E_HOMEWORK_LEARNER_ID`, `E2E_HOMEWORK_ASSIGNMENT_ID`, `E2E_HOMEWORK_HINT_TEXT`,
`E2E_HOMEWORK_PARENT_STORAGE_STATE`, and `E2E_HOMEWORK_TEACHER_STORAGE_STATE`.
The journey restores the worksheet to private after checking sharing and revocation.

### Baseline readiness — real services (Phase 13, ADR 0014)

`tests/baseline-readiness.e2e.spec.ts` is a separate lane that does NOT boot apps/web. It
stands up the REAL `assessment-svc` + `family-svc` + `data-governance-svc` + `comms-svc`
Fastify apps in-process (via their own `buildApp()` factories, launched as a child `tsx`
process by `utils/baseline-stack/launcher.ts`) PLUS the REAL Python `brain-svc` (uvicorn
from `services/brain-svc/.venv`, its clone worker loop disabled — rechecks are driven
deterministically through the internal readiness-recheck route) against a REAL local
Postgres 16 database, then drives the care-team readiness scenarios over real HTTP:
canonical adult submissions, requirement policy PUT/waive, invite → accept/decline →
suspend/revoke through family-svc, the durable relationship outbox delivered over HTTP to
assessment-svc's internal recheck route, the pinned start/finalize gates with clone-job
stamping, live brain-svc parking on canonical readiness (S27) and clone-route bypass
refusal (S28), and the assessment outbox drain delivering parent notifications through
comms-svc's real consumer.

Prerequisites (all already true after a normal dev setup):

- local Postgres 16 with the `postgres`/`postgres` superuser (`pg_isready -h localhost`);
- a repo-root `pnpm install` (the launcher runs under `packages/db/node_modules/.bin/tsx`);
- the brain-svc venv: `cd services/brain-svc && python3 -m venv .venv && .venv/bin/pip
  install -r requirements.txt` (the same environment its pytest suite uses).

```bash
cd e2e
npm ci
npm run test:baseline-readiness
```

The launcher auto-creates + migrates the database
(`aivo_e2e_baseline_readiness` by default — override with `E2E_BASELINE_DATABASE_URL`) and
imports the frozen assessment bank (the `pnpm assessment:bank:import` prerequisite,
idempotent). The first run therefore takes a few minutes; re-runs are fast. The spec
self-skips under the default `playwright.config.ts` (it only runs when
`playwright.baseline.config.ts` sets `E2E_BASELINE_STACK=1`), so the ordinary `api` /
`ui-chromium` lanes are untouched.

The resource-detail navigation journey allows up to 60 seconds per navigation
when using the local server, where `next dev` compiles the parent APIs and
article route on demand. Its overall local test budget is 180 seconds.
With `E2E_BASE_URL` set, the existing 15-second URL assertion and 60-second
test budgets remain in effect. Article-content, persistence, and role-denial
assertions are unchanged.

Override the server command (e.g. to test a production build):

```bash
E2E_WEB_CMD="pnpm --filter @aivo/web build && pnpm --filter @aivo/web start" npx playwright test
```

On a runner that **pre-provisions browsers** (sandbox / air-gapped, downloads disabled), the
build Playwright wants may not be the one on disk and every browser project dies at launch with
`Executable doesn't exist at …`. Point it at the installed binary instead of downloading:

```bash
E2E_CHROMIUM_PATH=/opt/pw-browsers/chromium npx playwright test --project=ui-chromium
```

### Public enquiry → platform lead — real cross-app browser journey

`npm run test:public-enquiry` runs the public discovery and partner forms in
`apps/web`, then opens the receipt-matching lead in the real `apps/platform-admin`
queue. Its dedicated config boots both Next servers and the deployable
`comms-svc`/`admin-svc` entrypoints against a **migrated, disposable local
Postgres database**. A local CRM receiver records the real handoff; the suite
verifies its signature. No intake response, lead queue or backend is substituted
with fixtures. The operator session uses the existing signed platform-session
harness; login and Cloudflare Access are not claimed as evidence by this lane.
Without `E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR` both apps run as isolated Next dev
processes with a 4 GB heap (the former 3 GB limit triggered Next's 80% memory
restart between the discovery and partner forms). The web dev server does not
fit a 7.9 GB CI runner: compiling the enquiry pages drove it to 8.06 GB RSS
and the kernel killed it. So CI builds `apps/web` for production first and the
journey runs `next start` on that build (2 GB heap); it needs a Redis server,
because the production rate limiter fails closed without one. Under `CI=true`
the stack refuses to start without the build. The table in
`docs/ci/run-ci-locally.md` ("Runner memory budget") has the measurements.

```bash
# After installing the root workspace, installing e2e dependencies and Chromium:
E2E_PUBLIC_ENQUIRY_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_journeys \
npm run test:public-enquiry

# As CI runs it: a production web build, then the journey against it. next
# build adds the build's types directory to apps/web/tsconfig.json; restore it.
(cd ../apps/web && NEXT_DIST_DIR=.next-public-enquiry NEXT_BUILD_TARGET=server \
  NEXT_SKIP_BUILD_CHECKS=1 NEXT_BUILD_CACHE=off NODE_OPTIONS=--max-old-space-size=5120 \
  pnpm build)
E2E_PUBLIC_ENQUIRY_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_journeys \
E2E_PUBLIC_ENQUIRY_WEB_DIST_DIR=.next-public-enquiry \
E2E_PUBLIC_ENQUIRY_REDIS_URL=redis://127.0.0.1:6379 \
npm run test:public-enquiry
```

The suite fails rather than skips without its database. It checks both enquiry
kinds, the same-key browser retry after a lost response, edited-replay conflict,
exactly one canonical lead and signed CRM delivery per reference, customer-session
refusal, and draft preservation with an email fallback during intake outage.
Test-owned processes, PGlite storage, isolated Next build directories and copied
TypeScript configs are cleaned up without modifying the apps' checked-in configs.
The platform database must be disposable because the real schedulers run against
it. The suite is excluded from the default API project and runs in the blocking
`ci.yml` `real-service-journeys` job, whose report assertion requires two executed,
passing tests and no skips. Reports and failure traces are included in
`real-service-journey-records`.

### Staging invitation fixtures

The collaboration invitation fixture is leased through the staging fixture controller; no
separate helper is required. With a ready `JOURNEY_FIXTURE_MANIFEST` and staging credentials,
the web lane uses:

```bash
node --experimental-strip-types scripts/ops/staging-fixture-controller.mts renew \
  --base "$E2E_BASE_URL" \
  --only invite.collaboration_existing_account \
  --platform web \
  --namespace "<manifest-namespace>-web-<consumer>-a<attempt>" \
  --secrets-out "$RUNNER_TEMP/invite-lease-secrets.env"
```

The lease utility reads and removes the mode-0600 secrets file, and cleanup uses the same
alias and namespace, scoped with `--lease-resources invite.collaboration` (the web lease never
acquires a mutable lease, so the release pass is idempotent; unscoped it reconciled all eleven
resources — twelve unauthenticated fixture-lease reads per teardown from family-svc's shared
web-pod rate-limit bucket). Each controller invocation is bounded (`CONTROLLER_TIMEOUT_MS`,
SIGTERM then SIGKILL) and tied to the worker's lifetime, so a slow run fails with the
controller's own output attached (`fixture-controller-renew-*` / `fixture-controller-cleanup-*`)
instead of surviving as an orphan that rate-limits the next test — the Deploy — Staging #1069
cascade. The invitation fixtures raise their own test timeout to hold two bounded controller
runs plus the journey; the global test timeout and the fail-closed journey gate are unchanged.
Sign-ins are budgeted: identity-svc's password guard allows 100 attempts per IP per 10 minutes,
and staging's identity-svc sees every sign-in from the one web pod, so the lane shares that
bucket with everything on staging (Deploy — Staging #1071 spent it on verification sign-ins).
A scoped controller run signs in once (unselected aliases are not verified), and each journey
signs the parent in once and reads before/after state through that session.
The invite page is closed before lease cleanup so automatic failure snapshots do not retain its
token-bearing links. Raw invitation tokens are never written to the fixture manifest.

The server auto-migrates + seeds the demo tenant (`tenant-demo`) on first request, so the seeded
roster (`liam`, `maya`, …) is queryable. Auth cookies are minted in `utils/session.ts` to match the
BFF's `aivo_session` format exactly.

The staging browser journeys for server-resolved notification destinations and Browser Focus
lock are `tests/staging/notification-destinations.spec.ts` and
`tests/staging/focus-browser-strict-lock.spec.ts`. Both adopt the fixture manifest and skip
closed when `E2E_BASE_URL`, `JOURNEY_FIXTURE_MANIFEST`, `FIXTURE_AUTH_TOKEN`, or the staging
parent email/password pair is absent. The Focus journey also refuses to run until the
manifest contains a verified `focus.entitlement` alias; the current fixture contract does not
publish that alias, so it remains an explicit entitlement gap rather than a fabricated pass.

### Database isolation (PGlite namespaces)

The BFF's PGlite data directory is resolved by `utils/db-namespace.ts`:

- **Local default** (nothing set): `e2e/.aivo-e2e-data` — one warm database across runs, the
  migrate+seed cost paid once. `rm -rf .aivo-e2e-data` resets it.
- **`E2E_DB_NAMESPACE=<name>`**: an isolated database under `e2e/.aivo-e2e-runs/<name>`,
  auto-migrated and seeded on first request. CI assigns one per Playwright invocation
  (`<run_id>-<run_attempt>-<step-id>`), so no shard can inherit mutable rows from another —
  the durable account-language row is the proven contamination case
  (`docs/e2e/teacher-locale-contamination-reproduction.md`).
- **`PGLITE_DATA_DIR=<path>`**: an exact directory, wins over both.

State is server-side: closing a browser context does not reset a database row. A test that
MUTATES durable per-user state (e.g. account language) must own a dedicated actor and/or
restore through the canonical API — see `utils/locale-fixture.ts` for the language contract
helpers and `tests/ui/locale-actor-isolation.ui.spec.ts` for the guarded invariant.

## Coverage

| Spec | Surface | Asserts |
|---|---|---|
| `auth-rbac.spec.ts` | all | 401 unauthenticated · 403 wrong role |
| `ui/learner-signin-journey.ui.spec.ts` | real-browser sign-in | learner tile+PIN login → authenticated home; wrong-PIN alert; adult form fails closed (no identity-svc ⇒ no session); signed-out redirect |
| `ui/a11y-marketing.ui.spec.ts` | public marketing pages (WS13) | axe-core WCAG A/AA scan of `/`, `/pricing`, `/accessibility`, `/trust`, `/security`; skip-to-content + keyboard-only primary nav; visible focus ring; reduced-motion rendering; 320px reflow; 200%/400% zoom-equivalent reflow |
| `iep-ingestion.spec.ts` | S1 IEP ingestion | review-ready extraction + items; learner 403 |
| `brain.spec.ts` | S2 AivoBrain | master-brain stats; admin-only |
| `learner-surfaces.spec.ts` | S5 work surfaces | surface config + capture |
| `progress-bkt.spec.ts` | S8 BKT mastery | calibrated series; learner 403 |
| `devices.spec.ts` | S9 device fleet | fleet KPIs; teacher 403 |
| `tests/staging/notification-destinations.spec.ts` | parent notification inbox | server-resolved linked destination; legacy notice; read persistence; honest unknown-session state |
| `tests/staging/focus-browser-strict-lock.spec.ts` | learner Browser Focus | strict-lock guard and ordinary save-and-exit behavior when a verified Focus entitlement fixture is available |
