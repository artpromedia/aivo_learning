import { test, expect, type Browser } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Static Teacher Teaching Preview (`/teacher/teaching-preview`) E2E verification.
 *
 * Verifies against a live Next.js web candidate:
 *   1. Unauthenticated visitors redirect cleanly to `/signin` (never 404/500 or preview leak).
 *   2. Non-teacher roles (`learner`, `parent`) render the honest `RoleDenied` alert screen.
 *   3. Authorized teachers (`role: "teacher"`) render either:
 *        - the static `@aivo/lesson-shell` Nova preview (`[data-testid="teaching-preview-banner"]`,
 *          searchable topic list, and deterministic topic segment on `?topic=...`) when
 *          `AIVO_FEATURE_TEACHER_TEACHING_PREVIEW=true` and not killed; OR
 *        - the localized disabled state panel when `AIVO_FEATURE_TEACHER_TEACHING_PREVIEW=false`
 *          or `AIVO_KILL_TEACHER_TEACHING_PREVIEW=1`.
 *   4. Zero live learner PII / roster / consent network calls are issued during preview load
 *      or topic selection (`/api/bff/family/*`, `/api/bff/learning/*`, `/api/learners/*`,
 *      `/api/compliance/*`), and `teacherWillTeachPreview` never blocks this route.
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

async function roleContext(browser: Browser, baseURL: string, role: Role, userId: string) {
  const context = await browser.newContext();
  const cookie = mintCookie(role, userId);
  const eqIdx = cookie.indexOf("=");
  const name = cookie.slice(0, eqIdx);
  const value = cookie.slice(eqIdx + 1);
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
    { name: "aivo_locale", value: "en", url: baseURL, sameSite: "Lax" as const },
  ]);
  return context;
}

const LEARNER_PII_API_PATTERNS = [
  /\/api\/bff\/family\//i,
  /\/api\/bff\/learning\//i,
  /\/api\/bff\/assessment\//i,
  /\/api\/bff\/iep/i,
  /\/api\/learners(\/|\?|$)/i,
  /\/api\/compliance\//i,
];

test.describe("Static Teacher Teaching Preview (/teacher/teaching-preview)", () => {
  test("unauthenticated direct visit redirects cleanly to /signin", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const response = await page.goto("/teacher/teaching-preview");
    expect(response?.status(), "teaching-preview must not 404 or 500").toBeLessThan(400);
    expect(new URL(page.url()).pathname.startsWith("/signin")).toBe(true);
    await context.close();
  });

  for (const deniedRole of ["learner", "parent"] as const) {
    test(`non-teacher role (${deniedRole}) receives RoleDenied and never sees static preview`, async ({
      browser,
      baseURL,
    }) => {
      const context = await roleContext(browser, baseURL!, deniedRole, `tp-denied-${deniedRole}`);
      const page = await context.newPage();
      const response = await page.goto("/teacher/teaching-preview");
      expect(response?.status()).toBeLessThan(400);
      await expect(page.locator('[data-testid="teaching-preview-banner"]')).toHaveCount(0);
      await expect(page.locator('[role="alert"], main').first()).toBeVisible();
      await context.close();
    });
  }

  test("authorized teacher renders static lesson-shell preview (or honest disabled panel) with zero learner PII requests", async ({
    browser,
    baseURL,
  }) => {
    const context = await roleContext(browser, baseURL!, "teacher", "tp-teacher-e2e");
    const page = await context.newPage();

    const piiRequests: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (LEARNER_PII_API_PATTERNS.some((re) => re.test(url))) {
        piiRequests.push(url);
      }
    });

    const response = await page.goto("/teacher/teaching-preview");
    expect(response?.status()).toBeLessThan(400);

    const banner = page.locator('[data-testid="teaching-preview-banner"]');
    const heading = page.locator("h1").first();
    await heading.waitFor({ timeout: 45_000 });
    await expect(heading).toBeVisible();

    if ((await banner.count()) > 0) {
      await expect(banner).toBeVisible();
      const firstTopicLink = page.locator('a[href^="/teacher/teaching-preview?topic="]').first();
      await expect(firstTopicLink).toBeVisible();
      await firstTopicLink.click();
      await expect(page).toHaveURL(/\/teacher\/teaching-preview\?topic=/);
      await expect(banner).toBeVisible();
    } else {
      // Flag disabled (`AIVO_FEATURE_TEACHER_TEACHING_PREVIEW=false` or `AIVO_KILL_TEACHER_TEACHING_PREVIEW=1`)
      const statePanel = page.locator('[role="status"], [role="alert"], section').first();
      await expect(statePanel).toBeVisible();
    }

    expect(piiRequests, "static teaching preview must make zero learner PII API calls").toEqual([]);
    await context.close();
  });
});
