import { createServer, type Server } from "node:http";
import { test, expect, type BrowserContext, type Page, type Request } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mintTenantCookie } from "../../utils/session";

/**
 * District dashboard RELEASE CERTIFICATION (quality-engineering prompt,
 * WS-D journey + WS-E fault-injection + WS-G accessibility/visual).
 *
 * Same harness contract as district-failure-model.ui.spec.ts: the REAL web
 * server (transport, classification, incident derivation, rendering) runs
 * end-to-end against a scenario-controlled upstream standing in for
 * admin-svc + identity-svc. The stub is deterministic per scenario — no
 * production mocks, no fabricated success paths; the authenticated
 * REAL-BACKEND probe lives in scripts/smoke/district-staging-probe.mjs and
 * the deploy-staging `district-fixture-probe` job.
 *
 *   E2E_PORT=3100 ADMIN_SVC_URL=http://127.0.0.1:4610 \
 *   IDENTITY_SVC_URL=http://127.0.0.1:4610 COMMS_SVC_URL=http://127.0.0.1:4610 \
 *   JWT_PRIVATE_KEY="$(cat <any RS256 PKCS8 pem>)" \
 *   npx playwright test tests/ui/district-certification.ui.spec.ts --project=ui-chromium
 *
 * (JWT_PRIVATE_KEY lets the web server mint its service token; the stub
 * never verifies it, so an ephemeral throwaway key is correct here.)
 * Without the stub env the spec self-skips locally — but CI RUNS it: e2e.yml
 * carries a dedicated blocking step with this exact env, so the district
 * certification can never silently skip out of the release gate. Visual
 * goldens additionally gate on E2E_VISUAL=1 (platform-renderer coupled).
 */

const STUB_PORT = 4610;
const TENANT = "tenant-demo";
const DISTRICT_NAME = "Riverbend Unified School District";
const stubConfigured = process.env.ADMIN_SVC_URL === `http://127.0.0.1:${STUB_PORT}`;
const visual = process.env.E2E_VISUAL === "1";

/**
 * WS-E scenario vocabulary — the 13 required faults plus the healthy and
 * legitimate-empty control rows:
 *   live            healthy control (full deterministic payload)
 *   down            admin-svc process unavailable (socket reset), NO stale
 *   route_404       overview route absent — the 2026-08 outage signature
 *   feature_disabled typed 503 kill-switch envelope {code:"feature_disabled"}
 *   db_unavailable  service up, database down, no LKG (all envelopes fail)
 *   one_source      exactly one sub-read fails (statement_timeout)
 *   timeout         upstream hangs past the web transport's total budget
 *   contract_invalid 200 JSON that violates the shared contract
 *   http_401        identity not accepted
 *   http_403        identity accepted, permission refused
 *   http_429        throttled, Retry-After: 1
 *   http_503_plain  untyped 503 (NOT the kill switch)
 *   stale_lkg       shared outage covered by last-known-good snapshots
 *   empty_district  legitimately empty tenant (zeros are REAL zeros)
 *   nc_compliance   compliance genuinely not set up (setup, not an outage)
 */
type Scenario =
  | "live"
  | "down"
  | "route_404"
  | "feature_disabled"
  | "db_unavailable"
  | "one_source"
  | "timeout"
  | "contract_invalid"
  | "http_401"
  | "http_403"
  | "http_429"
  | "http_503_plain"
  | "stale_lkg"
  | "empty_district"
  | "nc_compliance";

let scenario: Scenario = "live";
let overviewHits = 0;
let stub: Server;

const READ_AT = () => new Date().toISOString();
const SNAP_AT = "2026-08-23T18:15:00.000Z";

function envelope(state: string, extra: Record<string, unknown> = {}) {
  return { state, readAt: READ_AT(), ...extra };
}

const SOURCE_KEYS = [
  "organizationSummary",
  "schools",
  "learners",
  "seats",
  "participationTrend",
  "integrationHealth",
  "staffInvites",
  "branding",
  "districtSped",
  "auditActivity",
  "compliance",
  "learnersBySchool",
  "setupSignals",
  "rosterHealth",
] as const;

function sourcesAll(env: () => Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(SOURCE_KEYS.map((k) => [k, env()]));
}

/**
 * The REAL district-tier control model (@aivo/admin-contracts compliance.ts,
 * mirrored by admin.dashboard.compliance.control.* messages). Synthetic ids
 * would make the methodology drawer throw MISSING_MESSAGE — which the
 * journey's console-hygiene gate rightly refuses.
 */
const DISTRICT_CONTROLS = [
  "dpa-status",
  "ferpa-agreement",
  "coppa-consent",
  "data-residency",
  "retention-configured",
  "sso-enforcement",
  "mfa-adoption",
  "staff-access-reviews",
  "staff-training",
  "roster-accuracy",
  "consent-coverage",
  "iep-timeliness",
  "dormant-accounts",
  "export-hygiene",
  "required-notices",
  "policy-exceptions",
];

const COMPLIANCE_OK = {
  state: "ok",
  score: 92,
  calculationVersion: "district-evidence-v1",
  controlModel: DISTRICT_CONTROLS,
  includedControls: DISTRICT_CONTROLS,
  excludedControls: [],
  weights: {},
  missingEvidence: ["mfa-adoption", "staff-training"],
  reasonCode: "",
  remediationPath: "/admin/district/settings",
};

