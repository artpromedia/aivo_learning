import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Admin journey suite (admin design docs 13 + 16) — the browser half of the
 * acceptance map, runnable in the apps/web-only harness.
 *
 *   ANAV-01   admin navigation never disappears: for each admin role and each
 *             breakpoint in the design ladder, /admin renders a visible
 *             navigation landmark with real links or a modal drawer.
 *   SPL-06    a SPED lead deep-linking a district-only console gets an
 *             explained denial — and no data.
 *   SRE-05/   the platform/customer boundary: a control-plane role holds NO
 *   SUP-05    ordinary access to the customer admin app; the layouts reject it
 *             before any console renders.
 *   DA-nav    the district admin's new data & integration consoles (exports,
 *             SSO, SCIM) are reachable from chrome, not deep-link-only.
 *
 * Sessions are MINTED (harness convention — see utils/session.ts): these
 * journeys assert the admin chrome and its role gates, not the login form,
 * which has its own UI journey. Backend data calls may 503 in this harness;
 * the shell, nav and gates render regardless, which is exactly what ANAV-01
 * and the denial journeys measure.
 */

const SESSION_COOKIE = "aivo_session";

async function signInAs(context: BrowserContext, baseURL: string, role: Role): Promise<void> {
  const [name, value] = mintCookie(role).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);
}

/** The visible navigation landmark(s) on the current viewport. */
function visibleNav(page: Page) {
  return page.getByRole("navigation", { name: "Main navigation" });
}

async function expectVisibleChromeControlsFit(page: Page) {
  const failures = await page.evaluate(() => {
    const topbar = document.querySelector("header[data-e2e='admin-topbar']");
    const navs = [...document.querySelectorAll("nav[aria-label='Main navigation']")].filter(
      (nav) => nav.getClientRects().length > 0,
    );
    const roots = [topbar, ...navs].filter((root): root is Element => Boolean(root));
    return roots.flatMap((root) =>
      [...root.querySelectorAll<HTMLElement>("a, button")]
        .filter((element) => element.getClientRects().length > 0)
        .flatMap((element) => {
          const rect = element.getBoundingClientRect();
          const styles = getComputedStyle(element);
          const issues = [];
          if (rect.left < 0 || rect.right > window.innerWidth) issues.push("outside viewport");
          if (element.scrollWidth > element.clientWidth + 1 && styles.textOverflow !== "ellipsis") {
            issues.push("content clipped");
          }
          return issues.length
            ? [{ tag: element.tagName, text: element.innerText, rect: [rect.left, rect.right], issues }]
            : [];
        }),
    );
  });
  expect(failures, "visible topbar and navigation controls fit without clipping").toEqual([]);
}

/** Design ladder: drawer <834px, icon rail ≥834px, full sidebar ≥1280px. */
const WIDTHS = [
  { width: 320, height: 720, mode: "drawer" as const },
  { width: 390, height: 844, mode: "drawer" as const },
  { width: 768, height: 1024, mode: "drawer" as const },
  { width: 834, height: 1112, mode: "rail" as const },
  { width: 1024, height: 768, mode: "rail" as const },
  { width: 1280, height: 800, mode: "sidebar" as const },
  { width: 1440, height: 900, mode: "sidebar" as const },
];

const ADMIN_ROLES: Role[] = ["district_admin", "school_admin", "sped_lead"];

