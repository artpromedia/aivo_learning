import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { OTP_JOURNEY_TEST_TIMEOUT_MS } from "./utils/otp-budget";
import { e2eDbDataDir } from "./utils/db-namespace";

/**
 * Black-box E2E config — three projects (WS6/WS7):
 *
 *   • `api` — the original non-browser suite: specs hit the running BFF over HTTP and assert the
 *     deny-by-default RBAC envelope (401/403) and real response shapes via the `request` fixture.
 *     No browser binaries required.
 *   • `ui-chromium` — REAL-BROWSER journeys under tests/ui/: a Chromium page walks the actual
 *     sign-in UI (learner profile tile + PIN pad; adult email form fail-closed), so the cookie is
 *     minted by the app's own login action, never by the harness. Requires browser binaries
 *     (`npx playwright install chromium`).
 *   • `staging-chromium` — exact-SHA journey evidence under tests/staging/: read-only black-box
 *     journeys designed to run against a DEPLOYED environment (set E2E_BASE_URL; the local
 *     webServer is skipped). deploy-staging.yml runs this project after the rollout health gate
 *     and BEFORE stamping `staging-certified-<sha>`, passing E2E_EXPECT_SHA so the /api/health
 *     `sha` field must match the deployed commit. Without E2E_BASE_URL the project self-skips.
 *
 * `webServer` boots apps/web from the repo root — UNLESS E2E_BASE_URL points the run at an
 * external deployment. The default is `next dev --turbopack`; override with E2E_WEB_CMD (e.g. a
 * prebuilt `next start`). Webpack dev hit Next's 80%-of-heap self-restart mid-lane in CI; cold
 * local parent-session-review/w1-a11y runs peaked at 6.1–6.7 GB RSS and took 103–127 s on
 * webpack versus 4.3 GB and 65–70 s on Turbopack. The PGlite data directory is resolved by `utils/db-namespace.ts`, which HONOURS
 * an explicit PGLITE_DATA_DIR or E2E_DB_NAMESPACE instead of pinning every invocation to one
 * fixed path; the server auto-migrates + seeds the demo tenant on first request, so the seeded
 * roster (liam, maya, …) is available in whichever namespace the invocation was given.
 */
const PORT = Number(process.env.E2E_PORT ?? 3000);
const EXTERNAL_BASE = process.env.E2E_BASE_URL; // deployed target — no local server
const baseURL = EXTERNAL_BASE ?? `http://127.0.0.1:${PORT}`;
const repoRoot = path.join(__dirname, "..");

const STAGING_FIXTURE_SPECS =
  /tests[\\/]staging[\\/](focus-browser-strict-lock|notification-destinations|invitation-identity-acceptance|invitation-collaboration-acceptance)\.spec\.ts/;
const HOMEWORK_OVERSIGHT_SPEC =
  /tests[\\/]staging[\\/]homework-oversight[\\/]family-sharing\.spec\.ts$/;
const CANONICAL_IEP_S12_SPEC = /tests[\\/]staging[\\/]iep-canonical-s12\.spec\.ts$/;

/**
 * Browser-provisioning escape hatch. CI runs `npx playwright install chromium`,
 * which downloads exactly the build the resolved @playwright/test expects. But
 * sandboxes and air-gapped runners pre-provision a FIXED browser set (with
 * downloads disabled), and Playwright then aborts at launch — "Executable
 * doesn't exist at …chromium_headless_shell-<build>" — before any test logic
 * runs, which reads as four red UI specs that have nothing to do with the app.
 * Point E2E_CHROMIUM_PATH at the pre-installed binary to use it instead. Unset
 * (CI, local dev) keeps Playwright's own resolution untouched.
 */
const chromiumExecutable = process.env.E2E_CHROMIUM_PATH;
const browserLaunch = chromiumExecutable
  ? { launchOptions: { executablePath: chromiumExecutable } }
  : {};