/** The deterministic healthy payload (contract-valid, ministry-shaped). */
function liveBody(): Record<string, unknown> {
  return {
    districtId: TENANT,
    districtName: DISTRICT_NAME,
    orgKind: "district",
    seatLimit: 13800,
    generatedAt: READ_AT(),
    windowDays: 7,
    periodResolution: { requested: "7d", resolved: true, windowDays: 7, source: "fixed" },
    sources: sourcesAll(() => envelope("ok")),
    schools: { total: 24, delta30d: 0 },
    learners: { total: 12847, delta30d: 260 },
    pilots: { activeTotal: 2, delta30d: 0, list: [] },
    compliance: COMPLIANCE_OK,
    setupSignals: { schoolsCount: 24, adminsCount: 3, rosteringCount: 24, brandingDone: true },
    trend: [],
    trendDays: [
      { day: "2026-08-22", observed: true, mastery: 61, onTrack: 70, atRisk: 20, needsSupport: 10 },
      { day: "2026-08-23", observed: false, mastery: null, onTrack: null, atRisk: null, needsSupport: null },
    ],
    hasTrend: true,
    observedTrendDays: 1,
    learnersBySchool: {
      total: 12847,
      slices: [
        { schoolId: "s1", name: "Cedar Park Elementary", kind: "school", learners: 812 },
        { schoolId: "other", name: null, kind: "other", schoolsInGroup: 23, learners: 12035 },
      ],
    },
    spedSummary: {
      activeIepGoals: 40,
      activeCaseloadAssignments: 30,
      upcomingIepReviews: 12,
      activeInterventions: 26,
      reviewWindowDays: 120,
      bySchool: [
        {
          schoolId: "s1",
          schoolName: "Cedar Park Elementary",
          activeIepGoals: 8,
          activeCaseloadAssignments: 6,
          upcomingIepReviews: 3,
          activeInterventions: 4,
        },
      ],
    },
    recentActivity: [
      {
        id: "act-1",
        action: "school.created",
        title: "School added",
        icon: "school",
        subtitle: "Cedar Park Elementary",
        actorName: "Jane Okafor",
        createdAt: READ_AT(),
      },
    ],
    schoolsNotRostered: 0,
  };
}

function overviewBodyFor(kind: Scenario): Record<string, unknown> {
  const base = liveBody();
  switch (kind) {
    case "stale_lkg": {
      const staleEnv = () =>
        envelope("stale", {
          reasonCode: "db_unreachable",
          retryable: true,
          failureDomain: "district-overview",
          snapshotAt: SNAP_AT,
        });
      return { ...base, sources: sourcesAll(staleEnv) };
    }
    case "db_unavailable": {
      // Database down, NO last-known-good coverage: honest nulls everywhere.
      const downEnv = () =>
        envelope("unavailable", {
          reasonCode: "db_unreachable",
          retryable: true,
          failureDomain: "district-overview",
        });
      return {
        ...base,
        sources: sourcesAll(downEnv),
        schools: null,
        learners: null,
        pilots: null,
        compliance: { ...COMPLIANCE_OK, state: "unavailable", score: null },
        setupSignals: null,
        trend: [],
        trendDays: null,
        hasTrend: false,
        observedTrendDays: 0,
        learnersBySchool: null,
        spedSummary: null,
        recentActivity: null,
        schoolsNotRostered: null,
      };
    }
    case "one_source":
      return {
        ...base,
        sources: {
          ...sourcesAll(() => envelope("ok")),
          auditActivity: envelope("unavailable", {
            reasonCode: "statement_timeout",
            retryable: true,
            failureDomain: "district-overview",
          }),
        },
        recentActivity: null,
      };
    case "empty_district":
      return {
        ...base,
        sources: sourcesAll(() => envelope("ok")),
        schools: { total: 0, delta30d: 0 },
        learners: { total: 0, delta30d: 0 },
        pilots: { activeTotal: 0, delta30d: 0, list: [] },
        compliance: COMPLIANCE_OK,
        setupSignals: { schoolsCount: 0, adminsCount: 1, rosteringCount: 0, brandingDone: false },
        trendDays: [],
        hasTrend: false,
        observedTrendDays: 0,
        learnersBySchool: { total: 0, slices: [] },
        spedSummary: {
          activeIepGoals: 0,
          activeCaseloadAssignments: 0,
          upcomingIepReviews: 0,
          activeInterventions: 0,
          reviewWindowDays: 120,
          bySchool: [],
        },
        recentActivity: [],
        schoolsNotRostered: 0,
      };
    case "nc_compliance":
      return {
        ...base,
        sources: {
          ...sourcesAll(() => envelope("ok")),
          compliance: envelope("not_configured", { reasonCode: "evidence_not_started" }),
        },
        compliance: {
          state: "not_configured",
          score: null,
          calculationVersion: "district-evidence-v1",
          controlModel: DISTRICT_CONTROLS,
          includedControls: [],
          excludedControls: [],
          weights: {},
          missingEvidence: [],
          reasonCode: "evidence_not_started",
          remediationPath: "/admin/district/settings",
        },
      };
    default:
      return base;
  }
}