test.describe("ANAV-01 — admin navigation at every width", () => {
  for (const role of ADMIN_ROLES) {
    for (const vp of WIDTHS) {
      test(`${role} @ ${vp.width}px sees ${vp.mode} navigation`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
        await signInAs(context, baseURL!, role);
        const page = await context.newPage();
        await page.goto("/admin");

        // The role landed on its console, not a denial.
        await expect(page.getByRole("heading", { name: "You don’t have access to this area" })).toHaveCount(0);

        const nav = visibleNav(page).first();
        if (vp.mode === "drawer") {
          await expect(page.locator('[data-e2e="admin-rail"]')).toBeHidden();
          const trigger = page.getByRole("button", { name: "Open navigation" });
          await expect(trigger).toBeVisible();
          await expect(trigger).toHaveAttribute("aria-expanded", "false");
          await trigger.click();
          const dialog = page.getByRole("dialog", { name: "Navigation" });
          await expect(dialog).toBeVisible();
          await expect(dialog).toHaveAttribute("aria-modal", "true");
          await expect(trigger).toHaveAttribute("aria-expanded", "true");
          const nav = dialog.getByRole("navigation", { name: "Main navigation" });
          await expect(nav).toBeVisible();
          const links = nav.getByRole("link");
          expect(await links.count(), "navigation must carry real links").toBeGreaterThan(0);
          const current = nav.locator('a[aria-current="page"]');
          await expect(current).toHaveCount(1);
          await expect(current).toHaveAttribute("href", "/admin");
          const close = dialog.getByRole("button", { name: "Close navigation" });
          await expect(close).toBeVisible();
          expect(await page.evaluate(() => document.querySelectorAll("[inert]").length)).toBeGreaterThan(0);
          await expect
            .poll(() => page.evaluate(() => document.body.style.overflow))
            .toBe("hidden");
          for (let i = 0; i < 10; i += 1) {
            await page.keyboard.press("Tab");
            expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
          }
          await expectVisibleChromeControlsFit(page);
          await page.keyboard.press("Escape");
          await expect(dialog).toHaveCount(0);
          await expect(trigger).toBeFocused();
          await expect(trigger).toHaveAttribute("aria-expanded", "false");
          expect(await page.evaluate(() => document.querySelectorAll("[inert]").length)).toBe(0);
          expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
          await trigger.click();
          await expect(dialog).toBeVisible();
          await dialog.getByRole("button", { name: "Close navigation" }).click();
          await expect(dialog).toHaveCount(0);
          await expect(trigger).toBeFocused();
        } else {
          await expect(nav, "a navigation landmark must be visible").toBeVisible();
          const links = nav.getByRole("link");
          expect(await links.count(), "navigation must carry real links").toBeGreaterThan(0);
          const current = nav.locator('a[aria-current="page"]');
          await expect(current).toHaveCount(1);
          await expect(current).toHaveAttribute("href", "/admin");
          await expect(page.getByRole("button", { name: "Open navigation" })).toBeHidden();
          for (const link of await links.all()) await expect(link).toHaveAccessibleName(/.+/);

          if (vp.width === 834) {
            const fontSizes = await links.locator("span").evaluateAll((elements) =>
              elements.map((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
            );
            expect(fontSizes.every((fontSize) => fontSize >= 12)).toBe(true);
          }

          await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
          await page.keyboard.press("Tab");
          await expect(page.locator('a[href="#main"]')).toBeFocused();
          let reachedNav = false;
          for (let i = 0; i < 80; i += 1) {
            await page.keyboard.press("Tab");
            const state = await page.evaluate(() => {
              const active = document.activeElement;
              return {
                navLink: active instanceof HTMLElement && active.matches('[data-e2e="admin-nav-link"]'),
                inMain: active instanceof HTMLElement && Boolean(active.closest("main")),
              };
            });
            if (state.navLink) {
              reachedNav = true;
              break;
            }
            expect(state.inMain, "the first navigation link precedes main content in focus order").toBe(false);
          }
          expect(reachedNav, "a navigation link is reachable by keyboard").toBe(true);
          await expectVisibleChromeControlsFit(page);
        }

        // No horizontal scroll of the chrome (doc 11): the document is never
        // wider than the viewport at any ladder width. Measured on the SETTLED
        // chrome: topbar controls resolve their labels from client data after
        // hydration, so measuring mid-flight reads the narrower pre-hydration
        // widths and passes over a real overflow — which is how a 320px one
        // reached main.
        await page.waitForLoadState("networkidle").catch(() => {});
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, "chrome must not scroll horizontally").toBeLessThanOrEqual(1);

        await context.close();
      });
    }
  }
});

