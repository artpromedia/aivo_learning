import { createServer, type Server } from "node:http";
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mintTenantCookie } from "../../utils/session";

/**
 * District dashboard failure-model journeys (redesign, WS A–J) — CONTROLLED
 * FAULT tests against the real web server with a scenario-controlled
 * upstream.
 *
 * This spec runs with ADMIN_SVC_URL + IDENTITY_SVC_URL pointed at an
 * in-spec stub (see STUB_PORT), so the REAL transport, classification,
 * incident derivation and rendering run end-to-end while the upstream's
 * behavior is chosen per test:
 *
 *   E2E_PORT=3100 ADMIN_SVC_URL=http://127.0.0.1:4610 \
 *   IDENTITY_SVC_URL=http://127.0.0.1:4610 \
 *   npx playwright test tests/ui/district-failure-model.ui.spec.ts --project=ui-chromium
 *
 * Without those env vars the spec self-skips (the default harness keeps
 * admin-svc unconfigured for the other admin specs).
 */

const STUB_PORT = 4610;
const TENANT = "tenant-demo";
const DISTRICT_NAME = "Riverbend Unified School District";
const stubConfigured = process.env.ADMIN_SVC_URL === `http://127.0.0.1:${STUB_PORT}`;

type Scenario = "live" | "down" | "stale_lkg" | "one_source";
let scenario: Scenario = "live";
let stub: Server;

const READ_AT = () => new Date().toISOString();
const SNAP_AT = "2026-08-23T18:15:00.000Z";

function envelope(state: string, extra: Record<string, unknown> = {}) {
  return { state, readAt: READ_AT(), ...extra };
}