test.beforeAll(async () => {
  stub = createServer((req, res) => {
    const url = req.url ?? "";
    if (req.method === "POST" && url.startsWith("/__scenario")) {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        scenario = (JSON.parse(body) as { name: Scenario }).name;
        overviewHits = 0;
        res.writeHead(204).end();
      });
      return;
    }
    if (req.method === "GET" && url.startsWith("/__hits")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ overviewHits }));
      return;
    }
    if (url.startsWith("/api/comms/tasks")) {
      // Task-center (notifications bell): a healthy, empty inbox — so the
      // journey's network-hygiene gate measures the DISTRICT surface, not a
      // harness-absent comms service. Point COMMS_SVC_URL at this stub.
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ tasks: [], unread: 0 }));
      return;
    }
    if (url.startsWith("/api/auth/memberships")) {
      // identity-svc stays UP in every scenario: header identity must not
      // depend on the analytics overview (WS-F).
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          workspaces: [
            { tenantId: TENANT, tenantName: DISTRICT_NAME, type: "B2B_DISTRICT", role: "district_admin", current: true },
          ],
        }),
      );
      return;
    }
    if (url.startsWith("/api/internal/iep/cutover")) {
      // Tenant IEP cutover flag read by web's readDistrictIepSummary(): this
      // hermetic harness exercises the web-local PGlite IEP compliance model.
      const parsed = new URL(url, `http://127.0.0.1:${STUB_PORT}`);
      const tenantId = parsed.searchParams.get("tenantId") ?? TENANT;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ tenantId, enabled: false }));
      return;
    }
    if (url.startsWith("/api/district/setup")) {
      // DistrictFirstRunChecklist fetches setup state on /admin mount; answer
      // with completed setup so the dashboard hygiene gate stays 404-free.
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          district: { id: TENANT, name: DISTRICT_NAME },
          setupComplete: true,
          canComplete: true,
          counts: { schools: 24, staff: 3, learners: 12847, pendingInvites: 0 },
          checklist: {
            schools: true,
            staff: true,
            branding: true,
            sso: true,
            rostering: true,
            dataAgreement: true,
            seats: true,
            learnerCredentials: true,
          },
        }),
      );
      return;
    }
    if (url.includes("/overview")) {
      overviewHits += 1;
      switch (scenario) {
        case "down":
          req.socket.destroy();
          return;
        case "route_404":
          res.writeHead(404, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "not_found" }));
          return;
        case "feature_disabled":
          res.writeHead(503, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              code: "feature_disabled",
              feature: "district_enterprise_mode",
              message: "District enterprise mode is disabled for this deployment.",
            }),
          );
          return;
        case "timeout": {
          // Hang past the transport's TOTAL budget (15s); clean up if the
          // client aborts first (it will — AbortSignal.timeout per attempt).
          const timer = setTimeout(() => {
            res.writeHead(204).end();
          }, 20_000);
          req.on("close", () => clearTimeout(timer));
          return;
        }
        case "contract_invalid":
          res.writeHead(200, { "content-type": "application/json", "x-aivo-contract": "1" });
          res.end(JSON.stringify({ totally: "unrelated", learners: "twelve thousand" }));
          return;
        case "http_401":
          res.writeHead(401, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "unauthorized" }));
          return;
        case "http_403":
          res.writeHead(403, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "forbidden" }));
          return;
        case "http_429":
          res.writeHead(429, { "content-type": "application/json", "retry-after": "1" });
          res.end(JSON.stringify({ error: "rate_limited" }));
          return;
        case "http_503_plain":
          res.writeHead(503, { "content-type": "text/plain" });
          res.end("Service Unavailable");
          return;
        default:
          res.writeHead(200, { "content-type": "application/json", "x-aivo-contract": "1" });
          res.end(JSON.stringify(overviewBodyFor(scenario)));
          return;
      }
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not_found" }));
  });
  await new Promise<void>((resolve) => stub.listen(STUB_PORT, "127.0.0.1", resolve));
});

test.afterAll(async () => {
  await new Promise<void>((resolve, reject) => stub.close((err) => (err ? reject(err) : resolve())));
});

