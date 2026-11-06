# Test / Visual Harness Inventory — AIVO-LEARNING-ENTERPRISE-READY

Repo root: `/home/user/AIVO-LEARNING-ENTERPRISE-READY` (pnpm@10.26.1 / turbo monorepo, Node >= 22).

## 1. e2e/ directory structure

`/home/user/AIVO-LEARNING-ENTERPRISE-READY/e2e/` — **standalone package `@aivo/e2e`, deliberately OUTSIDE the pnpm workspace** (own `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`; CI installs it with `npm install --no-audit --no-fund` in `e2e/`). devDeps: `@playwright/test ^1.48.0`, `@axe-core/playwright ^4.10.0`, `@clerk/testing ^2.2.28`.

```
e2e/
├── playwright.config.ts               # main config (api + ui + staging projects)
├── playwright.baseline.config.ts      # baseline-readiness (real Fastify svcs + real Postgres 16)
├── playwright.infra.config.ts         # broker specs (Redis/BullMQ, NATS JetStream), no webServer
├── playwright.plane.config.ts         # platform-admin harness (:3200 fixtures / :3201 degraded)
├── playwright.iep-canonical.config.ts # real iep-svc + scratch Postgres (run.sh owns lifecycle)
├── capture-overview.mjs               # one-off screenshot capture (not a test)
├── fixtures/
│   ├── schema.ts                      # FIXTURE_SCHEMA_VERSION, FixtureEnvironment, FIXTURE_ALIASES
│   ├── required-state.yaml            # canonical staging fixture state (revision r2026-08-23.1)
│   └── journey-fixture.schema.json    # manifest JSON schema
├── journeys/
│   ├── journey-manifest.yaml          # canonical journey inventory (revision r2026-08-20.2)
│   └── journey-manifest.schema.json
├── tests/
│   ├── *.spec.ts                      # ~20 api-project specs (auth-rbac, admin-rbac, cross-tenant,
│   │                                  #   iep-*, brain, devices, team-seats, progress-bkt, …)
│   ├── ui/                            # real-browser journeys + VISUAL + A11Y (see §3/§4)
│   ├── staging/                       # exact-SHA deployed-target journeys (app-links, clerk-adult-
│   │                                  #   journeys, canonical-host, exchange-contract-live, …)
│   ├── plane/                         # plane-shell / plane-overview / plane-overview-degraded
│   ├── infra/                         # jetstream-transport, nats-bus, redis-bullmq
│   └── realinfra/                     # event-chain.spec.ts (compose NATS)
├── utils/
│   ├── session.ts                     # cookie minting (see §5)
│   ├── plane-session.ts               # aivo_platform_session minting; PLANE_SESSION_COOKIE,
│   │                                  #   mintPlaneSession(role: PlaneRole)
│   ├── ui-login.ts                    # UI_LEARNER {id:"liam", pin:"4321"}, provisionLearnerForUiLogin
│   ├── fixture-manifest.ts            # reads JOURNEY_FIXTURE_MANIFEST (staging lanes only)
│   ├── otp-budget.ts                  # OTP_JOURNEY_TEST_TIMEOUT_MS
│   ├── clerk-journey.ts / clerk-testing-token.ts / clerk-instance-preflight.ts
│   ├── tenant-b.ts / steps.ts
│   └── baseline-stack/{launcher.ts,client.ts}
├── iep-canonical/ (launcher + scripts/run.sh)
└── load/
```

Second, separate Playwright harness: `apps/help-center/e2e/` (`playwright.config.ts`, `help-center.spec.ts`, `a11y.spec.ts`, `visual.spec.ts`).

## 2. Playwright configs — projects & viewports

