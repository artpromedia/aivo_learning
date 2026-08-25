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

test.describe("W4 staff goldens", () => {
  test.skip(!visual, "set E2E_VISUAL=1 where the goldens were produced");
  for (const screen of SCREENS) {
    test(`${screen.name} @ 1440`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion: "reduce",
      });
      const [name, value] = mintCookie(screen.role).split("=");
      await context.addCookies([{ name, value, url: baseURL!, httpOnly: true, sameSite: "Lax" as const }]);
      const page = await context.newPage();
      await page.goto(screen.path);
      await page.locator("h1").first().waitFor({ timeout: 60_000 });
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      await expect(page).toHaveScreenshot(`w4-${screen.name}-1440.png`, {
        fullPage: true,
        animations: "disabled",
        mask: [page.locator("[data-visual-mask]"), page.locator("nextjs-portal")],
        maxDiffPixelRatio: 0.003,
      });
      await context.close();
    });
  }
});