async function setScenario(name: Scenario): Promise<void> {
  await fetch(`http://127.0.0.1:${STUB_PORT}/__scenario`, {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

async function stubOverviewHits(): Promise<number> {
  const res = await fetch(`http://127.0.0.1:${STUB_PORT}/__hits`);
  return ((await res.json()) as { overviewHits: number }).overviewHits;
}

async function signIn(context: BrowserContext, baseURL: string): Promise<void> {
  const [name, value] = mintTenantCookie("district_admin", TENANT).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
}

/**
 * Browser-side hygiene ledger (journey step 13/14): console errors, page
 * crashes, failed network requests and HTTP >= 400 responses observed by
 * the browser. Certification requires all four EMPTY at journey end.
 *
 * The ledger is SCOPED to the certified surface: pause() suspends the
 * console/network collectors while the journey visits drill-down subpages
 * (their sub-reads hit endpoints this harness's stub deliberately does not
 * implement, and their own depth is certified by admin-journeys.ui.spec);
 * resume() re-arms them back on the dashboard. Uncaught page ERRORS are
 * never paused — a crash anywhere in the journey fails certification.
 *
 * Network entries belong to the page that ISSUED the request, whenever its
 * outcome arrives. A drill-down read can answer after resume(): goBack()
 * here is a same-document navigation and the dashboard reached
 * "networkidle" long before, so a networkidle wait returns at once, and in
 * dev (React strict mode) every read is issued twice, the second copy
 * queued behind the first in Chromium's six sockets per host. Runs
 * 47276787350 and 47349283105 counted exactly those late 404s against the
 * dashboard. So the network ledgers skip only a request issued while
 * paused FROM a page other than the dashboard, read from its Referer:
 * Chromium fixes it at fetch() time from the document URL, pushState and
 * popstate included (admin pages send strict-origin-when-cross-origin).
 * Every read the dashboard makes is judged, including the ones it makes
 * when it remounts after goBack(), before resume() runs.
 */
const DASHBOARD_PATH = "/admin";
const DISTRICT_HARNESS_SERVICES = new Set(["admin", "identity", "comms"]);

/**
 * A response the harness DESIGNED to happen: the BFF answers 503
 * SERVICE_UNCONFIGURED for a service this harness deliberately leaves
 * unstubbed (e.g. governance on the exports drill-down), and the caller
 * falls back in-process. Only that exact shape is tolerated — and never
 * for the district services themselves.
 */
function isDesignedUnconfiguredFallback(status: number, url: string): boolean {
  if (status !== 503) return false;
  const m = url.match(/\/api\/bff\/([a-z-]+)\//);
  return m !== null && !DISTRICT_HARNESS_SERVICES.has(m[1]);
}

function collectHygiene(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];
  const errorResponses: string[] = [];
  let collecting = true;
  const fromDrillDown = new WeakSet<Request>();
  page.on("request", (req) => {
    if (collecting) return;
    const referer = req.headers()["referer"];
    if (referer && new URL(referer).pathname !== DASHBOARD_PATH) fromDrillDown.add(req);
  });
  const judged = (req: Request) => !fromDrillDown.has(req);
  page.on("console", (msg) => {
    if (!collecting || msg.type() !== "error") return;
    // The browser's network-failure mirror ("Failed to load resource…")
    // carries no URL, so network hygiene is certified via the STRUCTURED
    // ledgers below (which do). Every other console error stays strict.
    if (/^Failed to load resource/.test(msg.text())) return;
    consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  page.on("requestfailed", (req) => {
    if (!judged(req)) return;
    // ERR_ABORTED is a client-initiated cancellation (the Next router aborts
    // superseded RSC fetches by design), not a network failure.
    if (req.failure()?.errorText === "net::ERR_ABORTED") return;
    failedRequests.push(`${req.method()} ${req.url()} — ${req.failure()?.errorText ?? "?"}`);
  });
  page.on("response", (res) => {
    if (!judged(res.request()) || res.status() < 400) return;
    if (isDesignedUnconfiguredFallback(res.status(), res.url())) return;
    errorResponses.push(`${res.status()} ${res.url()}`);
  });
  return {
    consoleErrors,
    pageErrors,
    failedRequests,
    errorResponses,
    pause: () => {
      collecting = false;
    },
    resume: () => {
      collecting = true;
    },
  };
}

async function openDashboard(
  browser: Parameters<Parameters<typeof test>[2]>[0]["browser"],
  baseURL: string,
  opts: { viewport?: { width: number; height: number }; period?: string } = {},
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    viewport: opts.viewport ?? { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  await signIn(context, baseURL);
  const page = await context.newPage();
  await page.goto(`/admin${opts.period ? `?period=${opts.period}` : ""}`);
  await page.getByRole("button", { name: /Refresh/ }).waitFor();
  return { context, page };
}

const BANNED_INTERNALS = [
  "admin-svc",
  "district_mastery_daily",
  "integration_connections",
  "district_activity_log",
  "capability_missing",
  "feature_disabled",
  "db_unreachable",
  "statement_timeout",
  "contract_mismatch",
  TENANT, // raw tenant id never renders — the org is named, not keyed
];

async function expectNoInternals(page: Page): Promise<void> {
  const html = await page.locator("main").innerHTML();
  for (const banned of BANNED_INTERNALS) {
    expect(html, `customer DOM must not contain "${banned}"`).not.toContain(banned);
  }
}

async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .include("main")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
}

/**
 * The single-incident invariant: ONE visible banner heading, no per-source
 * warning wall. Counted by HEADING role — the polite live region announces
 * the same phrase for screen readers, which is correct and must not count
 * as a second banner.
 */
async function expectSingleIncidentBanner(page: Page): Promise<void> {
  const main = page.locator("main");
  await expect(
    main.getByRole("heading", { name: "District data is temporarily unavailable" }),
  ).toHaveCount(1);
  expect(await main.getByText("Warning", { exact: true }).count()).toBe(0);
}

/** No incident banner at all (healthy / access-limited / setup states). */
async function expectNoIncidentBanner(page: Page): Promise<void> {
  expect(
    await page
      .locator("main")
      .getByRole("heading", { name: "District data is temporarily unavailable" })
      .count(),
  ).toBe(0);
}

// ---------------------------------------------------------------------------
// WS-D — the 14-step district administrator journey
// ---------------------------------------------------------------------------

/**
 * Everything the journey makes `next dev` compile, requested once before its
 * clock starts. Each route compiles on its first request, and on a loaded
 * runner that alone outran the journey's 180 s budget: run 47349283105 spent
 * 63.9 s on /admin, 13.7 s on /signin, 42.3 s on /admin/district/learners,
 * 27.6 s on /admin/district/admins and 23.6 s on /admin/district/exports
 * before the journey reached step 12. The API routes are the ones the
 * dashboard's client components read on mount (the BFF catch-all is one
 * route for every service). Warming them in a hook with its own budget
 * keeps the journey's 180 s a measure of the journey, not of the compiler.
 */
const JOURNEY_SESSION_ROUTES = [
  "/admin?period=7d",
  "/admin/district/learners",
  "/admin/district/admins",
  "/admin/district/exports",
  "/api/public/locale-options?displayLocale=en",
  "/api/account/language-preferences",
  "/api/bff/identity/api/auth/memberships",
];
const WARM_UP_BUDGET_MS = 360_000;

test.describe("district certification journey (WS-D)", () => {
  test.skip(!stubConfigured, "run with ADMIN_SVC_URL/IDENTITY_SVC_URL pointed at the spec stub");

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(WARM_UP_BUDGET_MS);
    await setScenario("live");
    // baseURL is a test-scoped option; a beforeAll hook reads it from the project.
    const baseURL = test.info().project.use.baseURL!;
    const context = await browser.newContext({ baseURL });
    // Without a session, /admin redirects to /signin: step 1's two routes.
    await context.request.get("/admin", { timeout: 0 });
    await signIn(context, baseURL);
    for (const route of JOURNEY_SESSION_ROUTES) {
      await context.request.get(route, { timeout: 0 });
    }
    await context.close();
  });

  test("complete district-admin journey: sign-in → KPIs → drill-down → invite → exports → refresh, hygiene-clean", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(180_000);
    // The hygiene gate (step 14) measures the DISTRICT surface — the comms
    // task-center must be stubbed too, or the bell's designed unconfigured
    // fallback (a BFF 503) would pollute the network ledger.
    expect(
      process.env.COMMS_SVC_URL,
      "journey hygiene requires COMMS_SVC_URL pointed at the spec stub",
    ).toBe(`http://127.0.0.1:${STUB_PORT}`);
    await setScenario("live");

    // Step 1 — sign in. Unauthenticated /admin refuses and lands on sign-in;
    // the authenticated session then enters.
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const anonPage = await context.newPage();
    await anonPage.goto("/admin");
    await anonPage.waitForURL(/signin/);
    await anonPage.close();
    await signIn(context, baseURL!);

    const page = await context.newPage();
    const hygiene = collectHygiene(page);

    // Step 2 — land on the district dashboard: REAL organization name.
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(DISTRICT_NAME);

    // Step 3 — select the 7-day reporting period; URL + labels reflect it.
    await page.getByRole("link", { name: /7 days/ }).first().click();
    await page.waitForURL(/period=7d/);
    await expect(page.locator("main").getByText("7 days").first()).toBeVisible();

    const main = page.locator("main");

    // Step 4 — enrollment: real total, formatted.
    await expect(main.getByText("Enrolled learners").first()).toBeVisible();
    await expect(main.getByText("12,847").first()).toBeVisible();

    // Step 5 — schools.
    await expect(main.getByText("Active schools").first()).toBeVisible();

    // Step 6 — seats/licenses with utilization (12,847 of 13,800 → 93%).
    await expect(main.getByText("Seat utilization").first()).toBeVisible();
    await expect(main.getByText(/93\s?%/).first()).toBeVisible();

    // Step 7 — IEP figures (separate failure domain, real numbers).
    await expect(main.getByText("IEP reviews due").first()).toBeVisible();

    // Step 8 — roster/sync health.
    await expect(main.getByText("Roster & sync health").first()).toBeVisible();

    // Step 9 — insight panels render with chart↔table parity affordance.
    expect(await main.getByText("View as table").count()).toBeGreaterThan(0);

    // Steps 10–12 leave the certified surface for its drill-down
    // destinations: the console/network ledger pauses (the subpages' own
    // depth belongs to admin-journeys.ui.spec; uncaught errors still fail),
    // and resumes the moment the journey is back on the dashboard. A
    // subpage read still in flight at resume() stays out of the ledger
    // because the subpage issued it while paused (collectHygiene); nothing
    // here waits for it to drain.

    // Step 10 — KPI drill-down, then return WITHOUT losing the period.
    hygiene.pause();
    await main.getByRole("link", { name: /Enrolled learners/ }).first().click();
    await page.waitForURL(/\/admin\/district\/learners/);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await page.goBack();
    await page.waitForURL(/period=7d/);
    hygiene.resume();
    await expect(main.getByText("Enrolled learners").first()).toBeVisible();

    // Step 11 — invite an administrator: a REAL destination, not a dead button.
    hygiene.pause();
    await main.getByRole("link", { name: "Invite administrator" }).click();
    await page.waitForURL(/\/admin\/district\/admins/);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await page.goBack();
    await page.waitForURL(/period=7d/);
    hygiene.resume();

    // Step 12 — reports & exports: a real, working surface.
    hygiene.pause();
    await main.getByRole("link", { name: "Reports & exports" }).click();
    await page.waitForURL(/\/admin\/district\/exports/);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await page.goBack();
    await page.waitForURL(/period=7d/);
    hygiene.resume();

    // Step 13 — refresh completes and the page stays healthy.
    await main.getByRole("button", { name: /Refresh/ }).click();
    await expect(main.getByText("All data current")).toBeVisible({ timeout: 20_000 });
    await expect(main.getByRole("button", { name: /Refresh/ })).toBeEnabled();

    // Step 14 — hygiene: no console errors, no page crashes, no failed
    // network calls, no HTTP >= 400 the browser observed, no internals in
    // the DOM. (Server-side upstream faults are exercised in the WS-E
    // matrix; the healthy journey must be spotless.)
    await expectNoInternals(page);
    expect(hygiene.consoleErrors, "console errors").toEqual([]);
    expect(hygiene.pageErrors, "uncaught page errors").toEqual([]);
    expect(hygiene.failedRequests, "failed network requests").toEqual([]);
    expect(hygiene.errorResponses, "HTTP >= 400 responses").toEqual([]);

    await context.close();
  });

  // The journey's step 14 is only as strong as collectHygiene. This pins
  // its pause rule with the timing forced, not left to the runner, in the
  // window the journey crosses after each drill-down:
  //   • the learners subpage's reads are held in the browser until AFTER
  //     resume() (the shape that failed runs 47276787350 and 47349283105)
  //     and must stay out;
  //   • the read the dashboard makes when it remounts after goBack() answers
  //     404, issued and answered BEFORE resume(), and must be caught.
  test("hygiene ledger: drill-down reads answering after resume() stay out; the dashboard's own 404 is caught", async ({
    browser,
    baseURL,
  }) => {
    await setScenario("live");
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    await signIn(context, baseURL!);
    const page = await context.newPage();
    const hygiene = collectHygiene(page);
    await page.goto("/admin?period=7d");
    await page.getByRole("button", { name: /Refresh/ }).waitFor();
    // As at the journey's step 10: the dashboard's first reads have settled.
    await page.waitForLoadState("networkidle");
    const main = page.locator("main");

    // The learners subpage reads these three on mount; the stub serves none
    // of them, so each answers 404.
    const SUBPAGE_READ = /\/api\/bff\/identity\/api\/district\/(learners|settings|schools)(\?|$)/;
    const held: Request[] = [];
    let firstHeld!: () => void;
    const reached = new Promise<void>((resolve) => (firstHeld = resolve));
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route(SUBPAGE_READ, async (route) => {
      held.push(route.request());
      firstHeld();
      await released;
      await route.continue();
    });
    // The dashboard's first-run checklist reads this on every mount.
    const SETUP_READ = /\/api\/bff\/identity\/api\/district\/setup$/;
    await page.route(SETUP_READ, (route) =>
      route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "not_found" }) }),
    );

    hygiene.pause();
    await main.getByRole("link", { name: /Enrolled learners/ }).first().click();
    await page.waitForURL(/\/admin\/district\/learners/);
    await reached;
    const remountRead = page.waitForResponse((res) => SETUP_READ.test(res.url()) && res.status() === 404);
    await page.goBack();
    await page.waitForURL(/period=7d/);
    await remountRead;
    hygiene.resume();
    release();
    const answers = await Promise.all(held.map((req) => req.response()));
    expect(answers.map((res) => res?.status())).toEqual(held.map(() => 404));

    expect(hygiene.errorResponses.length, "the dashboard's own 404").toBeGreaterThan(0);
    for (const entry of hygiene.errorResponses) {
      expect(entry, "only the dashboard's read is judged").toMatch(/^404 .*\/api\/bff\/identity\/api\/district\/setup$/);
    }
    expect(hygiene.failedRequests, "failed network requests").toEqual([]);

    await context.close();
  });
});

