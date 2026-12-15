import { test, expect, type BrowserContext } from "@playwright/test";
import { mintPlaneSession, PLANE_SESSION_COOKIE, type PlaneRole } from "../../utils/plane-session";

/**
 * D18 T13 (SD-9): a staff role opening a console page it cannot reach must see
 * an in-place HTTP 403 denied state at the requested URL (never a silent
 * redirect to `/platform`), with Codex's localized console denial copy, focus
 * moved to the denied heading, and the platform shell navigation intact.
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

const FORBIDDEN_ROUTE_BY_ROLE: Array<{ role: PlaneRole; path: string; pageTitle: string }> = [
  { role: "DEVOPS", path: "/platform/coupons", pageTitle: "Coupons & promotions" },
  { role: "FINANCE", path: "/platform/leads", pageTitle: "Sales inbox" },
  { role: "SALES", path: "/platform/security", pageTitle: "Security ops" },
  { role: "MARKETING", path: "/platform/emails", pageTitle: "Email delivery" },
  { role: "SECURITY", path: "/platform/coupons", pageTitle: "Coupons & promotions" },
  { role: "SUPPORT", path: "/platform/coupons", pageTitle: "Coupons & promotions" },
  { role: "ENGINEERING", path: "/platform/support", pageTitle: "Support" },
  { role: "CUSTOMER_CARE", path: "/platform/impersonation", pageTitle: "Impersonation" },
];

test.describe("D18 T13 (SD-9) — in-place HTTP 403 denied state per role", () => {
  for (const { role, path, pageTitle } of FORBIDDEN_ROUTE_BY_ROLE) {
    test(`${role} opening forbidden ${path} gets HTTP 403 in place with focus on the heading`, async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await signInAs(context, baseURL!, role);
      const page = await context.newPage();

      const response = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(response?.status(), `${role} on ${path} must return HTTP 403`).toBe(403);
      expect(new URL(page.url()).pathname, `${role} must stay on ${path} (no redirect)`).toBe(path);

      const denied = page.getByTestId("platform-denied-state");
      await expect(denied).toBeVisible();
      const heading = denied.getByRole("heading", { level: 1, name: `Your role cannot open ${pageTitle}` });
      await expect(heading).toBeVisible();
      await expect(heading).toBeFocused();
      await expect(denied).toContainText(/ask a platform super admin for access/i);

      // Shell navigation stays visible and usable alongside the denied state.
      await expect(page.getByRole("navigation", { name: "Navigation" })).toBeVisible();
      await expect(denied.getByRole("link", { name: "Back to overview" })).toHaveAttribute("href", "/platform");

      await context.close();
    });
  }
});