test.describe("district admin reaches the new consoles from chrome (DA-04/05/07)", () => {
  test("exports, SSO and SCIM are in the sidebar at desktop width", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInAs(context, baseURL!, "district_admin");
    const page = await context.newPage();
    await page.goto("/admin");
    const nav = visibleNav(page).first();
    for (const label of ["Reports & exports", "Single sign-on", "SCIM provisioning"]) {
      await expect(nav.getByRole("link", { name: label })).toBeVisible();
    }
    await context.close();
  });

  test("the SSO console renders its honest unavailable state, never fake config", async ({ browser, baseURL }) => {
    // In this harness identity-svc's org-SSO surface is unreachable — the
    // console must say so and offer retry, not render an editable form over
    // invented state (design rule: no mock success).
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await signInAs(context, baseURL!, "district_admin");
    const page = await context.newPage();
    await page.goto("/admin/district/sso");
    await expect(page.getByRole("heading", { level: 1, name: "Single sign-on" })).toBeVisible();
    await expect(page.getByRole("button", { name: /try again|retry/i })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enforce SSO" })).toHaveCount(0);
    await context.close();
  });
});

test.describe("SPL-06 — forbidden console renders an explained denial, no data", () => {
  test("sped_lead deep-linking the district learners console is refused", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await signInAs(context, baseURL!, "sped_lead");
    const page = await context.newPage();
    await page.goto("/admin/district/learners");
    await expect(page.getByRole("heading", { name: "You don’t have access to this console" })).toBeVisible();
    // No silent redirect and no data leak: the URL held, and no learner grid rendered.
    expect(page.url()).toContain("/admin/district/learners");
    await expect(page.getByRole("table")).toHaveCount(0);
    await context.close();
  });

  test("school_admin deep-linking district settings is refused the same way", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await signInAs(context, baseURL!, "school_admin");
    const page = await context.newPage();
    await page.goto("/admin/district/settings");
    await expect(page.getByRole("heading", { name: "You don’t have access to this console" })).toBeVisible();
    await context.close();
  });
});

test.describe("SRE-05 / SUP-05 — no ordinary platform access to the customer app", () => {
  for (const path of ["/admin", "/admin/district/learners", "/admin/settings"]) {
    test(`platform_admin at ${path} is rejected at the layout`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await signInAs(context, baseURL!, "platform_admin");
      const page = await context.newPage();
      await page.goto(path);
      // RoleDenied (the /admin layout) or PermissionDenied (inner gates) —
      // either way: an explained refusal, and never the admin shell.
      await expect(
        page
          .getByRole("heading", { name: "You don’t have access to this area" })
          .or(page.getByRole("heading", { name: "You don’t have access to this console" }))
          .first(),
      ).toBeVisible();
      await expect(visibleNav(page)).toHaveCount(0);
      await context.close();
    });
  }
});

// Opt in with approved, signed-in English test accounts for a tenant with
// orgAdminV2 enabled. The ordinary web-only lane has no identity service and
// cannot supply verified memberships. Never send locally minted sessions to a
// deployment. Use --grep "orgAdminV2 keyboard" to select these read-only tests.
const districtState = process.env.E2E_DISTRICT_ADMIN_STORAGE_STATE;
const schoolState = process.env.E2E_SCHOOL_ADMIN_STORAGE_STATE;

