import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { mintPlaneSession, PLANE_SESSION_COOKIE, type PlaneRole } from "../../utils/plane-session";

/**
 * D18 hermetic 9-role platform-admin journey suite.
 *
 * Runs under `e2e/playwright.plane.config.ts` (`plane` project, local fixture
 * server on :3200 — zero external services, zero staging, zero secrets) and in
 * `.github/workflows/platform-admin-browser.yml` with `--retries=0`.
 *
 * Encodes the adopted D18 choices (`DECISIONS.md` D18 "Answers" and
 * `one-console-plan.md` §10):
 *   - One sign-in (password + MFA behind Cloudflare Access; no Okta journey).
 *   - Sales manages `/platform/pilots` (T3 / Choice 3) and `/platform/leads`.
 *   - Marketing is read-only on learning content (Choice 5), manages campaign
 *     drafts on `/platform/coupons/campaigns` (Choice 4 maker side), and gets
 *     in-place 403 on `/platform/emails` (T2), `/platform/coupons` (Finance
 *     issuer side), and `/platform/learners`.
 *   - Finance issues coupons on `/platform/coupons` (Choice 4) and manages
 *     `/platform/billing` and `/platform/subscriptions`.
 *   - Customer Care manages `/platform/support`, reads `/platform/status` and
 *     `/platform/focus-ops` (Choice 7), and never sees or opens
 *     `/platform/impersonation`.
 *   - Customer Support manages `/platform/support` and `/platform/impersonation`
 *     and reads `/platform/status`.
 *   - DevOps manages `/platform/system-health` and `/platform/jobs` and reaches
 *     `/platform/status` (read today; incident posting after Devin's Choice 8).
 *   - Security manages `/platform/security`, `/platform/audit`, and
 *     `/platform/compliance`.
 *   - Engineering reads `/platform/system-health`, `/platform/jobs`, and
 *     `/platform/audit` and is refused on support, coupons, and security.
 *   - Platform Super Admin reaches every operational console without error.
 */

async function signInAs(context: BrowserContext, baseURL: string, role: PlaneRole): Promise<void> {
  await context.addCookies([
    {
      name: PLANE_SESSION_COOKIE,
      value: mintPlaneSession(role),
      url: baseURL,
      httpOnly: true,
      sameSite: "Strict" as const,
    },
  ]);
}

async function expectPermittedRoute(page: Page, path: string): Promise<void> {
  const response = await page.goto(path, { waitUntil: "domcontentloaded" });
  expect(response?.status(), `${path} must return HTTP 200`).toBe(200);
  expect(new URL(page.url()).pathname, `${path} must stay at its URL`).toBe(path);
  await expect(page.getByTestId("platform-denied-state")).toHaveCount(0);
  await expect(page.locator("h1").first()).toBeVisible();
}

async function expectForbiddenRoute(page: Page, path: string): Promise<void> {
  const response = await page.goto(path, { waitUntil: "domcontentloaded" });
  expect(response?.status(), `${path} must return HTTP 403 in place`).toBe(403);
  expect(new URL(page.url()).pathname, `${path} must stay at its URL (no redirect)`).toBe(path);
  await expect(page.getByTestId("platform-denied-state")).toBeVisible();
}

async function runRoleJourney(
  browser: Parameters<Parameters<typeof test>[2]>[0]["browser"],
  baseURL: string,
  role: PlaneRole,
  body: (page: Page) => Promise<void>,
): Promise<void> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await signInAs(context, baseURL, role);
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  try {
    await body(page);
    expect(pageErrors, `${role} journey must have zero uncaught page errors`).toEqual([]);
  } finally {
    await context.close();
  }
}

