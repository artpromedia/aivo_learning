import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Aivo redesign W1 — accessibility checks for the redesigned learner home
 * and tutor discovery (design_handoff_aivo_redesign W6 §7):
 *
 *   • axe-core WCAG 2.x A/AA scan of /learner and /learner/stages (signed in
 *     as the seeded learner)
 *   • main landmark + single h1 on both pages
 *   • keyboard: primary mission CTA reachable by Tab with a visible focus ring
 *   • reduced motion renders without animation
 *   • W6 §9 target-route aliases resolve (redirect, never 404):
 *       /learner/home → /learner · /learner/tutors[?all=1] → /learner/stages
 *       /learner/tutors/nova → /learner/stages/nova
 *
 * Automated checks complement — never replace — manual AT evidence
 * (packages/accessibility-evidence).
 */

let appUp = false;
test.beforeAll(async ({ request, browser, baseURL }) => {
  // First-hit compilation on a cold `next dev` is not a product failure. This
  // file opens the lane (learner-redesign-w1 runs it first on a fresh runner),
  // and E2E run 41912815585 measured /learner compiling for 43s, then the BFF
  // and lesson-run API routes for another ~37s while the page's own fetches
  // waited. The client's read timeout is shorter than that compile, so the
  // cold page renders the slow-network ErrorState (an alert, no <section>) —
  // which is what the first scan and its retry both saw before their budgets
  // expired. Warm every surface this file scans with real browser visits:
  // the first visit compiles the page, its API routes and the client chunks;
  // a later visit against compiled routes renders content. Bounded by a hook
  // budget sized to the observed worst case; the scans keep their own budgets.
  test.setTimeout(300_000);
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
  if (!appUp) return;
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  for (const path of PAGES) {
    let warmed = false;
    for (let visit = 1; visit <= 4 && !warmed; visit += 1) {
      await page.goto(path, { timeout: 120_000 });
      const content = page.locator("main section").first();
      const errorState = page.locator("main [role='alert']").first();
      await Promise.race([
        content.waitFor({ timeout: 120_000 }),
        errorState.waitFor({ timeout: 120_000 }),
      ]).catch(() => undefined);
      warmed = await content.isVisible();
    }
    // A page that still shows no content once its routes are compiled is a
    // product failure, reported here rather than as a scan timeout.
    expect(warmed, `${path} rendered no <main> section after warm-up visits`).toBeTruthy();
  }
  await context.close();
});
test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

const PAGES = ["/learner", "/learner/stages"] as const;

async function learnerContext(browser: import("@playwright/test").Browser, baseURL: string) {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const role: Role = "learner";
  const [name, value] = mintCookie(role).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

test.describe("axe-core scan — redesigned learner surfaces", () => {
  for (const path of PAGES) {
    test(`${path} has no serious/critical axe violations`, async ({ browser, baseURL }) => {
      const context = await learnerContext(browser, baseURL!);
      const page = await context.newPage();
      await page.goto(path);
      await page.locator("main section").first().waitFor({ timeout: 45_000 });
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const serious = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      // Same instrumentation as the w2 shell scans: log each offending node
      // inline (survives a killed run) AND ride the details on the failure
      // message — a bare count is undiagnosable from CI logs when the CI
      // Chromium renders differently from local.
      for (const v of serious) {
        for (const n of v.nodes) {
          console.log(
            `[axe:${path}] ${v.id} :: ${n.target.join(" ")} :: ${n.html.slice(0, 200)} :: ${JSON.stringify(n.any.find((c) => c.id === v.id)?.data ?? null)}`,
          );
        }
      }
      expect(
        serious.map(
          (v) =>
            `${v.id}: ${v.nodes.length} node(s) — ${v.help}` +
            v.nodes
              .map((n) => {
                const data = n.any.find((c) => c.id === v.id)?.data;
                return `\n    at ${n.target.join(" ")}\n    html ${n.html.slice(0, 200)}\n    data ${JSON.stringify(data ?? null)}`;
              })
              .join(""),
        ),
      ).toEqual([]);
      await context.close();
    });

    test(`${path} exposes a main landmark and one h1`, async ({ browser, baseURL }) => {
      const context = await learnerContext(browser, baseURL!);
      const page = await context.newPage();
      await page.goto(path);
      await page.locator("main section").first().waitFor({ timeout: 45_000 });
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.locator("h1")).toHaveCount(1);
      await context.close();
    });
  }
});

test("keyboard reaches the mission CTA with a visible focus ring", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.goto("/learner");
  await page.locator("main section").first().waitFor({ timeout: 45_000 });
  // Tab until focus lands inside the mission section (bounded walk).
  let inMission = false;
  for (let i = 0; i < 40 && !inMission; i++) {
    await page.keyboard.press("Tab");
    inMission = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      // A mission/home section is a landmark region labelled EITHER way WCAG
      // allows: aria-label (a literal string) or aria-labelledby (a reference
      // to the visible heading). The redesigned MissionCard and AlsoTodayList
      // use aria-labelledby so the accessible name IS the on-screen heading and
      // cannot drift from it; accept both so this walk locates the CTA by its
      // labelled region, not by one specific attribute spelling.
      return Boolean(
        el &&
          el.closest("section[aria-label], section[aria-labelledby]") &&
          el.tagName === "A",
      );
    });
  }
  expect(inMission, "a mission-section link is keyboard reachable").toBe(true);
  const ring = await page.evaluate(() => {
    const cs = getComputedStyle(document.activeElement as HTMLElement);
    return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
  });
  expect(ring.style).not.toBe("none");
  expect(ring.width).toBeGreaterThanOrEqual(2);
  await context.close();
});

test.describe("W6 §9 route aliases resolve to canonical destinations", () => {
  const ALIASES: { from: string; to: string }[] = [
    { from: "/learner/home", to: "/learner" },
    { from: "/learner/tutors", to: "/learner/stages" },
    { from: "/learner/tutors?all=1", to: "/learner/stages?all=1" },
    { from: "/learner/tutors/nova", to: "/learner/stages/nova" },
  ];
  for (const alias of ALIASES) {
    test(`${alias.from} → ${alias.to}`, async ({ browser, baseURL }) => {
      const context = await learnerContext(browser, baseURL!);
      const page = await context.newPage();
      const response = await page.goto(alias.from);
      expect(response?.status(), "alias must not 404").toBeLessThan(400);
      const url = new URL(page.url());
      expect(url.pathname + url.search).toBe(alias.to);
      await context.close();
    });
  }
});
