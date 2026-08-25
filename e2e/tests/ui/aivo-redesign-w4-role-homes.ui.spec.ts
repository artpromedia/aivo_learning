import { test, expect, type Browser } from "@playwright/test";
import { mintCookie, mintTenantCookie, type Role } from "../../utils/session";

/**
 * Aivo redesign W4 — staff role homes (docs/design-implementation/specs/
 * w4-spec.md §4; route-migration-map.md Phase 7 addendum):
 *
 *   • Page homes render for their real role, and every state they can land
 *     in is an honest one (headline, error state, or not-enabled state —
 *     never a blank or a 404):
 *       /staff/caseload (teacher/therapist) · /staff/teacher (teacher) ·
 *       /staff/provider (therapist)
 *   • Wrong-role visits inside the teacher/therapist pool land on the
 *     honest permission screen (§7.6 grammar).
 *   • The two redirect aliases resolve onto their canonical admin console
 *     destinations (never 404):
 *       /staff/school → /admin/school/{schoolId}/sped
 *       /staff/district → /admin/district/sped
 */

let appUp = false;
test.beforeAll(async ({ request }) => {
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
});
test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

async function roleContext(browser: Browser, baseURL: string, role: Role, tenantId?: string) {
  const context = await browser.newContext();
  const cookie = tenantId ? mintTenantCookie(role, tenantId) : mintCookie(role);
  const [name, value] = cookie.split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

test.describe("W4 role-home pages render honestly for their real roles", () => {
  const HOMES: { path: string; role: Role; h1: RegExp }[] = [
    { path: "/staff/caseload", role: "teacher", h1: /case manager home/i },
    { path: "/staff/teacher", role: "teacher", h1: /teacher home/i },
    { path: "/staff/provider", role: "therapist", h1: /provider home/i },
  ];
  for (const home of HOMES) {
    test(`${home.path} as ${home.role} renders an honest state, never a blank`, async ({ browser, baseURL }) => {
      const context = await roleContext(browser, baseURL!, home.role);
      const page = await context.newPage();
      const response = await page.goto(home.path);
      expect(response?.status(), "role home must not 404").toBeLessThan(400);
      // Ready → the W4 headline; degraded backend → the truthful error /
      // not-enabled state (role="alert"). Either is honest; blank is not.
      const honest = page.locator(`h1, [role="alert"]`).first();
      await honest.waitFor({ timeout: 45_000 });
      await expect(honest).toBeVisible();
      await context.close();
    });
  }
});

test("wrong role inside the staff pool gets the honest permission screen (§7.6), never a blank", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "teacher");
  const page = await context.newPage();
  const response = await page.goto("/staff/provider");
  expect(response?.status()).toBeLessThan(400);
  const denied = page.locator('[role="alert"]');
  await denied.first().waitFor({ timeout: 45_000 });
  await expect(denied.first()).toContainText(/service providers/i);
  await context.close();
});

test.describe("W4 §3.1 target-route aliases resolve to canonical destinations", () => {
  test("/staff/district → /admin/district/sped (district_admin)", async ({ browser, baseURL }) => {
    const context = await roleContext(browser, baseURL!, "district_admin", "tenant-demo");
    const page = await context.newPage();
    const response = await page.goto("/staff/district");
    expect(response?.status(), "alias must not 404").toBeLessThan(400);
    expect(new URL(page.url()).pathname).toBe("/admin/district/sped");
    await context.close();
  });

  test("/staff/school → /admin/school/{schoolId}/sped (sped_lead; tenant-is-school convention)", async ({ browser, baseURL }) => {
    const context = await roleContext(browser, baseURL!, "sped_lead", "tenant-demo");
    const page = await context.newPage();
    const response = await page.goto("/staff/school");
    expect(response?.status(), "alias must not 404").toBeLessThan(400);
    expect(new URL(page.url()).pathname).toBe("/admin/school/tenant-demo/sped");
    await context.close();
  });

  test("/staff/school signed out lands on sign-in, never a 404 or a blank", async ({ browser, baseURL }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const response = await page.goto("/staff/school");
    expect(response?.status(), "alias must not 404").toBeLessThan(400);
    expect(new URL(page.url()).pathname.startsWith("/signin")).toBe(true);
    await context.close();
  });
});
