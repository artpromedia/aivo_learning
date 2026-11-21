import { test, expect, type BrowserContext } from "@playwright/test";
import { mintSchoolCookie, mintTenantCookie, type Role } from "../../utils/session";

/**
 * Customer-admin command-center journeys (redesign Phase 17 + failure-model
 * redesign).
 *
 * These journeys exercise the dashboard with a tenant-scoped session. In
 * this harness admin-svc is deliberately unconfigured — a deployment-defect
 * state (`service_url_unset`) that the redesigned failure model presents as
 * ONE operational incident, never a per-source warning wall:
 *
 *   - the dashboard never 500s or blanks when every source is unreadable,
 *   - ONE data-status banner explains the condition (no service names),
 *   - KPI cards never fabricate a number ("0"/"0%" absent),
 *   - the toolbar health line speaks customer words,
 *   - each role gets its own composition (SPED ≠ principal),
 *   - principal-only affordances are ABSENT for the SPED lead.
 */

const TENANT = "tenant-demo";

async function signInScoped(context: BrowserContext, baseURL: string, role: Role): Promise<void> {
  const [name, value] = mintTenantCookie(role, TENANT).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);
}

test.describe("command center renders honestly when every source is unreadable", () => {
  for (const role of ["district_admin", "school_admin", "sped_lead"] as Role[]) {
    test(`${role} sees the dashboard shell with state words, never zeros`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await signInScoped(context, baseURL!, role);
      const page = await context.newPage();
      await page.goto("/admin");

      // The page lives: toolbar renders with the health line.
      await expect(page.getByRole("status").first()).toBeVisible();
      // The refresh affordance is real and present.
      await expect(page.getByRole("button", { name: "Refresh" })).toBeVisible();

      const main = page.locator("main");
      // ONE operational incident banner explains the condition — never a
      // wall of per-source warnings, never internal service names.
      await expect(main.getByText(/data is temporarily unavailable/).first()).toBeVisible();
      expect(await main.innerHTML()).not.toContain("admin-svc");
      // Honesty: with no readable source there is no fabricated figure —
      // "0%" never appears as a KPI value.
      expect(await main.getByText(/^0%$/).count()).toBe(0);
      expect(await main.textContent()).not.toContain("No observations");

      await context.close();
    });
  }
});

test.describe("three roles, three materially different compositions", () => {
  test("district admin: organization KPIs + compliance methodology drawer", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInScoped(context, baseURL!, "district_admin");
    const page = await context.newPage();
    await page.goto("/admin");
    const main = page.locator("main");
    await expect(main.getByText("Enrolled learners").first()).toBeVisible();
    await expect(main.getByText("Compliance evidence").first()).toBeVisible();
    // SPED-only KPIs are absent from the district composition.
    await expect(main.getByText("Overdue reviews")).toHaveCount(0);
    await context.close();
  });

  test("school admin: school KPIs including empty-gated lesson completion", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInScoped(context, baseURL!, "school_admin");
    const page = await context.newPage();
    await page.goto("/admin");
    const main = page.locator("main");
    await expect(main.getByText("Lesson completion").first()).toBeVisible();
    await expect(main.getByText("Learners not in a class").first()).toBeVisible();
    // District-only KPIs are absent from the school composition.
    await expect(main.getByText("Enrolled learners")).toHaveCount(0);
    await expect(main.getByText("Compliance evidence")).toHaveCount(0);
    await context.close();
  });

  test("SPED lead: a dedicated deadline-first composition, principal consoles absent", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInScoped(context, baseURL!, "sped_lead");
    const page = await context.newPage();
    await page.goto("/admin");
    const main = page.locator("main");
    await expect(main.getByText("Active IEPs").first()).toBeVisible();
    await expect(main.getByText("Overdue reviews").first()).toBeVisible();
    await expect(main.getByText("Active caseload").first()).toBeVisible();
    // Principal-only quick actions must be ABSENT — not disabled, absent.
    await expect(main.getByRole("link", { name: "Import roster" })).toHaveCount(0);
    // The SPED quick actions are drill-downs into their own consoles.
    await expect(main.getByRole("link", { name: "IEP reviews" }).first()).toBeVisible();
    // Principal-only nav is absent for a SPED lead everywhere in the chrome.
    const nav = page.getByRole("navigation", { name: "Main navigation" }).locator("visible=true").first();
    await expect(nav.getByRole("link", { name: "Roster import" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Notifications" })).toHaveCount(0);
    await context.close();
  });
});

test.describe("dashboard keyboard access", () => {
  test("the skip link lands keyboard users in the content region", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInScoped(context, baseURL!, "district_admin");
    const page = await context.newPage();
    await page.goto("/admin");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: /skip to content/i });
    await expect(skip).toBeFocused();
    await context.close();
  });
});

test("warm admin styles distinguish the selected route and primary task", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signInScoped(context, baseURL!, "school_admin");
  const page = await context.newPage();
  await page.goto("/admin");
  const root = page.locator("html[data-workspace-theme='warm']");
  await expect(root).toHaveCount(1);
  try {
    await expect(page.locator("main h1")).toHaveCSS("font-weight", "750");
    const current = page.locator("[data-e2e='admin-nav-link'][aria-current='page']").first();
    await expect(current).toHaveCSS("background-color", "rgb(233, 220, 250)");
    await expect(current).toHaveCSS("color", "rgb(66, 37, 109)");
    await expect(current).toHaveCSS("font-weight", "650");
    const action = page.locator("[data-e2e='admin-home-primary-button']");
    await expect(action).toHaveCSS("background-color", "rgb(104, 54, 170)");
    await expect(action).toHaveCSS("border-top-left-radius", "9999px");
    await expect(action).toHaveCSS("font-weight", "700");
    await root.evaluate((el) => el.setAttribute("data-sensory", "focus"));
    await expect(page.locator("main h1")).toHaveCSS("font-weight", "500");
  } finally {
    await context.close();
  }
});

test("changing the dashboard period preserves the verified selected campus", async ({ browser, baseURL }) => {
  const context = await browser.newContext();
  const primary = "bbbb1111-2222-4333-8444-0000000000bb";
  const selected = "cccc1111-2222-4333-8444-0000000000cc";
  const [name, value] = mintSchoolCookie("school_admin", {
    tenantId: TENANT,
    schoolId: primary,
    availableSchoolIds: [primary, selected],
  }).split("=");
  await context.addCookies([{ name, value, url: baseURL!, httpOnly: true, sameSite: "Lax" }]);
  try {
    const page = await context.newPage();
    await page.goto(`/admin?school=${selected}`);
    const period = page.getByRole("navigation", { name: "Trend period" });
    const link = period.getByRole("link", { name: "7 days" });
    await expect(link).toHaveAttribute("href", `/admin?period=7d&school=${selected}`);
    await link.click();
    await expect(page).toHaveURL(`/admin?period=7d&school=${selected}`);
    await expect(period.getByRole("link", { name: "7 days" })).toHaveAttribute("aria-current", "true");
  } finally {
    await context.close();
  }
});