function overviewBody(kind: "live" | "stale_lkg" | "one_source") {
  const stale = kind === "stale_lkg";
  const env = (extra: Record<string, unknown> = {}) =>
    stale
      ? envelope("stale", {
          reasonCode: "db_unreachable",
          retryable: true,
          failureDomain: "district-overview",
          snapshotAt: SNAP_AT,
          ...extra,
        })
      : envelope("ok", extra);
  const sources: Record<string, unknown> = {
    organizationSummary: env(),
    schools: env(),
    learners: env(),
    seats: env(),
    participationTrend: env(),
    integrationHealth: env(),
    staffInvites: env(),
    branding: env(),
    districtSped: env(),
    auditActivity:
      kind === "one_source"
        ? envelope("unavailable", {
            reasonCode: "statement_timeout",
            retryable: true,
            failureDomain: "district-overview",
          })
        : env(),
    compliance: env(),
    learnersBySchool: env(),
    setupSignals: env(),
    rosterHealth: env(),
  };
  return {
    districtId: TENANT,
    districtName: DISTRICT_NAME,
    orgKind: "district",
    seatLimit: 13800,
    generatedAt: READ_AT(),
    windowDays: 7,
    periodResolution: { requested: "7d", resolved: true, windowDays: 7, source: "fixed" },
    sources,
    schools: { total: 24, delta30d: 0 },
    learners: { total: 12847, delta30d: 260 },
    pilots: { activeTotal: 2, delta30d: 0, list: [] },
    compliance: {
      state: "ok",
      score: 92,
      calculationVersion: "district-evidence-v1",
      controlModel: [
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
      ],
      includedControls: [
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
      ],
      excludedControls: [],
      weights: {},
      missingEvidence: ["mfa-adoption", "staff-training"],
      reasonCode: "",
      remediationPath: "/admin/district/settings",
    },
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
    recentActivity:
      kind === "one_source"
        ? null
        : [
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

test.beforeAll(async () => {
  stub = createServer((req, res) => {
    const url = req.url ?? "";
    if (req.method === "POST" && url.startsWith("/__scenario")) {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        scenario = (JSON.parse(body) as { name: Scenario }).name;
        res.writeHead(204).end();
      });
      return;
    }
    if (url.startsWith("/api/comms/tasks")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ tasks: [], unread: 0 }));
      return;
    }
    if (url.startsWith("/api/auth/memberships")) {
      // identity-svc stays UP in every scenario: the header identity must
      // not depend on the analytics overview (WS-F).
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          workspaces: [{ tenantId: TENANT, tenantName: DISTRICT_NAME, type: "B2B_DISTRICT", role: "district_admin", current: true }],
        }),
      );
      return;
    }
    if (url.startsWith("/api/internal/iep/cutover")) {
      const parsed = new URL(url, `http://127.0.0.1:${STUB_PORT}`);
      const tenantId = parsed.searchParams.get("tenantId") ?? TENANT;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ tenantId, enabled: false }));
      return;
    }
    if (url.startsWith("/api/district/setup")) {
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
      if (scenario === "down") {
        req.socket.destroy(); // transport-level failure: socket reset
        return;
      }
      res.writeHead(200, { "content-type": "application/json", "x-aivo-contract": "1" });
      res.end(JSON.stringify(overviewBody(scenario)));
      return;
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

async function signIn(context: BrowserContext, baseURL: string): Promise<void> {
  const [name, value] = mintTenantCookie("district_admin", TENANT).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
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

const BANNED = ["admin-svc", "district_mastery_daily", "integration_connections", "district_activity_log"];

async function expectNoInternals(page: Page): Promise<void> {
  const html = await page.locator("main").innerHTML();
  for (const banned of BANNED) {
    expect(html, `customer DOM must not contain ${banned}`).not.toContain(banned);
  }
}

async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .include("main")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
}

test.describe("district dashboard failure model (stub-controlled upstream)", () => {
  test.skip(!stubConfigured, "run with ADMIN_SVC_URL/IDENTITY_SVC_URL pointed at the spec stub");

  test("shared transport failure: ONE banner, no warning wall, no internals, 7d intact", async ({ browser, baseURL }) => {
    await setScenario("down");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");

    // One parent incident banner — not one row per source. Counted by HEADING
    // role: the polite live region announces the same phrase for screen
    // readers, which is correct and must not count as a second banner.
    await expect(
      main.getByRole("heading", { name: "District data is temporarily unavailable" }),
    ).toHaveCount(1);
    // No warning severities anywhere (business rows would be ⯃/▲; none exist here).
    expect(await main.getByText("Warning", { exact: true }).count()).toBe(0);

    // The header keeps the REAL district name during the analytics outage (WS-F).
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(DISTRICT_NAME);

    // The requested 7-day context stays labeled (WS-E rule 3).
    await expect(main.getByText("7 days").first()).toBeVisible();

    // Support reference is offered; internals are not.
    await expect(main.getByText(/Support reference AIVO-/)).toBeVisible();
    await expectNoInternals(page);
    expect(await main.textContent()).not.toContain("No observations");

    // The independent IEP figure stays live (separate failure domain).
    await expect(main.getByText("IEP reviews due").first()).toBeVisible();

    // Details drawer: friendly categories only.
    await main.getByRole("button", { name: "View details" }).click();
    await expect(main.getByText("Affected areas")).toBeVisible();
    await expect(main.getByText("Enrollment records").first()).toBeVisible();
    await expectNoInternals(page);

    await expectNoAxeViolations(page);
    await page.screenshot({ path: "artifacts/failure-model/after-outage-1440.png", fullPage: true });
    await context.close();
  });

  test("shared outage with last-known-good: stale values, visible stamps, honest health", async ({ browser, baseURL }) => {
    await setScenario("stale_lkg");
    const { context, page } = await openDashboard(browser, baseURL!);
    const main = page.locator("main");

    // Values render from the verified snapshot, visibly stale.
    await expect(main.getByText("12,847").first()).toBeVisible();
    await expect(main.getByText(/Data from/).first()).toBeVisible();
    await expect(main.getByText("Showing earlier data")).toBeVisible();
    await expect(main.getByText("Today's data is running behind")).toBeVisible();
    await expectNoInternals(page);
    await expectNoAxeViolations(page);
    await page.screenshot({ path: "artifacts/failure-model/after-stale-1440.png", fullPage: true });
    await context.close();
  });

  test("all sources live: no banner, current health, real compliance score", async ({ browser, baseURL }) => {
    await setScenario("live");
    const { context, page } = await openDashboard(browser, baseURL!);
    const main = page.locator("main");
    await expect(main.getByText("All data current")).toBeVisible();
    expect(
      await main
        .getByRole("heading", { name: "District data is temporarily unavailable" })
        .count(),
    ).toBe(0);
    await expect(main.getByText("92%")).toBeVisible();
    await expectNoInternals(page);
    await expectNoAxeViolations(page);
    await page.screenshot({ path: "artifacts/failure-model/after-live-1440.png", fullPage: true });
    await context.close();
  });

  test("one failed sub-read: compact banner names the friendly area; the rest stays live", async ({ browser, baseURL }) => {
    await setScenario("one_source");
    const { context, page } = await openDashboard(browser, baseURL!);
    const main = page.locator("main");
    await expect(main.getByText(/District activity: temporarily unavailable/)).toBeVisible();
    await expect(main.getByText("Everything else on this page is current.")).toBeVisible();
    await expect(main.getByText("12,847").first()).toBeVisible();
    await expectNoInternals(page);
    await context.close();
  });

  test("retry success: clears the incident, announces, keeps period + scroll", async ({ browser, baseURL }) => {
    await setScenario("down");
    const { context, page } = await openDashboard(browser, baseURL!, { period: "7d" });
    const main = page.locator("main");
    await expect(
      main.getByRole("heading", { name: "District data is temporarily unavailable" }),
    ).toHaveCount(1);

    // Mark the live document: an in-place refresh (which preserves scroll
    // position by construction) must NOT tear the page down and navigate.
    await page.evaluate(() => ((window as unknown as { __sameDoc?: number }).__sameDoc = 42));

    await setScenario("live");
    await main.getByRole("button", { name: "Retry now" }).click();

    await expect(main.getByRole("heading", { name: "Connection restored" })).toBeVisible({ timeout: 15_000 });
    await expect(main.getByText("All data current")).toBeVisible();
    expect(page.url()).toContain("period=7d");
    // Same document, same JS heap — a navigation would have wiped the marker.
    expect(await page.evaluate(() => (window as unknown as { __sameDoc?: number }).__sameDoc)).toBe(42);
    await context.close();
  });

  test("retry failure: same single banner, cooldown engaged, no duplicate alerts", async ({ browser, baseURL }) => {
    await setScenario("down");
    const { context, page } = await openDashboard(browser, baseURL!);
    const main = page.locator("main");
    await main.getByRole("button", { name: "Retry now" }).click();
    await expect(main.getByRole("heading", { name: "Still unavailable — we're on it" })).toBeVisible({ timeout: 20_000 });
    // Exactly one banner; the cooldown blocks immediate re-tries.
    await expect(main.getByRole("heading", { name: /Still unavailable/ })).toHaveCount(1);
    await expect(main.getByRole("button", { name: "Try again shortly" })).toBeDisabled();
    await context.close();
  });

  test("keyboard-only: the retry control is reachable and operable", async ({ browser, baseURL }) => {
    await setScenario("down");
    const { context, page } = await openDashboard(browser, baseURL!);
    const main = page.locator("main");
    const retry = main.getByRole("button", { name: "Retry now" });
    await retry.waitFor();
    // Walk focus to the retry button, then activate with Enter.
    await setScenario("live");
    let guard = 0;
    while (guard++ < 60) {
      await page.keyboard.press("Tab");
      const isRetry = await page.evaluate(() => document.activeElement?.textContent?.includes("Retry now") ?? false);
      if (isRetry) break;
    }
    expect(guard).toBeLessThan(60);
    await page.keyboard.press("Enter");
    await expect(main.getByRole("heading", { name: "Connection restored" })).toBeVisible({ timeout: 15_000 });
    await context.close();
  });

  test("mobile viewport: no horizontal overflow; banner actions usable", async ({ browser, baseURL }) => {
    await setScenario("stale_lkg");
    const { context, page } = await openDashboard(browser, baseURL!, { viewport: { width: 390, height: 844 } });
    const overflow = await page.evaluate(
      () => document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.locator("main").getByText(/Data from/).first()).toBeVisible();
    await page.screenshot({ path: "artifacts/failure-model/after-stale-390.png", fullPage: true });
    await context.close();
  });

  test("tablet viewport screenshot evidence", async ({ browser, baseURL }) => {
    await setScenario("down");
    const { context, page } = await openDashboard(browser, baseURL!, { viewport: { width: 820, height: 1180 } });
    await expect(
      page
        .locator("main")
        .getByRole("heading", { name: "District data is temporarily unavailable" }),
    ).toBeVisible();
    await page.screenshot({ path: "artifacts/failure-model/after-outage-820.png", fullPage: true });
    await context.close();
  });

  test("session expiry: a dead session redirects to sign-in, never a stale dashboard", async ({ browser, baseURL }) => {
    await setScenario("live");
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addCookies([
      { name: "aivo_session", value: "tampered.cookie.value", url: baseURL!, httpOnly: true, sameSite: "Lax" as const },
    ]);
    const page = await context.newPage();
    await page.goto("/admin");
    await page.waitForURL(/signin/);
    await context.close();
  });
});