// ---------------------------------------------------------------------------
// WS-E — the 13-scenario fault-injection matrix
// ---------------------------------------------------------------------------

test.describe("district fault-injection certification (WS-E)", () => {
  test.skip(!stubConfigured, "run with ADMIN_SVC_URL/IDENTITY_SVC_URL pointed at the spec stub");

  test("1. process unavailable (no stale): one incident, paused figures, never zero", async ({ browser, baseURL }) => {
    await setScenario("down");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    await expectSingleIncidentBanner(page);
    // Honest pause, never fabricated numbers: the KPI grid parks itself
    // (it may NAME the paused figures — it must not VALUE them).
    await expect(main.getByText("Key figures are paused during the interruption.")).toBeVisible();
    expect(await main.getByText("12,847").count()).toBe(0);
    expect(await main.getByRole("link", { name: /Enrolled learners: /, exact: false }).count()).toBe(0);
    // No stale coverage → the copy must NOT claim earlier data is showing.
    expect(await main.getByText(/Data from/).count()).toBe(0);
    await expect(main.getByText(/Support reference AIVO-/)).toBeVisible();
    await expect(main.getByRole("button", { name: "Retry now" })).toBeVisible();
    expect(await main.textContent()).not.toContain("No observations");
    await expectNoInternals(page);
    await context.close();
  });

  test("2. route 404 (the outage signature): non-retryable incident, support path, no retry button", async ({
    browser,
    baseURL,
  }) => {
    await setScenario("route_404");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    await expectSingleIncidentBanner(page);
    // capability_missing is NON-retryable: the banner says so and offers
    // support instead of a retry affordance. (The release gate side of this
    // scenario — an unauthenticated 404 from the deployed route FAILING the
    // smoke — is scripts/smoke/smoke-all.sh's district route probe.)
    await expect(main.getByText(/retrying won't bring it back/)).toBeVisible();
    expect(await main.getByRole("button", { name: "Retry now" }).count()).toBe(0);
    await expect(main.getByText(/Support reference AIVO-/)).toBeVisible();
    // Never rendered as a customer-facing "404"/"not found".
    expect(await main.textContent()).not.toMatch(/404|not found/i);
    await expectNoInternals(page);
    await context.close();
  });

  test("3. typed feature-disable: deliberate OFF, not an error wall, not a 404", async ({ browser, baseURL }) => {
    await setScenario("feature_disabled");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    await expectSingleIncidentBanner(page);
    await expect(main.getByText(/retrying won't bring it back/)).toBeVisible();
    expect(await main.getByRole("button", { name: "Retry now" }).count()).toBe(0);
    // The identity survives; the page is not an error page.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(DISTRICT_NAME);
    await expectNoInternals(page);
    await context.close();
  });

  test("4. database unavailable, no LKG: one incident, paused figures, honest no-earlier-data copy", async ({
    browser,
    baseURL,
  }) => {
    await setScenario("db_unavailable");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    await expectSingleIncidentBanner(page);
    await expect(main.getByText(/no earlier verified data/)).toBeVisible();
    await expect(main.getByText("Key figures are paused during the interruption.")).toBeVisible();
    // Unavailable NEVER renders as a value — zero included.
    expect(await main.getByText("12,847").count()).toBe(0);
    expect(await main.getByRole("link", { name: /Enrolled learners: /, exact: false }).count()).toBe(0);
    await expect(main.getByRole("button", { name: "Retry now" })).toBeVisible();
    await expectNoInternals(page);
    await context.close();
  });

  test("5. one source fails: only its dependents degrade; everything else stays live", async ({ browser, baseURL }) => {
    await setScenario("one_source");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    await expect(main.getByText(/District activity: temporarily unavailable/)).toBeVisible();
    await expect(main.getByText("Everything else on this page is current.")).toBeVisible();
    // Independent figures keep their real values — no blast radius.
    await expect(main.getByText("12,847").first()).toBeVisible();
    await expect(main.getByText(/93\s?%/).first()).toBeVisible();
    // Exactly one compact incident — no page-wide outage banner.
    await expectNoIncidentBanner(page);
    await expectNoInternals(page);
    await context.close();
  });

  test("6. transport timeout: bounded budget, one retryable incident, no spinner-forever", async ({ browser, baseURL }) => {
    test.setTimeout(120_000);
    await setScenario("timeout");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    await expectSingleIncidentBanner(page);
    await expect(main.getByRole("button", { name: "Retry now" })).toBeVisible();
    // Bounded attempts: one read + at most one server-side retry.
    expect(await stubOverviewHits()).toBeLessThanOrEqual(2);
    await expectNoInternals(page);
    await context.close();
  });

  test("7. contract-invalid JSON: refused by the shared contract, non-retryable, no garbage rendered", async ({
    browser,
    baseURL,
  }) => {
    await setScenario("contract_invalid");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    await expectSingleIncidentBanner(page);
    // A contract mismatch retrying cannot fix → support path, no retry.
    await expect(main.getByText(/retrying won't bring it back/)).toBeVisible();
    expect(await main.getByRole("button", { name: "Retry now" }).count()).toBe(0);
    // The mistyped payload NEVER leaks into the customer DOM.
    expect(await main.textContent()).not.toContain("twelve thousand");
    await expectNoInternals(page);
    await context.close();
  });

  test("8. upstream 401: access messaging, NO counts, no outage banner, no sign-out", async ({ browser, baseURL }) => {
    await setScenario("http_401");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    // Access is not an outage: no incident banner, no support-reference panic.
    await expectNoIncidentBanner(page);
    await expect(main.getByText("Limited access").first()).toBeVisible();
    // Permission failures NEVER show counts — real or zero.
    expect(await main.getByText("12,847").count()).toBe(0);
    expect(await main.textContent()).not.toContain("No observations");
    // The web session itself stays valid: still the dashboard, not /signin.
    expect(page.url()).toContain("/admin");
    await expectNoInternals(page);
    await context.close();
  });

  test("9. upstream 403: permission-limited treatment, no counts, page keeps identity", async ({ browser, baseURL }) => {
    await setScenario("http_403");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    await expectNoIncidentBanner(page);
    await expect(main.getByText("Limited access").first()).toBeVisible();
    expect(await main.getByText("12,847").count()).toBe(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(DISTRICT_NAME);
    await expectNoInternals(page);
    await context.close();
  });

  test("10. 429 with Retry-After: honored, bounded, one incident, no request storm", async ({ browser, baseURL }) => {
    await setScenario("http_429");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    await expectSingleIncidentBanner(page);
    await expect(main.getByRole("button", { name: "Retry now" })).toBeVisible();
    // Retry bounds: initial read + exactly one Retry-After-honoring retry.
    expect(await stubOverviewHits()).toBeLessThanOrEqual(2);
    await expectNoInternals(page);
    await context.close();
  });

  test("11. plain 503: retryable upstream incident, single banner", async ({ browser, baseURL }) => {
    await setScenario("http_503_plain");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    await expectSingleIncidentBanner(page);
    await expect(main.getByRole("button", { name: "Retry now" })).toBeVisible();
    expect(await stubOverviewHits()).toBeLessThanOrEqual(2);
    await expectNoInternals(page);
    await context.close();
  });

  test("12. shared outage WITH stale coverage: values render, identified as earlier data", async ({ browser, baseURL }) => {
    await setScenario("stale_lkg");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    // Stale data is IDENTIFIED as stale — never presented as current.
    await expect(main.getByText("12,847").first()).toBeVisible();
    await expect(main.getByText(/Data from/).first()).toBeVisible();
    await expect(main.getByText("Showing earlier data")).toBeVisible();
    await expect(main.getByText("Today's data is running behind")).toBeVisible();
    await expectNoInternals(page);
    await context.close();
  });

  test("13. legitimately empty district: REAL zeros render, no incident, no invented data", async ({ browser, baseURL }) => {
    await setScenario("empty_district");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    // Zeros from a healthy read are honest zeros — never an outage, and
    // never invented data: the cards VALUE the zeros explicitly.
    await expect(main.getByText("All data current")).toBeVisible();
    await expectNoIncidentBanner(page);
    await expect(main.getByRole("link", { name: "Enrolled learners: 0" })).toBeVisible();
    await expect(main.getByRole("link", { name: "Active schools: 0" })).toBeVisible();
    // Empty-state guidance, not contradictory failure copy.
    await expect(main.getByText("No learners are enrolled yet.")).toBeVisible();
    expect(await main.getByText(/Support reference AIVO-/).count()).toBe(0);
    await expectNoInternals(page);
    await context.close();
  });

  test("14. compliance not configured: setup treatment, never partial/incident", async ({ browser, baseURL }) => {
    await setScenario("nc_compliance");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    // A genuinely-unstarted capability is a SETUP state: page health stays
    // current, the card offers setup, and no incident exists.
    await expect(main.getByText("All data current")).toBeVisible();
    await expect(main.getByText("Not set up yet")).toBeVisible();
    await expect(main.getByText("Start setup")).toBeVisible();
    await expectNoIncidentBanner(page);
    expect(await main.getByText(/Support reference AIVO-/).count()).toBe(0);
    await expectNoInternals(page);
    await context.close();
  });
});

// ---------------------------------------------------------------------------
// WS-G — accessibility + visual certification
// ---------------------------------------------------------------------------

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
] as const;

test.describe("district accessibility certification (WS-G)", () => {
  test.skip(!stubConfigured, "run with ADMIN_SVC_URL/IDENTITY_SVC_URL pointed at the spec stub");

  for (const vp of VIEWPORTS) {
    test(`axe clean at ${vp.width}×${vp.height}: live and outage states`, async ({ browser, baseURL }) => {
      await setScenario("live");
      const live = await openDashboard(browser, baseURL!, { viewport: { ...vp } });
      await expectNoAxeViolations(live.page);
      // No horizontal overflow at any certified viewport.
      const overflow = await live.page.evaluate(
        () => document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await live.context.close();

      await setScenario("down");
      const outage = await openDashboard(browser, baseURL!, { viewport: { ...vp } });
      await outage.page
        .locator("main")
        .getByRole("heading", { name: "District data is temporarily unavailable" })
        .waitFor();
      await expectNoAxeViolations(outage.page);
      await outage.context.close();
    });
  }

  test("keyboard focus order: period → refresh → content, all reachable, visible focus", async ({ browser, baseURL }) => {
    await setScenario("live");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });

    // Walk the tab order and record the interesting stops in encounter order.
    const stops: string[] = [];
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Tab");
      const label = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el) return "";
        return (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40);
      });
      if (label) stops.push(label);
      if (stops.some((s) => s.includes("View as table"))) break;
    }
    const idx = (needle: string) => stops.findIndex((s) => s.includes(needle));
    // The period control, the refresh action and the KPI drill-downs are all
    // keyboard-reachable, in layout order (toolbar before content).
    expect(idx("7 days"), `stops: ${stops.join(" | ")}`).toBeGreaterThanOrEqual(0);
    expect(idx("Refresh"), `stops: ${stops.join(" | ")}`).toBeGreaterThan(idx("7 days"));
    expect(idx("Enrolled learners"), `stops: ${stops.join(" | ")}`).toBeGreaterThan(idx("Refresh"));
    // Focus is VISIBLE on the refresh control.
    await page.getByRole("button", { name: /Refresh/ }).focus();
    const outline = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const cs = getComputedStyle(el);
      return `${cs.outlineStyle}|${cs.boxShadow}`;
    });
    expect(outline).not.toBe("none|none");
    await context.close();
  });

  test("status changes are ANNOUNCED via the polite live region, not just painted", async ({ browser, baseURL }) => {
    await setScenario("down");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    const liveRegion = page.locator('[role="status"][aria-live="polite"]').first();
    await expect(liveRegion).toContainText(/temporarily unavailable/, { timeout: 15_000 });
    await setScenario("live");
    await main.getByRole("button", { name: "Retry now" }).click();
    await expect(liveRegion).toContainText(/Connection restored/, { timeout: 20_000 });
    await context.close();
  });

  test("reduced motion is honored: no running animations on the incident banner", async ({ browser, baseURL }) => {
    await setScenario("down");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    await page
      .locator("main")
      .getByRole("heading", { name: "District data is temporarily unavailable" })
      .waitFor();
    const running = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === "running" && (a as { effect?: unknown }).effect !== null).length,
    );
    expect(running).toBe(0);
    await context.close();
  });

  test("chart ↔ table parity: the table alternative carries the same observations", async ({ browser, baseURL }) => {
    await setScenario("live");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    const firstTable = main.getByText("View as table").first();
    await firstTable.click();
    const table = main.locator("details[open] table").first();
    await expect(table).toBeVisible();
    // The observed day's values appear in the table exactly as charted, and
    // the unobserved day is an HONEST gap, not an invented zero.
    await expect(table.getByText("61", { exact: false }).first()).toBeVisible();
    await expect(table.getByText("No observation").first()).toBeVisible();
    await context.close();
  });
});

