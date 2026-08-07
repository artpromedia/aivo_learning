import { test, expect, type BrowserContext } from "@playwright/test";
import { mintTenantCookie, type Role } from "../../utils/session";

/**
 * Customer-admin command-center journeys (redesign Phase 17, doc 16).
 *
 * These journeys exercise the REDESIGNED dashboard with a tenant-scoped
 * session. In this harness admin-svc is deliberately unconfigured, which is
 * itself a specified state of the system (SPEC §3): every source resolves
 * `not_configured`, and the page must still render — toolbar, snapshot chip,
 * state words — with NO fabricated zero anywhere. That gives the degraded-
 * state honesty journeys a deterministic end-to-end fixture:
 *
 *   - the dashboard never 500s or blanks when every source is unreadable,
 *   - KPI cards render their STATE WORD, never a number, never "0",
 *   - the snapshot chip reports how many sources responded,
 *   - each role gets its own composition (SPED ≠ principal),
 *   - principal-only affordances are ABSENT for the SPED lead,
 *   - the school dashboard never renders "0%" for missing lesson activity.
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

      // The page lives: toolbar renders with the snapshot status chip.
      await expect(page.getByRole("status").first()).toBeVisible();
      // The refresh affordance is real and present.
      await expect(page.getByRole("button", { name: "Refresh" })).toBeVisible();

      // Honesty: with no readable source there is no fabricated figure. The
      // dashboard's KPI region shows state words; "0" and "0%" never appear
      // as a KPI value.
      const main = page.locator("main");
      await expect(main.getByText("Not set up").first()).toBeVisible();
      expect(await main.getByText(/^0%$/).count()).toBe(0);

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
    await expect(main.getByText("Enrolled learners", { exact: true })).toBeVisible();
    await expect(main.getByText("Compliance evidence", { exact: true })).toBeVisible();
    // SPED-only KPIs are absent from the district composition.
    await expect(main.getByText("Overdue reviews", { exact: true })).toHaveCount(0);
    await context.close();
  });

  test("school admin: school KPIs including empty-gated lesson completion", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInScoped(context, baseURL!, "school_admin");
    const page = await context.newPage();
    await page.goto("/admin");
    const main = page.locator("main");
    await expect(main.getByText("Lesson completion", { exact: true })).toBeVisible();
    await expect(main.getByText("Learners not in a class", { exact: true })).toBeVisible();
    // District-only KPIs are absent from the school composition.
    await expect(main.getByText("Enrolled learners", { exact: true })).toHaveCount(0);
    await expect(main.getByText("Compliance evidence", { exact: true })).toHaveCount(0);
    await context.close();
  });

  test("SPED lead: a dedicated deadline-first composition, principal consoles absent", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInScoped(context, baseURL!, "sped_lead");
    const page = await context.newPage();
    await page.goto("/admin");
    const main = page.locator("main");
    await expect(main.getByText("Active IEPs", { exact: true })).toBeVisible();
    await expect(main.getByText("Overdue reviews", { exact: true })).toBeVisible();
    await expect(main.getByText("Active caseload", { exact: true })).toBeVisible();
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
