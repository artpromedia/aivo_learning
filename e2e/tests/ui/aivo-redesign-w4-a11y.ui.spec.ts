import { test, expect, type Browser } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Aivo redesign W4 — accessibility + visual evidence for the staff IEP
 * platform: the three role-home pages and the five-tab case workspace,
 * exercised as the real staff roles against the seeded canonical plane.
 * Goldens are E2E_VISUAL=1-gated like the other redesign suites.
 */

const visual = process.env.E2E_VISUAL === "1";

const SCREENS: { path: string; role: Role; name: string }[] = [
  { path: "/staff/caseload", role: "teacher", name: "caseload-home" },
  { path: "/staff/teacher", role: "teacher", name: "teacher-home" },
  { path: "/staff/provider", role: "therapist", name: "provider-home" },
  { path: "/staff/iep/liam", role: "teacher", name: "case-workspace" },
];

let appUp = false;
test.beforeAll(async ({ request }) => {
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
  if (appUp) {
    const warmup = await request.get("/staff/iep/liam", {
      headers: { cookie: mintCookie("teacher") },
    });
    expect(warmup.ok(), "W4 case workspace route warmup must succeed").toBeTruthy();
  }
});
test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

async function staffContext(browser: Browser, baseURL: string, role: Role) {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const [name, value] = mintCookie(role).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

test.describe("axe-core scan — staff IEP surfaces", () => {
  for (const screen of SCREENS) {
    test(`${screen.name} has no serious/critical axe violations`, async ({ browser, baseURL }) => {
      const context = await staffContext(browser, baseURL!, screen.role);
      const page = await context.newPage();
      await page.goto(screen.path);
      // Settled: an h1 and at least one section/region of real content.
      await page.locator("h1").first().waitFor({ timeout: 60_000 });
      await page.waitForLoadState("networkidle").catch(() => {});
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.length} node(s) — ${v.help}`)).toEqual([]);
      await context.close();
    });
  }
});

/**
 * Canonical staff surfaces capture the honest not-enabled state. The teacher
 * home instead reads the family-svc roster; the local topology has no
 * FAMILY_SVC_URL, so its screenshot uses a contract-shaped empty roster.
 */
test.describe("W4 staff role-home goldens", () => {
  test.skip(!visual, "set E2E_VISUAL=1 where the goldens were produced");
  for (const screen of SCREENS) {
    test(`${screen.name} (${screen.name === "teacher-home" ? "empty-roster" : "not-enabled"}) @ 1440`, async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion: "reduce",
      });
      const [name, value] = mintCookie(screen.role).split("=");
      await context.addCookies([{ name, value, url: baseURL!, httpOnly: true, sameSite: "Lax" as const }]);
      const page = await context.newPage();
      if (screen.name === "teacher-home") {
        await page.route("**/api/bff/family/api/family/teacher/students", (route) =>
          route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
        );
      }
      await page.goto(screen.path);
      await page.locator("h1").first().waitFor({ timeout: 60_000 });
      await page.waitForLoadState("networkidle").catch(() => {});
      if (screen.name === "teacher-home") {
        await expect(page.getByText(/no learners on your roster yet/i)).toBeVisible();
        await expect(page.getByRole("heading", { name: /could not load your roster/i })).toHaveCount(0);
      } else {
        await expect(page.getByText(/this part of aivo isn't turned on here yet/i)).toBeVisible();
      }
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      await expect(page).toHaveScreenshot(`w4-${screen.name}-notenabled-1440.png`, {
        fullPage: true,
        animations: "disabled",
        mask: [page.locator("[data-visual-mask]"), page.locator("nextjs-portal")],
        maxDiffPixelRatio: 0.003,
      });
      await context.close();
    });
  }
});