test.describe("D18 hermetic 9-role platform-admin journeys", () => {
  test("Sales: manages pilots, leads and provisioning; refused on security and emails", async ({
    browser,
    baseURL,
  }) => {
    await runRoleJourney(browser, baseURL!, "SALES", async (page) => {
      await expectPermittedRoute(page, "/platform");
      const nav = page.getByRole("navigation", { name: "Navigation" });
      await expect(nav.locator('a[href="/platform/pilots"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/leads"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/security"]')).toHaveCount(0);
      await expect(nav.locator('a[href="/platform/emails"]')).toHaveCount(0);

      await expectPermittedRoute(page, "/platform/pilots");
      await expectPermittedRoute(page, "/platform/leads");
      await expectPermittedRoute(page, "/platform/provision");

      await expectForbiddenRoute(page, "/platform/security");
      await expectForbiddenRoute(page, "/platform/emails");
    });
  });

  test("Marketing: read-only on learning content, manages campaigns; refused on emails, coupons and learners", async ({
    browser,
    baseURL,
  }) => {
    await runRoleJourney(browser, baseURL!, "MARKETING", async (page) => {
      await expectPermittedRoute(page, "/platform");
      const nav = page.getByRole("navigation", { name: "Navigation" });
      await expect(nav.locator('a[href="/platform/content"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/coupons/campaigns"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/emails"]')).toHaveCount(0);
      await expect(nav.locator('a[href="/platform/coupons"]')).toHaveCount(0);

      await expectPermittedRoute(page, "/platform/content");
      await expect(page.getByRole("button", { name: /publish|new lesson|create item|delete/i })).toHaveCount(0);
      await expectPermittedRoute(page, "/platform/coupons/campaigns");

      await expectForbiddenRoute(page, "/platform/emails");
      await expectForbiddenRoute(page, "/platform/coupons");
      await expectForbiddenRoute(page, "/platform/learners");
    });
  });

  test("Finance: manages coupons, billing and subscriptions; refused on leads and security", async ({
    browser,
    baseURL,
  }) => {
    await runRoleJourney(browser, baseURL!, "FINANCE", async (page) => {
      await expectPermittedRoute(page, "/platform");
      const nav = page.getByRole("navigation", { name: "Navigation" });
      await expect(nav.locator('a[href="/platform/coupons"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/billing"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/leads"]')).toHaveCount(0);

      await expectPermittedRoute(page, "/platform/coupons");
      await expectPermittedRoute(page, "/platform/billing");
      await expectPermittedRoute(page, "/platform/subscriptions");

      await expectForbiddenRoute(page, "/platform/leads");
      await expectForbiddenRoute(page, "/platform/security");
    });
  });

  test("Customer Care: manages support and reads status + Focus ops; never reaches impersonation", async ({
    browser,
    baseURL,
  }) => {
    await runRoleJourney(browser, baseURL!, "CUSTOMER_CARE", async (page) => {
      await expectPermittedRoute(page, "/platform");
      const nav = page.getByRole("navigation", { name: "Navigation" });
      await expect(nav.locator('a[href="/platform/support"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/status"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/focus-ops"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/impersonation"]')).toHaveCount(0);

      await expectPermittedRoute(page, "/platform/support");
      await expectPermittedRoute(page, "/platform/status");
      await expectPermittedRoute(page, "/platform/focus-ops");

      await expectForbiddenRoute(page, "/platform/impersonation");
    });
  });

  test("Customer Support: manages support and impersonation, reads status; refused on coupons and security", async ({
    browser,
    baseURL,
  }) => {
    await runRoleJourney(browser, baseURL!, "SUPPORT", async (page) => {
      await expectPermittedRoute(page, "/platform");
      const nav = page.getByRole("navigation", { name: "Navigation" });
      await expect(nav.locator('a[href="/platform/support"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/impersonation"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/status"]')).toBeVisible();

      await expectPermittedRoute(page, "/platform/support");
      await expectPermittedRoute(page, "/platform/impersonation");
      await expectPermittedRoute(page, "/platform/status");

      await expectForbiddenRoute(page, "/platform/coupons");
      await expectForbiddenRoute(page, "/platform/security");
    });
  });

  test("DevOps: manages system health and jobs, reaches status page; refused on coupons and security", async ({
    browser,
    baseURL,
  }) => {
    await runRoleJourney(browser, baseURL!, "DEVOPS", async (page) => {
      await expectPermittedRoute(page, "/platform");
      const nav = page.getByRole("navigation", { name: "Navigation" });
      await expect(nav.locator('a[href="/platform/system-health"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/jobs"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/status"]')).toBeVisible();

      await expectPermittedRoute(page, "/platform/system-health");
      await expectPermittedRoute(page, "/platform/jobs");
      await expectPermittedRoute(page, "/platform/status");

      await expectForbiddenRoute(page, "/platform/coupons");
      await expectForbiddenRoute(page, "/platform/security");
    });
  });

  test("Security: manages security ops, audit and compliance; refused on coupons and leads", async ({
    browser,
    baseURL,
  }) => {
    await runRoleJourney(browser, baseURL!, "SECURITY", async (page) => {
      await expectPermittedRoute(page, "/platform");
      const nav = page.getByRole("navigation", { name: "Navigation" });
      await expect(nav.locator('a[href="/platform/security"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/audit"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/compliance"]')).toBeVisible();

      await expectPermittedRoute(page, "/platform/security");
      await expectPermittedRoute(page, "/platform/audit");
      await expectPermittedRoute(page, "/platform/compliance");

      await expectForbiddenRoute(page, "/platform/coupons");
      await expectForbiddenRoute(page, "/platform/leads");
    });
  });

  test("Engineering: reads system health, jobs and audit; refused on support, coupons and security", async ({
    browser,
    baseURL,
  }) => {
    await runRoleJourney(browser, baseURL!, "ENGINEERING", async (page) => {
      await expectPermittedRoute(page, "/platform");
      const nav = page.getByRole("navigation", { name: "Navigation" });
      await expect(nav.locator('a[href="/platform/system-health"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/jobs"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/audit"]')).toBeVisible();
      await expect(nav.locator('a[href="/platform/support"]')).toHaveCount(0);

      await expectPermittedRoute(page, "/platform/system-health");
      await expectPermittedRoute(page, "/platform/jobs");
      await expectPermittedRoute(page, "/platform/audit");

      await expectForbiddenRoute(page, "/platform/support");
      await expectForbiddenRoute(page, "/platform/coupons");
      await expectForbiddenRoute(page, "/platform/security");
    });
  });

  test("Platform Super Admin: reaches all operational consoles cleanly", async ({
    browser,
    baseURL,
  }) => {
    await runRoleJourney(browser, baseURL!, "PLATFORM_ADMIN", async (page) => {
      for (const path of [
        "/platform",
        "/platform/pilots",
        "/platform/coupons",
        "/platform/support",
        "/platform/status",
        "/platform/security",
        "/platform/audit",
        "/platform/access",
      ]) {
        await expectPermittedRoute(page, path);
      }
    });
  });
});