### e2e/playwright.config.ts (main)
- `testDir: "./tests"`, workers 1, `fullyParallel: false`, timeout 60s, expect 15s; reporter in CI: `list` + `html` + `json → journey-results.json` (consumed by `scripts/ci/assert-journeys-ran.mjs`).
- `baseURL = E2E_BASE_URL ?? http://127.0.0.1:${E2E_PORT ?? 3000}`.
- Projects:
  - **`api`** — non-browser (APIRequestContext only); `testIgnore`: `tests/ui/`, `tests/staging/`, `tests/plane/`, `iep-canonical.e2e.spec.ts`. Default `extraHTTPHeaders: {content-type: application/json}`.
  - **`ui-chromium`** — `testMatch: tests/ui/*.ui.spec.ts`, `devices["Desktop Chrome"]`, `screenshot: "only-on-failure"`.
  - **`staging-chromium`** — `tests/staging/*.spec.ts` minus clerk-adult-journeys / canonical-host / exchange-contract-live; self-skips without `E2E_BASE_URL`.
  - **`staging-clerk-chromium`** — only `clerk-adult-journeys.spec.ts`; per-project `timeout: OTP_JOURNEY_TEST_TIMEOUT_MS` (e2e/utils/otp-budget.ts).
  - **`staging-contract-chromium`** — `canonical-host.spec.ts` + `exchange-contract-live.spec.ts` (gated on `E2E_APEX_URL`).
- `E2E_CHROMIUM_PATH` env → `launchOptions.executablePath` escape hatch for pre-provisioned browsers (all browser projects).
- Viewports: no global override — `Desktop Chrome` device default (1280×720). Visual specs create their own contexts (see §3).

### e2e/playwright.plane.config.ts
- `testDir: "./tests/plane"`; projects **`plane`** (baseURL `http://127.0.0.1:3200`, ignores degraded spec) and **`plane-degraded`** (`http://127.0.0.1:3201`, `testMatch: /plane-overview-degraded/`). Ports overridable via `E2E_PLANE_PORT` / `E2E_PLANE_DEGRADED_PORT`.

### e2e/playwright.infra.config.ts
- `testDir: "./tests/infra"`, project `infra`, no browser/baseURL/webServer. Run with `REDIS_URL`, `NATS_URL`, `E2E_INFRA=1`. Blocking `infra-integration` job in ci.yml (line ~764).

### e2e/playwright.baseline.config.ts
- Only `tests/baseline-readiness.e2e.spec.ts`; project `baseline-readiness`; timeout 240s, globalTimeout 30min; sets `E2E_BASELINE_STACK=1`. Needs local Postgres 16 (postgres/postgres); override DB with `E2E_BASELINE_DATABASE_URL`. Stack booted in-process by `e2e/utils/baseline-stack/launcher.ts`.

### e2e/playwright.iep-canonical.config.ts
- Only `tests/iep-canonical.e2e.spec.ts`; project `iep-canonical`; timeout 120s, globalTimeout 9min. Lifecycle owned by `e2e/iep-canonical/scripts/run.sh`.

### apps/help-center/e2e/playwright.config.ts
- `testDir: "."`, project `chromium` (Desktop Chrome; `PW_CHROMIUM_EXECUTABLE` escape hatch); baseURL `HELP_BASE_URL ?? http://localhost:3100`; webServer `pnpm --filter @aivo/help-center dev` health-checked at `/api/health`.

## 3. Visual-regression tests (existing)

All customer visual specs gated on **`E2E_VISUAL=1`** (`test.skip(!visual, ...)`) — no CI workflow currently sets it (grep confirms only spec files reference it), so visual suites are opt-in / local-or-manual; goldens are linux-chromium renders.

