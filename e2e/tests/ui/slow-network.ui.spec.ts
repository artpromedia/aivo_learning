import { test, expect } from "@playwright/test";
import { mintCookie } from "../../utils/session";

/**
 * F02 / G-082: a stalled network must end in a recoverable error, not an
 * endless skeleton. The learner mission read is held open forever; the
 * browser clock is fast-forwarded past the 15 s read deadline, the one
 * automatic retry and its deadline. The learner then sees the calm
 * "Let's try that again" state with focus on it and a working Try again.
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

test("a stalled mission read on learner home ends in the learner retry state", async ({ browser, baseURL }, testInfo) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const [name, value] = mintCookie("learner", "liam").split("=");
  await context.addCookies([{ name, value, url: baseURL!, httpOnly: true, sameSite: "Lax" as const }]);
  // Pin the mission-home fallback (same as learner-redesign-a11y): no Today plan.
  await context.route("**/api/learn/plan/today", (r) =>
    r.fulfill({ status: 404, json: { status: "error", error: { code: "NOT_FOUND", message: "" } } }),
  );
  let stalled = true;
  let missionRequests = 0;
  await context.route(/\/api\/(bff\/learning\/learners\/[^/]+\/mission|learner\/mission)/, async (route) => {
    missionRequests += 1;
    if (stalled) return; // never answered: only the client deadline can end it
    await route.continue();
  });
  const page = await context.newPage();
  await page.clock.install();
  await page.goto("/learner", { timeout: 120_000 });
  await expect.poll(() => missionRequests, { timeout: 60_000 }).toBeGreaterThanOrEqual(1);

  await page.clock.runFor(15_000 + 500);
  await expect.poll(() => missionRequests, { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
  await page.clock.runFor(15_000 + 500);

  const heading = page.getByRole("heading", { name: "Let's try that again" });
  await expect(heading).toBeVisible({ timeout: 15_000 });
  await expect(heading).toBeFocused();
  await expect(page.getByText("The internet is slow right now.")).toBeVisible();

  await page.screenshot({ path: testInfo.outputPath("learner-timeout-1280.png") });

  // The learner home supplies its own retry label ("Let's try that again").
  stalled = false;
  await page.getByRole("button", { name: /try that again/i }).click();
  await expect(heading).toHaveCount(0, { timeout: 30_000 });
  await context.close();
});