if (districtState && schoolState) {
  // These worker options apply only when explicitly running fixture-backed
  // checks. Do not retain directory or account data in test artifacts.
  test.use({ trace: "off", video: "off", screenshot: "off" });

  test.describe("orgAdminV2 keyboard", () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    async function reach(page: Page, target: import("@playwright/test").Locator) {
      await expect(target).toBeVisible();
      for (let step = 0; step < 180; step++) {
        if (await target.evaluate(el => el === document.activeElement)) return;
        await page.keyboard.press("Tab");
      }
      await expect(target, "Reachable using Tab alone").toBeFocused({ timeout: 500 });
    }

    const entries = [
      ["J1", "Guided launch", "setup", "/admin/district/launch/da2", ""],
      ["J2", "School learner import", "people", "/admin/school/import", ""],
      ["J3", "Consent gaps", "people", "/admin/district/families", "Consent for AI services"],
      ["J4", "Plan deadlines", "special-education", "/admin/district/iep", "Assign follow-up"],
      ["J5", "Accommodation delivery", "special-education", "/admin/district/sped", "Classroom supports"],
      ["J6", "Parent data requests", "safety", "/admin/district/exports", "Parent data request"],
      ["J7", "Safeguarding access", "safety", "/admin/school/safeguarding-access", ""],
      ["J8", "Lesson corrections", "safety", "/admin/district/corrections", ""],
      ["J9", "Overnight sync", "setup", "/admin/district/integrations", "Repair roster sync"],
      ["J10", "Year end", "safety", "/admin/compliance/transition", "Year end"],
    ] as const;

    for (const [id, name, section, target, limitation] of entries) {
      test.describe(`${id} ${name}`, () => {
        test.use({ storageState: target.startsWith("/admin/school/") ? schoolState : districtState });
        test("reaches the authorized entry and states any unavailable operation", async ({ page }) => {
          await page.goto("/admin");
          const shell = page.locator("[data-org-admin-v2]");
          await expect(shell, "Customer tenant must have orgAdminV2 enabled").toBeVisible();
          const path = "/admin/workspace/" + section;
          await reach(page, shell.locator(`[data-e2e="admin-rail"] a[href="${path}"]`));
          await page.keyboard.press("Enter");
          await expect(page).toHaveURL(url => url.pathname === path);
          const main = shell.locator("main#main");
          await expect(main.getByRole("heading", { level: 1 }).first()).toBeVisible();
          // Only focus the operation link. Never submit, launch a job, send
          // notices, export a record, or change an access grant in this suite.
          const link = main.locator(`ul a[href="${target}"],ul a[href^="${target}?"]`).first();
          await reach(page, link);
          await expect(link).toBeFocused();
          if (target.startsWith("/admin/school/")) {
            expect(await link.evaluate(el => new URL((el as HTMLAnchorElement).href).searchParams.has("school"))).toBe(true);
          }
          if (limitation) {
            const limits = main.getByRole("complementary", { name: "Unavailable", exact: true });
            await expect(limits).toBeVisible();
            const entries = limits.getByRole("listitem");
            await expect(entries).toContainText([limitation]);
            expect(await entries.allInnerTexts()).toContain(limitation);
          }
          if (id === "J1") {
            const launch = main.locator("details").filter({ has: page.locator("summary", { hasText: "Guided launch" }) });
            await reach(page, launch.locator("summary"));
            await page.keyboard.press("Enter");
            await expect(launch.locator("ol a")).toHaveCount(8);
            await expect(launch.locator("ol a").first()).toBeVisible();
          }
        });
      });
    }

    test.describe("J11 District briefing", () => {
      test.use({ storageState: districtState });
      test("expands the four answers and reaches the learning source", async ({ page }) => {
        await page.goto("/admin");
        const briefing = page.locator("[data-org-admin-v2] main details").filter({
          has: page.locator("summary", { hasText: "District briefing" }),
        });
        await reach(page, briefing.locator("summary").first());
        await page.keyboard.press("Enter");
        await expect(briefing.locator("h3:visible")).toHaveCount(4);
        await reach(page, briefing.locator('a[href="/admin/district/analytics"]').first());
      });
    });
  });
}