- **`e2e/tests/ui/admin-visual-matrix.ui.spec.ts`** — admin CHROME (shell+nav), `main` masked. Matrix: roles {district_admin, school_admin, sped_lead} × widths {1280×800, 820×1180, 390×844}. Snapshot names `admin-shell-<slug>-<width>.png`. Committed goldens: `e2e/tests/ui/admin-visual-matrix.ui.spec.ts-snapshots/admin-shell-{district,school,sped}-{1280,820,390}-ui-chromium-linux.png` (9 files).
- **`e2e/tests/ui/admin-dashboard-visual.ui.spec.ts`** — UNMASKED dashboard content (degraded `not_configured` truth). Roles × widths {1440×900, 1100×800, 800×1000, 390×844} + `admin-dashboard-district-rtl.png` (Arabic via `aivo_locale=ar` cookie, 1440). Masks only `[role=status]` and `[data-provenance]`; `maxDiffPixels: 1500`; `fullPage: true`, `reducedMotion: "reduce"`, `animations: "disabled"`. Goldens: `e2e/tests/ui/admin-dashboard-visual.ui.spec.ts-snapshots/` (13 files, `-ui-chromium-linux.png`).
- **`e2e/tests/plane/plane-shell.plane.spec.ts`** + **`plane-overview.plane.spec.ts`** — platform-admin shell/overview visual fixtures, also `E2E_VISUAL=1`-gated; **no committed snapshot dirs** under `e2e/tests/plane/` (goldens not yet generated).
- **`apps/help-center/e2e/visual.spec.ts`** — 5 pages (home, category-getting-started, article-add-a-learner, billing-plans, contact) at 1280×900, `maxDiffPixelRatio: 0.02`, fullPage; **no goldens committed** (no PNGs under apps/help-center/e2e), and `help-center-e2e.yml:114` runs it with `--update-snapshots` every time → smoke, not a true regression gate.
- **No `visual-references` path exists anywhere** in the repo (grep on `visual-references|visual_references` returns nothing). The only baseline dirs are the two `*-snapshots/` dirs above.

## 4. Accessibility (axe) setup

- Dep: `@axe-core/playwright ^4.10.0` in `e2e/package.json` and used in help-center harness.
- **`e2e/tests/ui/a11y-marketing.ui.spec.ts`** (runs in `ui-chromium` project, NOT E2E_VISUAL-gated): axe `withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"])` over PAGES `["/", "/pricing", "/accessibility", "/trust", "/security"]`; plus keyboard-only nav (skip-to-content → `main#main`), `:focus-visible` outline assertions, reduced-motion (`motion-reduce:animate-none`), 320px reflow (WCAG 1.4.10), 200%/400% zoom-equivalent viewports (640/320 wide). Soft-skips if `/api/health` unreachable.
- **`apps/help-center/e2e/a11y.spec.ts`**: axe A/AA over `/`, `/getting-started`, `/articles/add-a-learner`, `/search?q=password`, `/contact`, 404 page.
- Manual AT evidence lives in `packages/accessibility-evidence`.

## 5. Deterministic fixtures / seeded users

- **No MSW anywhere** (no `msw` in any package.json or source; grep clean). Web unit tests run vitest in `environment: "node"` with a real in-process **PGlite** DB for DB-backed suites. Client-contract e2e journeys stub the BFF seam with Playwright `page.route` (see `e2e/tests/ui/teacher-parity.ui.spec.ts`).
- **Test database**: apps/web uses `@electric-sql/pglite`; the e2e webServer sets `PGLITE_DATA_DIR=e2e/.aivo-e2e-data` (isolated from dev `.aivo-data`); server auto-migrates + seeds on first request.
- **Seed**: `apps/web/src/server/db/seed.ts` — `seedIfEmpty(db)` seeds demo tenant `tenant-demo` (`DEFAULT_TENANT_ID` from `apps/web/src/server/core/rbac`). Learner roster ids: `liam`, `maya`, `ava`, `zoe` (liam has active IEP `iep-liam`, goals g1/g2/g3).
- **Session minting** (`e2e/utils/session.ts`): cookie `aivo_session` = compact HS256 JWS `{s: payload, iat}` signed with `COOKIE_SECRET || AUTH_SECRET` else `DEV_SECRET = "aivo-dev-cookie-secret-do-not-use-in-prod-0000"` (mirrors `apps/web/src/lib/auth/cookie-crypto.ts`). Exports: `Role`, `SEEDED` (teacher `ppl-alvarez`, therapist `ppl-reyes`, caregiver `ppl-lee`, parent `ppl-sarah`, learner `liam`, district_admin `ppl-okafor`, platform_admin `admin-e2e`, school_admin `school-e2e`, sped_lead `sped-e2e`), `mintCookie`, `mintTenantCookie(role, tenantId)`, `authHeaders`, `tenantAuthHeaders`, `teamParentHeaders`, `TENANT_B = "tenant-b"`, `TENANT_B_ACTORS`, `LEARNER_ID = "liam"`, `TEAM_FIXTURE` (UUIDs + `POST /api/__test__/seed-team-fixture`, must match `services/family-svc/src/routes/test-helpers.ts` DEFAULTS), `expectOk`, `get`.
- **Plane sessions** (`e2e/utils/plane-session.ts`): cookie `aivo_platform_session`; `PlaneRole` = PLATFORM_ADMIN | DEVOPS | FINANCE | SALES | MARKETING | SUPPORT | ENGINEERING | CUSTOMER_CARE | SECURITY; claims need platform audience/issuer + `mfa: true`.
- **UI login** (`e2e/utils/ui-login.ts`): `UI_LEARNER = {id:"liam", name:"Liam", pin:"4321", guardianUserId: ppl-sarah}`; provisioning via app's own `POST /api/parent/learners/:id/pin` + `POST /api/auth/learner-profiles` (device cookie `aivo_learner_profiles`), then session cookie stripped so login happens through the real PIN pad.
- **Staging fixture control plane** (AIVO-DR-0021-C): `e2e/fixtures/schema.ts` (`FIXTURE_ALIASES`, logical aliases like `learner.beta`), `e2e/fixtures/required-state.yaml` (revision `r2026-08-23.1`, rejects prod hosts/namespaces), converged by `scripts/ops/staging-fixture-controller.mts`; suites consume manifest via env `JOURNEY_FIXTURE_MANIFEST` + `e2e/utils/fixture-manifest.ts`. Journey inventory: `e2e/journeys/journey-manifest.yaml` (revision `r2026-08-20.2`) validated by `scripts/ci/check-journey-manifest.mjs`.
- Test-mode service seams (compose stack): `IDENTITY_TEST_MODE=1`, `FAMILY_TEST_MODE=1`, `ADMIN_TEST_MODE=1`, `BILLING_TEST_MODE=1` enable `/api/__test__/*` seed routes; fixture-control routes additionally need header `x-fixture-auth` = `FIXTURE_AUTH_TOKEN` (`e2e-fixture-auth-dev` in compose).