export default defineConfig({
  testDir: "./tests",
  // Writes the per-invocation state manifest (run id/attempt, SHA, PGlite namespace) before
  // any test runs — evidence that survives every outcome. See global-setup.ts.
  globalSetup: "./global-setup.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  // The JSON reporter is what makes "did every journey actually run?" checkable
  // in CI. Without it the staging lane could only report a process exit code,
  // and a fully-skipped run exits 0 — see scripts/ci/assert-journeys-ran.mjs.
  //
  // Every lane of one workflow job used to write the SAME journey-results.json
  // / playwright-report, so a later lane (or an early failure) overwrote the
  // evidence of an earlier one. The paths are env-driven so deploy-staging.yml
  // gives core, fixture, contract and Clerk lanes their own files; local runs
  // keep the historical names.
  reporter: process.env.CI
    ? [
        ["list"],
        ["html", { open: "never", outputFolder: process.env.PLAYWRIGHT_HTML_REPORT || "playwright-report" }],
        ["json", { outputFile: process.env.JOURNEY_RESULTS_FILE || "journey-results.json" }],
      ]
    : "list",
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR || "test-results",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    extraHTTPHeaders: { "content-type": "application/json" },
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    // Non-browser project: specs use the APIRequestContext only.
    {
      name: "api",
      // iep-canonical has its OWN harness (playwright.iep-canonical.config.ts
      // boots a scratch Postgres + iep-svc process via e2e/iep-canonical/);
      // under this config those fixtures never run, so the spec must not be
      // collected here — it runs via `pnpm e2e:iep-canonical`.
      testIgnore: [
        /tests[\\/]learning-loop[\\/]/,
        /tests[\\/]ui[\\/]/,
        /tests[\\/]staging[\\/]/,
        /tests[\\/]plane[\\/]/,
        // LJ wave acceptance journeys (tests/lj/): gated on AIVO_LJ_ACCEPTANCE=1
        // and run only through their own configs (e.g.
        // playwright.lj-scratchpad-turnin.config.ts) against staging.
        /tests[\\/]lj[\\/]/,
        // Full-stack certification journeys have their OWN harness
        // (playwright.fullstack.config.ts, booted by e2e/fullstack/run.sh):
        // the specs hard-fail without that stack by design, so they must
        // never be collected here — they run via `pnpm e2e:fullstack`.
        /tests[\\/]fullstack[\\/]/,
        // D06 red-team real-service probes: own config (playwright.redteam.config.ts).
        /tests[\\/]redteam[\\/]/,
        // FD-2 discovery journeys against the production web build: own config
        // (playwright.discovery-ui.config.ts, `pnpm e2e:discovery-ui`). The spec
        // reads DISCOVERY_UI_RUNTIME_JSON at load, so collecting it here fails
        // the whole api run before any test starts.
        /tests[\\/]discovery-ui[\\/]/,
        // LJ wave acceptance journeys: own configs (playwright.lj-discovery.config.ts,
        // playwright.lj-staging.config.ts), gated on AIVO_LJ_ACCEPTANCE=1; CI only typechecks them.
        /tests[\\/]learner-journeys[\\/]/,
        // Investor case study screens: a browser suite with its own config
        // (playwright.investor-case-study.config.ts, `pnpm test:case-study-e2e`),
        // which starts the web app and launches Chromium. This project installs
        // no browser, so collecting the spec here failed all three of its tests
        // at launch (E2E run 43328756041, api-lanes).
        /tests[\\/]investor-case-study[\\/]/,
        /public-enquiry-platform-lead\.e2e\.spec\.ts$/,
        /iep-canonical\.e2e\.spec\.ts/,
        // WS8 adaptive-persona & PR2 district-adoption release gates run
        // exclusively against live staging via their dedicated configs.
        /adaptive-persona(?:\.service)?\.spec\.ts$/,
        /district-learner-adoption\.spec\.ts$/,
        // LS5 Studio matrix launches Chromium via its dedicated config
        // (playwright.studio-matrix.config.ts); the api project installs no browser.
        /learning-studio-matrix\.spec\.ts$/,
        // LJ WS6 learner journeys: browser specs gated by AIVO_LJ_ACCEPTANCE,
        // run through playwright.learner-journeys.config.ts only.
        /tests[\\/]learner-journeys[\\/]/,
        // HW-AG1-5 handwriting pad: a hermetic browser spec with its own config
        // (tests/handwriting/playwright.config.ts), run by ci.yml
        // real-service-journeys after Chromium is installed. This project
        // installs no browser.
        /tests[\\/]handwriting[\\/]/,
      ],
    },
    // Real-browser UI-login journeys (WS6). Kept in their own directory so the
    // api project never needs browser binaries.
    {
      name: "ui-chromium",
      testMatch: /tests[\\/]ui[\\/].*\.ui\.spec\.ts/,
      // CI (e2e.yml ui-journeys) runs this project as explicit lanes, each an
      // enumerated list of spec files grouped by the route family they
      // compile, on its own runner with its own fresh dev server: one `next
      // dev` holding many distinct route families is what exhausted the 7 GB
      // runners (runs 33381643353, 40533012355, 41743382508, 41754943312,
      // 41789574867 — Next restarting itself at 80 % of its heap or the VM
      // reclaimed, every executed test green). No shard filter and no
      // exclusion flag any more: locally (e2e:* scripts, the district
      // certification step, staging lanes) the full suite is collected, and
      // scripts/ci/__tests__/e2e-heavy-isolation.test.mjs proves every
      // tests/ui/*.ui.spec.ts file sits in exactly one CI lane.
      use: {
        ...devices["Desktop Chrome"],
        // UI specs drive forms/navigation — the JSON default would corrupt
        // multipart/form posts the browser makes.
        extraHTTPHeaders: {},
        screenshot: "only-on-failure",
        ...browserLaunch,
      },
    },
    // Exact-SHA staging journeys (WS7). Read-only against a deployed target.
    // The WS-6 Clerk matrix is deliberately NOT matched here: it needs
    // prerequisites this lane does not provision (fixture token, Clerk test
    // mode), and this lane's zero-skip certification assert would go red on
    // the first deploy after merge. It runs as its own project below, behind
    // its own provisioning-gated deploy step (closure artifact, gate 3).
    // The exchange-contract specs (canonical-host, exchange-contract-live)
    // are excluded for the same reason: canonical-host is gated on apex DNS
    // (E2E_APEX_URL) that may not exist yet, and the adopted acceptance file
    // carries certification-honest test.fixme rows Playwright reports as
    // skipped — either would turn this lane's zero-skip gate red.
    {
      name: "staging-chromium",
      testMatch: /tests[\\/]staging[\\/].*\.spec\.ts/,
      testIgnore: [
        /clerk-adult-journeys\.spec\.ts/,
        /canonical-host\.spec\.ts/,
        /exchange-contract-live\.spec\.ts/,
        /exchange-fault-isolated\.spec\.ts/,
        STAGING_FIXTURE_SPECS,
        HOMEWORK_OVERSIGHT_SPEC,
        CANONICAL_IEP_S12_SPEC,
      ],
      use: {
        ...devices["Desktop Chrome"],
        extraHTTPHeaders: {},
        screenshot: "only-on-failure",
        ...browserLaunch,
      },
    },
    {
      name: "staging-iep-s12-chromium",
      testMatch: CANONICAL_IEP_S12_SPEC,
      retries: 0,
      use: {
        ...devices["Desktop Chrome"],
        extraHTTPHeaders: {},
        screenshot: "only-on-failure",
        ...browserLaunch,
      },
    },
    // This journey mutates a disposable worksheet's sharing grant. Keep it
    // out of the read-only staging certification run.
    {
      name: "staging-homework-oversight-chromium",
      testMatch: HOMEWORK_OVERSIGHT_SPEC,
      retries: 0,
      use: {
        ...devices["Desktop Chrome"],
        extraHTTPHeaders: {},
        screenshot: "only-on-failure",
        ...browserLaunch,
      },
    },
    // Fixture-manifest journeys: they sign in as the FIXTURE parent and read
    // aliases from a converged JOURNEY_FIXTURE_MANIFEST, which deploy-staging
    // journey-evidence converges in its own step before running this project.
    {
      name: "staging-fixture-chromium",
      testMatch: STAGING_FIXTURE_SPECS,
      use: {
        ...devices["Desktop Chrome"],
        extraHTTPHeaders: {},
        screenshot: "only-on-failure",
        ...browserLaunch,
      },
    },
    // WS-6 Clerk adult journey matrix (21 journeys, per-flow identity
    // invariants). Certification-hard once its lane runs: the deploy step
    // sets E2E_REQUIRE_STAGING_CREDS=1 only when the prerequisites are
    // provisioned, so partial provisioning fails loud instead of skipping.
    {
      name: "staging-clerk-chromium",
      testMatch: /tests[\\/]staging[\\/]clerk-adult-journeys\.spec\.ts/,
      // Per-PROJECT budget (red-team §A): the OTP drivers' bounded rate-limit
      // recovery (utils/otp-budget.ts — worst case 190s of waits + the
      // exchange) must fit inside the test timeout, and the global 60s stays
      // untouched so genuine hangs in every other lane still fail fast. The
      // drivers assert this fit at runtime; tests/otp-budget-contract.spec.ts
      // pins it in CI.
      timeout: OTP_JOURNEY_TEST_TIMEOUT_MS,
      use: {
        ...devices["Desktop Chrome"],
        extraHTTPHeaders: {},
        screenshot: "only-on-failure",
        ...browserLaunch,
      },
    },
    // Exchange-contract acceptance rows the LIVE lane can assert (design
    // handoff 10-acceptance-criteria), split by their ACTUAL dependency so a
    // waived Clerk matrix never silently drops provider-independent checks:
    //
    //   staging-contract-chromium — canonical-host apex 308 discipline. Needs
    //   no Clerk credential (gated only on E2E_APEX_URL until apex DNS
    //   exists — it self-reports PENDING, never a silent pass), so
    //   deploy-staging.yml runs it in EVERY mode, Clerk waived or not.
    //
    //   staging-clerk-exchange-chromium — the adopted acceptance stubs
    //   (exchange-contract-live.spec.ts) sign in through password/OTP-backed
    //   Clerk fixtures, so they belong to the Clerk lane and share its
    //   applicability decision.
    //
    // Both stay OUTSIDE the zero-skip ran-count gates: the adopted file keeps
    // genuinely server-fault rows as test.fixme naming the hermetic suite
    // that proves each one, and Playwright reports fixme as skipped. The
    // workflow enumerates their skips (ALLOW_SKIPS) and gates on failures.
    {
      name: "staging-contract-chromium",
      testMatch: /tests[\\/]staging[\\/]canonical-host\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        extraHTTPHeaders: {},
        screenshot: "only-on-failure",
        ...browserLaunch,
      },
    },
    {
      name: "staging-clerk-exchange-chromium",
      testMatch: /tests[\\/]staging[\\/]exchange-contract-live\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        extraHTTPHeaders: {},
        screenshot: "only-on-failure",
        ...browserLaunch,
      },
    },
    // Isolated controlled browser fault/timing/a11y+44px harness. Gated on
    // E2E_EXCHANGE_FAULT_ISOLATED=1 + disposable Clerk fixture identity.
    {
      name: "staging-exchange-fault-chromium",
      testMatch: /tests[\\/]staging[\\/]exchange-fault-isolated\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        extraHTTPHeaders: {},
        screenshot: "only-on-failure",
        ...browserLaunch,
      },
    },
  ],
  // With an external target there is nothing to boot — and booting would
  // shadow the deployment under test.
  webServer: EXTERNAL_BASE
    ? undefined
    : {
        command: process.env.E2E_WEB_CMD ?? "pnpm --filter @aivo/web exec next dev --turbopack",
        cwd: repoRoot,
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        stdout: "pipe",
        stderr: "pipe",
        env: {
          // Pass the runner's env through so the real-infra job can hand the web
          // server NATS_URL + NATS_JETSTREAM=on (see e2e/tests/realinfra). The two
          // pins below always win for test isolation.
          ...(process.env as Record<string, string>),
          PORT: String(PORT),
          // Resolved, never hard-pinned. Every sequential Playwright invocation used to be
          // handed the SAME directory, so a row one shard wrote was still there when a later
          // shard signed in as the same user — `language-picker` set the seeded teacher to
          // Spanish and `teacher-parity`, six shards later, asserted English against pages the
          // account-language tier had already switched. e2eDbDataDir() honours an explicit
          // PGLITE_DATA_DIR, then E2E_DB_NAMESPACE, then the stable local default. See
          // utils/db-namespace.ts and docs/e2e/teacher-locale-contamination-reproduction.md.
          PGLITE_DATA_DIR: e2eDbDataDir(),
          // Next dev restarts itself near the heap cap ("approaching the used
          // memory threshold") — mid-restart requests killed learner journeys
          // with ERR_EMPTY_RESPONSE (run #1852). Give the dev server headroom.
          NODE_OPTIONS: "--max-old-space-size=6144",
        },
      },
});