// ── D20 N7: Clever controls in the district console (7 states, faked provider) ─
test.describe("D20 N7: Clever controls in the district console", () => {
  test.beforeAll(async ({ request }) => {
    test.setTimeout(300_000);
    const res = await request.get("/admin/district/integrations", {
      headers: { cookie: mintCookie("district_admin") },
      timeout: 180_000,
    });
    expect(res.status(), "compile warm-up /admin/district/integrations").toBeLessThan(500);
  });

  type CleverFixture = {
    configured?: boolean;
    connected?: boolean;
    phase?: "connected" | "authorized" | "disconnected";
    remoteStatus?: string;
    lastSyncError?: string | null;
    needsReauth?: boolean;
    records?: string;
    lastSync?: string;
    remoteConnectionId?: string | null;
  };

  async function openIntegrationsWithClever(
    context: BrowserContext,
    baseURL: string,
    clever: CleverFixture,
    handlers: {
      onConnect?: (route: import("@playwright/test").Route) => Promise<void> | void;
      onSync?: (route: import("@playwright/test").Route) => Promise<void> | void;
    } = {},
  ): Promise<Page> {
    await signInAs(context, baseURL, "district_admin");
    const page = await context.newPage();

    await page.route("**/api/bff/identity/api/users/me/flags", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ flags: {} }) }),
    );
    await page.route("**/api/bff/integrations/api/classroom-sync/providers", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ providers: [] }),
      }),
    );
    await page.route("**/api/bff/integrations/api/lti/platforms", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ platforms: [] }) }),
    );
    await page.route("**/api/bff/integrations/api/lti/tool-configuration", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          loginUrl: "https://aivo.test/lti/login",
          launchUrl: "https://aivo.test/lti/launch",
          jwksUrl: "https://aivo.test/lti/jwks",
          deepLinkUrl: "https://aivo.test/lti/deep-link",
          supportsDeepLinking: true,
          supportsNrps: true,
          supportsAgs: true,
        }),
      }),
    );
    await page.route("**/api/bff/integrations/api/lti/posture", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          platforms: { total: 0 },
          deployments: { registered: 0, autoRecorded: 0 },
          launches: { contexts: 0, lastLaunchAt: null },
          gradePassback: { posted: 0, failed: 0, dead: 0 },
        }),
      }),
    );
    await page.route("**/api/integrations", (route) => {
      if (route.request().method() !== "GET") return route.continue();
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          status: "success",
          data: {
            district: "Riverbend Unified",
            rostering: [
              {
                id: "clever",
                provider: "clever",
                name: "Clever",
                mark: "C",
                brand: "#2563EB",
                detail: "Clever Secure Sync rostering",
                connected: clever.connected ?? false,
                phase: clever.phase ?? (clever.connected ? "connected" : "disconnected"),
                configured: clever.configured,
                remoteStatus: clever.remoteStatus,
                lastSyncError: clever.lastSyncError ?? null,
                needsReauth: clever.needsReauth ?? false,
                records: clever.records,
                lastSync: clever.lastSync,
                remoteConnectionId: clever.remoteConnectionId ?? (clever.connected ? "conn-clever-1" : null),
              },
            ],
            writeback: [],
            specs: [],
            analytics: { kpis: [], subgroups: [], exports: [] },
          },
        }),
      });
    });

    if (handlers.onConnect) {
      await page.route("**/api/integrations/clever/connect", handlers.onConnect);
    }
    if (handlers.onSync) {
      await page.route("**/api/integrations/clever/sync", handlers.onSync);
    }

    await page.goto("/admin/district/integrations");
    await expect(page.getByTestId("clever-roster-row")).toBeVisible();
    return page;
  }

  test("1. not configured: shows missing-credentials notice and disables Connect", async ({ browser, baseURL }) => {
    const context = await browser.newContext();
    try {
      const page = await openIntegrationsWithClever(context, baseURL!, {
        configured: false,
        connected: false,
        remoteStatus: "not_configured",
      });
      const row = page.getByTestId("clever-roster-row");
      await expect(row).toHaveAttribute("data-clever-state", "not_configured");
      await expect(page.getByTestId("clever-status-badge")).toHaveText("Not configured");
      await expect(page.getByTestId("clever-state-reason")).toContainText(/credentials are not configured/i);
      await expect(page.getByTestId("clever-connect-button")).toBeDisabled();
    } finally {
      await context.close();
    }
  });

  test("2. not connected: shows Connect control and initiates OAuth handover to faked provider", async ({ browser, baseURL }) => {
    const context = await browser.newContext();
    try {
      let connectCalled = false;
      const page = await openIntegrationsWithClever(
        context,
        baseURL!,
        { configured: true, connected: false, phase: "disconnected" },
        {
          onConnect: async (route) => {
            connectCalled = true;
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({
                status: "success",
                data: {
                  connected: false,
                  status: "authorization_required",
                  authorizationUrl: "https://clever.fake.test/oauth/authorize?state=d20-n7",
                },
              }),
            });
          },
        },
      );
      await page.route("https://clever.fake.test/**", (route) =>
        route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Faked Clever OAuth</h1>" }),
      );
      const row = page.getByTestId("clever-roster-row");
      await expect(row).toHaveAttribute("data-clever-state", "not_connected");
      await expect(page.getByTestId("clever-status-badge")).toHaveText("Not connected");
      const connectBtn = page.getByTestId("clever-connect-button");
      await expect(connectBtn).toBeEnabled();
      await connectBtn.click();
      await expect(page).toHaveURL(/clever\.fake\.test\/oauth\/authorize\?state=d20-n7/);
      expect(connectCalled).toBe(true);
    } finally {
      await context.close();
    }
  });

  test("3. connecting: shows live connecting status and disables button while OAuth start is in flight", async ({ browser, baseURL }) => {
    const context = await browser.newContext();
    try {
      let releaseConnect!: () => void;
      const connectGate = new Promise<void>((resolve) => {
        releaseConnect = resolve;
      });
      const page = await openIntegrationsWithClever(
        context,
        baseURL!,
        { configured: true, connected: false, phase: "disconnected" },
        {
          onConnect: async (route) => {
            await connectGate;
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({ status: "success", data: { connected: true, status: "active" } }),
            });
          },
        },
      );
      await page.getByTestId("clever-connect-button").click();
      const row = page.getByTestId("clever-roster-row");
      await expect(row).toHaveAttribute("data-clever-state", "connecting");
      await expect(page.getByTestId("clever-status-badge")).toHaveText("Connecting…");
      await expect(page.getByTestId("clever-live-status")).toContainText("Connecting to Clever");
      await expect(page.getByTestId("clever-connect-button")).toBeDisabled();
      releaseConnect();
    } finally {
      await context.close();
    }
  });

  test("4. connected: shows Connected status with distinct Sync and Reconnect controls", async ({ browser, baseURL }) => {
    const context = await browser.newContext();
    try {
      const page = await openIntegrationsWithClever(context, baseURL!, {
        configured: true,
        connected: true,
        phase: "connected",
        remoteStatus: "active",
        records: "1,240",
        lastSync: "12 min ago",
      });
      const row = page.getByTestId("clever-roster-row");
      await expect(row).toHaveAttribute("data-clever-state", "connected");
      await expect(page.getByTestId("clever-status-badge")).toHaveText("Connected");
      await expect(row).toContainText("1,240 records");
      await expect(row).toContainText("Last sync 12 min ago");
      await expect(page.getByTestId("clever-sync-button")).toBeEnabled();
      await expect(page.getByTestId("clever-reconnect-button")).toBeEnabled();
    } finally {
      await context.close();
    }
  });

  test("5. sync running: triggers POST /api/integrations/clever/sync and displays live syncing state", async ({ browser, baseURL }) => {
    const context = await browser.newContext();
    try {
      let syncCalls = 0;
      const page = await openIntegrationsWithClever(
        context,
        baseURL!,
        { configured: true, connected: true, phase: "connected", remoteStatus: "active" },
        {
          onSync: async (route) => {
            syncCalls += 1;
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({
                status: "success",
                data: { accepted: true, mode: "provider_sync", syncId: "sync-clever-99" },
              }),
            });
          },
        },
      );
      await page.getByTestId("clever-sync-button").click();
      const row = page.getByTestId("clever-roster-row");
      await expect(row).toHaveAttribute("data-clever-state", "sync_running");
      await expect(page.getByTestId("clever-status-badge")).toHaveText("Sync running");
      await expect(page.getByTestId("clever-live-status")).toContainText("Clever roster sync is running");
      await expect(page.getByTestId("clever-sync-button")).toBeDisabled();
      expect(syncCalls).toBe(1);
    } finally {
      await context.close();
    }
  });

  test("6. sync failed with its reason: surfaces failure reason and allows retry Sync or Reconnect", async ({ browser, baseURL }) => {
    const context = await browser.newContext();
    try {
      const page = await openIntegrationsWithClever(
        context,
        baseURL!,
        { configured: true, connected: true, phase: "connected", remoteStatus: "active" },
        {
          onSync: async (route) => {
            await route.fulfill({
              status: 502,
              contentType: "application/json",
              body: JSON.stringify({
                status: "error",
                error: {
                  code: "UPSTREAM_ERROR",
                  message: "Clever API returned HTTP 429 rate limit exceeded",
                },
              }),
            });
          },
        },
      );
      await page.getByTestId("clever-sync-button").click();
      const row = page.getByTestId("clever-roster-row");
      await expect(row).toHaveAttribute("data-clever-state", "sync_failed");
      await expect(page.getByTestId("clever-status-badge")).toHaveText("Sync failed");
      await expect(page.getByTestId("clever-state-reason")).toContainText("HTTP 429 rate limit exceeded");
      await expect(page.getByTestId("clever-sync-button")).toBeEnabled();
      await expect(page.getByTestId("clever-reconnect-button")).toBeEnabled();
    } finally {
      await context.close();
    }
  });

  test("7. needs re-authorization: prompts Reconnect and withholds Sync", async ({ browser, baseURL }) => {
    const context = await browser.newContext();
    try {
      let reconnectCalled = false;
      const page = await openIntegrationsWithClever(
        context,
        baseURL!,
        {
          configured: true,
          connected: true,
          phase: "connected",
          needsReauth: true,
          remoteStatus: "needs_reauth",
          lastSyncError: "Clever district grant was revoked",
        },
        {
          onConnect: async (route) => {
            reconnectCalled = true;
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({
                status: "success",
                data: {
                  connected: false,
                  status: "authorization_required",
                  authorizationUrl: "https://clever.fake.test/oauth/authorize?reauth=1",
                },
              }),
            });
          },
        },
      );
      await page.route("https://clever.fake.test/**", (route) =>
        route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Re-authorize Clever</h1>" }),
      );
      const row = page.getByTestId("clever-roster-row");
      await expect(row).toHaveAttribute("data-clever-state", "needs_reauth");
      await expect(page.getByTestId("clever-status-badge")).toHaveText("Needs re-authorization");
      await expect(page.getByTestId("clever-state-reason")).toContainText("Clever district grant was revoked");
      await expect(page.getByTestId("clever-sync-button")).toHaveCount(0);
      await page.getByTestId("clever-reconnect-button").click();
      await expect(page).toHaveURL(/clever\.fake\.test\/oauth\/authorize\?reauth=1/);
      expect(reconnectCalled).toBe(true);
    } finally {
      await context.close();
    }
  });
});