## 6. How e2e serves the web app

- Main config `webServer` (skipped entirely when `E2E_BASE_URL` set): command `E2E_WEB_CMD ?? "pnpm --filter @aivo/web exec next dev --turbopack"` (Turbopack dev), cwd = repo root, readiness URL `${baseURL}/api/health`, timeout 180s, `reuseExistingServer: !CI`; env spreads `process.env` (so NATS/COOKIE_SECRET flow through) and pins `PORT` and `PGLITE_DATA_DIR=<repo>/e2e/.aivo-e2e-data`.
- Plane config boots TWO Next dev servers: `pnpm --filter @aivo/platform-admin dev` on 3200 with `NEXT_PUBLIC_PLATFORM_FIXTURES=true`, `TZ=UTC`; and `next dev --port 3201` with fixtures `false`, `NEXT_DIST_DIR=.next-degraded`, `PLATFORM_ADMIN_ALLOWED_HOSTS=admin.aivolearning.com,localhost:3201,127.0.0.1:3201`.
- Help-center config boots `pnpm --filter @aivo/help-center dev` on 3100.
- Infra/baseline/iep-canonical configs have NO webServer by design.

## 7. docker-compose.e2e.yml (repo root)

Usage (header): `docker compose -f docker-compose.e2e.yml up -d --wait` → `pnpm exec playwright test e2e/tests --reporter=line` → `down -v`.
- Base services: `postgres` (16-alpine, aivo/aivo/aivo_e2e, host port **55433**), `redis` (7-alpine, host **56379**), `nats` (2.10-alpine, `-js -m 8222`, host **14222** client / **18222** monitoring), `jwt-keygen` (one-shot RS256 keypair into `jwt-keys` volume), `app-runtime-init` (creates non-BYPASSRLS `app_runtime` role, password `APP_RUNTIME_PASSWORD` default `e2e-app-runtime-pw`), `family-svc` (:3007, runs as app_runtime under RLS; `FAMILY_TEST_MODE=1`, `SEED_DATABASE_URL` owner role), `identity-svc` (:3001, `IDENTITY_TEST_MODE=1`), `integration-svc` (:3068), `iep-svc` (:3030), `comms-svc` (:3010).
- Profile `av`: `clamav` (stable_base, host 13310) — enable with `CLAMAV_HOST_E2E=clamav ... --profile av`.
- Profile `pilot`: `billing-svc` (:3009, `BILLING_TEST_MODE=1`), `web-v2` (= apps/web Dockerfile, :5000, `AUTH_MODE=custom`, `AIVO_PERSISTENCE=postgres`), `admin-svc` (:3005, `ADMIN_TEST_MODE=1`), `web-admin` (= apps/platform-admin Dockerfile, :5001).
- Migrations: run host-side once via `pnpm --filter @aivo/db run db:migrate` against compose postgres.

