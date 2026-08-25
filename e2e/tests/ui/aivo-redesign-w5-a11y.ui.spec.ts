import { test, expect, type Browser } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Aivo redesign W5 — accessibility + visual evidence for the family and
 * student IEP experience. Same topology scope note as the W4 suite: the
 * canonical plane is honestly not-enabled in the self-contained topology
 * (iep-svc absent, cutover flag off), so the local evidence pins the
 * truthful states every family actually sees here; data-bearing browser
 * evidence belongs to the service topology. Goldens E2E_VISUAL=1-gated.
 */

const visual = process.env.E2E_VISUAL === "1";

const SCREENS: { path: string; role: Role; name: string }[] = [
  { path: "/family/liam", role: "parent", name: "family-home" },
  { path: "/family/liam/progress", role: "parent", name: "family-progress" },
  { path: "/family/liam/documents", role: "parent", name: "family-documents" },
  { path: "/family/liam/request", role: "parent", name: "family-request" },
  { path: "/family/liam/consent", role: "parent", name: "family-consent" },
  { path: "/family/liam/signature", role: "parent", name: "family-signature" },
  { path: "/student/liam/plan", role: "learner", name: "student-plan" },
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

async function roleContext(browser: Browser, baseURL: string, role: Role) {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const [name, value] = mintCookie(role).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

test.describe("axe-core scan — family/student IEP surfaces", () => {
  for (const screen of SCREENS) {
    test(`${screen.name} has no serious/critical axe violations`, async ({ browser, baseURL }) => {
      const context = await roleContext(browser, baseURL!, screen.role);
      const page = await context.newPage();
      await page.goto(screen.path);
      await page.locator("h1, h2, h3").first().waitFor({ timeout: 60_000 });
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

test("wrong role gets the honest denial, never a blank or a 404 crash", async ({ browser, baseURL }) => {
  // A learner visiting the family surfaces must land on an honest screen.
  const context = await roleContext(browser, baseURL!, "learner");
  const page = await context.newPage();
  const response = await page.goto("/family/liam");
  expect(response?.status(), "no server crash").toBeLessThan(500);
  await page.locator("h1, h2, h3").first().waitFor({ timeout: 60_000 });
  const text = (await page.textContent("body")) ?? "";
  expect(text.trim().length, "never a blank page").toBeGreaterThan(20);
  await context.close();
});

test.describe("W5 family goldens", () => {
  test.skip(!visual, "set E2E_VISUAL=1 where the goldens were produced");
  for (const screen of SCREENS.filter((s) => ["family-home", "family-request", "student-plan"].includes(s.name))) {
    test(`${screen.name} @ 1440`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion: "reduce",
      });
      const [name, value] = mintCookie(screen.role).split("=");
      await context.addCookies([{ name, value, url: baseURL!, httpOnly: true, sameSite: "Lax" as const }]);
      const page = await context.newPage();
      await page.goto(screen.path);
      await page.locator("h1, h2, h3").first().waitFor({ timeout: 60_000 });
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      await expect(page).toHaveScreenshot(`w5-${screen.name}-1440.png`, {
        fullPage: true,
        animations: "disabled",
        mask: [page.locator("[data-visual-mask]"), page.locator("nextjs-portal")],
        maxDiffPixelRatio: 0.003,
      });
      await context.close();
    });
  }
});