// ---------------------------------------------------------------------------
// WS-G — visual regression goldens for the six certified page conditions
// (E2E_VISUAL=1 where the goldens were recorded; renderer-coupled).
// ---------------------------------------------------------------------------

test.describe("district visual certification (WS-G goldens)", () => {
  test.skip(!stubConfigured, "run with ADMIN_SVC_URL/IDENTITY_SVC_URL pointed at the spec stub");
  test.skip(!visual, "set E2E_VISUAL=1 where the goldens were produced");

  const STATES: Array<{ slug: string; scenario: Scenario; settle: string }> = [
    { slug: "live", scenario: "live", settle: "All data current" },
    { slug: "partial", scenario: "one_source", settle: "Everything else on this page is current." },
    { slug: "shared-outage", scenario: "down", settle: "District data is temporarily unavailable" },
    { slug: "stale", scenario: "stale_lkg", settle: "Showing earlier data" },
    { slug: "empty", scenario: "empty_district", settle: "No learners are enrolled yet." },
    { slug: "not-configured", scenario: "nc_compliance", settle: "Not set up yet" },
  ];

  for (const state of STATES) {
    test(`golden: ${state.slug}`, async ({ browser, baseURL }) => {
      await setScenario(state.scenario);
      const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
      await page.locator("main").getByText(state.settle).first().waitFor();
      await expect(page).toHaveScreenshot(`district-${state.slug}-1440.png`, {
        fullPage: true,
        maxDiffPixelRatio: 0.02,
        mask: [page.locator("time"), page.getByText(/Data from|Noticed at|last verified/)],
      });
      await context.close();
    });
  }
});