## 8. Root package.json scripts (the asked-for gates)

All audit scripts write findings JSON to `.sweep/findings-*.json`; human output `[P0/P1/P2] path:line message`; flags `--json`, `--quiet`; exit 1 on any P0/P1.

- **`ux:parity`** → `node scripts/check-ux-parity.mjs`. Web routes under `apps/web/src/app/{learner,parent,caregiver,teacher,therapist}` must have mobile parity in `apps/mobile/src/routeParity.ts`, an existing screen in `apps/mobile/src/screens/`, imported in `App.tsx`, and matching heading copy (via `apps/web/messages/en.json`). Findings: P1 `mobile_route_missing` / `mobile_screen_missing` / `mobile_screen_not_routed`, P2 `copy_divergence`. Findings file `.sweep/findings-ux-parity.json`.
- **`clicks:audit`** → `scripts/check-clicks-audit.mjs`. Scans apps/web/src + apps/mobile/src for dead clicks: P1 `dead_click`, `placeholder_copy`, `inert_button`; P2 `console_only`, `stuck_disabled`. → `.sweep/findings-check-clicks-audit.json`.
- **`forms:audit`** → `scripts/check-forms-audit.mjs`. P0 `fake_success` (setState-only submit, no fetch/api/mutate), P1 `inert_submit`, `noop_action`, P2 `unhandled_error`. → `.sweep/findings-check-forms-audit.json`.
- **`i18n:audit`** → `scripts/i18n-audit.mjs`. Canonical registry `packages/i18n-contract/locales.json`; surfaces `apps/web/messages`, `apps/help-center/messages`, `services/i18n-svc` maps. P0 missing catalog, P1 regression beyond baseline (`scripts/i18n-audit-baseline.json`), P2 absolute backlog; `--strict` promotes backlog to P1. Outputs `.sweep/findings-i18n-audit.json`, `docs/i18n/platform-i18n-matrix.json`, `docs/i18n/runtime-fallback-report.json`. Variants: `i18n:audit:strict`, `i18n:audit:update-baseline`, `i18n:inventory` (--quiet).
- **`no-fabricated-read-fallbacks`** → `scripts/check-fabricated-reads.mjs` (gate key same). Scans **`apps/web/src/lib/api`** for `viaService`/`viaServiceWrite` fallbacks that fabricate plausible data (string literal on name/title/label/description/*Name fields, or `new Date(`). P1 `fabricated_read_fallback`. → `.sweep/findings-check-fabricated-reads.json`.
- **`prod:no-demo`** → `scripts/check-prod-no-demo.mjs`. Demo residue in production paths (demo@…, "Alex Rivera", "John Doe", `demo-`/`sample-`/`dummy-`/`fake-` prefixes, MOCK_USER consts, fixture imports outside tests). P1 UI-visible, P2 util/server. → `.sweep/findings-check-prod-no-demo.json`.
- **`release:gate`** → `pnpm release-gate:selftest && node scripts/run-all-audits.mjs`. `run-all-audits.mjs` runs ~45 gates (GATES array at scripts/run-all-audits.mjs:43-112 — includes all of the above plus prod:gaps, rbac:audit, route:audit, admin:separation, billing/rostering/comms/mobile audits, platform-admin:no-fixtures, audit:mutation, …) through `scripts/release-gate/core.mjs`. **Zero-tolerance: exits 1 unless every gate has a script entry, exits 0, writes fresh schema-valid findings, and reports zero P0–P3. No allowlist/waiver.** Report: `.sweep/release-gate-report.json`. Engine pinned by `scripts/release-gate/__tests__/release-gate.test.mjs` + `scripts/__tests__/run-all-audits.test.mjs`. The render gates (`audit:network-policy-render`, `audit:guardrail-flags-render`) need `helm` + `kustomize` on PATH and otherwise fail `RENDER-TOOL-MISSING`; `scripts/dev/install-k8s-render-tools.sh` installs them (and `kubeconform` for `pnpm ci:k8s-validate`) at the CI pins so the whole gate can be proven locally before a push.

## 9. Exact local commands

Web unit tests (vitest, `apps/web/vitest.config.ts` — node env, `@` → src alias, 60s timeouts, PGlite-backed suites):
```bash
pnpm --filter @aivo/web test          # or: pnpm web:test  (== vitest run)
pnpm --filter @aivo/web test:watch
pnpm test                             # all workspace tests via turbo
```

E2E (from `/home/user/AIVO-LEARNING-ENTERPRISE-READY`):
```bash
pnpm install --frozen-lockfile               # root (runs the BFF)
cd e2e && npm install --no-audit --no-fund   # standalone harness deps (CI does exactly this)
npx playwright install chromium              # or set E2E_CHROMIUM_PATH=/path/to/chromium

# API suite (no browser; boots next dev + PGlite automatically):
npx playwright test --project=api            # CI shards: --shard=1/4 … 4/4

# Real-browser UI journeys (includes a11y-marketing):
npx playwright test --project=ui-chromium

# Visual goldens (linux chromium only; first run: add --update-snapshots):
E2E_VISUAL=1 npx playwright test --project=ui-chromium \
  tests/ui/admin-visual-matrix.ui.spec.ts tests/ui/admin-dashboard-visual.ui.spec.ts

# Platform-admin plane harness (boots :3200 + :3201 itself):
npx playwright test -c playwright.plane.config.ts
E2E_VISUAL=1 npx playwright test -c playwright.plane.config.ts   # plane visuals (no goldens committed yet)

# Broker integration (needs compose redis/nats up):
docker compose -f ../docker-compose.e2e.yml up -d redis nats
REDIS_URL=redis://127.0.0.1:56379 NATS_URL=nats://127.0.0.1:14222 E2E_INFRA=1 \
  npx playwright test --config playwright.infra.config.ts        # == npm run test:infra

# Real-service baseline stack (needs local Postgres 16 postgres/postgres):
npm run test:baseline-readiness

# Canonical IEP lifecycle (from repo root; owns its own Postgres + iep-svc):
pnpm e2e:iep-canonical

# Against a deployed target (skips local webServer):
E2E_BASE_URL=https://staging.aivolearning.com npx playwright test --project=staging-chromium
node ../scripts/ci/assert-journeys-ran.mjs journey-results.json  # zero-skip gate

# Help-center harness (boots :3100 itself):
npx playwright test --config apps/help-center/e2e/playwright.config.ts
# CI form: pnpm --filter @aivo/help-center exec playwright test help-center.spec.ts a11y.spec.ts --config e2e/playwright.config.ts

# Full docker e2e stack:
docker compose -f docker-compose.e2e.yml up -d --wait && pnpm exec playwright test e2e/tests --reporter=line
```

CI workflows: `.github/workflows/e2e.yml` (api shards + ui-chromium + iep-canonical), `ci.yml` (infra-integration, realinfra), `e2e-realinfra.yml`, `deploy-staging.yml` (staging-chromium → assert-journeys-ran; staging-contract/clerk projects, MIN_JOURNEYS gates 15/21), `help-center-e2e.yml`, `mobile-e2e.yml` (Maestro).

## 10. Notable gaps (decision-relevant)

- Visual suites all self-skip unless `E2E_VISUAL=1`; **no workflow sets it** — goldens exist only for the two admin ui specs (linux-chromium). Plane + help-center visual goldens are not committed (help-center CI regenerates with `--update-snapshots`, so it never diffs).
- No MSW; determinism comes from PGlite auto-seed, minted signed cookies, masked screenshots, `reducedMotion: "reduce"`, `TZ=UTC` (plane), and route-level `page.route` stubs per spec.
- No `e2e/visual-references/` directory exists; snapshot baselines live in Playwright's default `<spec>.ts-snapshots/` dirs.
