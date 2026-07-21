import { test, expect } from "@playwright/test";

/**
 * WS7 — exact-SHA journey evidence against a DEPLOYED environment.
 *
 * deploy-staging.yml runs this project after the rollout health gate and
 * BEFORE the `staging-certified-<sha>` marker is stamped — a digest that has
 * not survived these journeys is never promotable to production.
 *
 * Every test here is read-only black-box: no fixture injection, no minted
 * cookies, no test-helper routes — safe against any long-lived deployment.
 *
 *   1. exact-SHA binding — /api/health must report `sha` === E2E_EXPECT_SHA
 *      (the digest deploy-staging just rolled out). This is what turns
 *      "journeys passed on staging" into "journeys passed on THIS commit".
 *   2. signed-out protection — /learner redirects to sign-in.
 *   3. real sign-in surfaces render — adult email form and learner chooser
 *      (PIN pad) are actually served, not error pages.
 *   4. public marketing home renders.
 *   5. (env-gated) adult UI-login journey with REAL staging credentials —
 *      the session cookie comes from identity-svc through the production
 *      login path. Enabled by E2E_STAGING_PARENT_EMAIL/_PASSWORD; a partial
 *      pair fails loud rather than silently skipping.
 *
 * The whole file self-skips without E2E_BASE_URL (running it against the
 * hermetic PGlite harness would prove nothing about a deployment).
 */

const BASE = process.env.E2E_BASE_URL;
const EXPECT_SHA = process.env.E2E_EXPECT_SHA;
const PARENT_EMAIL = process.env.E2E_STAGING_PARENT_EMAIL;
const PARENT_PASSWORD = process.env.E2E_STAGING_PARENT_PASSWORD;

test.describe("exact-SHA staging journeys", () => {
  test.skip(!BASE, "set E2E_BASE_URL to a deployed environment");

  test("health reports ok AND the exact deployed commit", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status(), "deployment must be healthy").toBe(200);
    const body = (await res.json()) as {
      status: string;
      data?: { status?: string; db?: string; sha?: string | null };
    };
    expect(body.status).toBe("success");
    expect(body.data?.db).toBe("ok");

    if (EXPECT_SHA) {
      // The certification linchpin: the running build must BE the commit this
      // pipeline resolved and deployed. A null sha means the image was built
      // without GIT_COMMIT — that is a broken release process, not a pass.
      expect(
        body.data?.sha,
        "/api/health sha must equal the deployed commit (image built with GIT_COMMIT)",
      ).toBe(EXPECT_SHA);
    }
  });

  test("signed-out protection: /learner redirects to sign-in", async ({ page }) => {
    await page.goto("/learner");
    await page.waitForURL(/\/signin/);
    await expect(page).toHaveURL(/\/signin/);
  });

  test("adult sign-in surface serves the real form", async ({ page }) => {
    await page.goto("/signin");
    await expect(page.locator('input[name="email"]')).toBeVisible();
    await expect(page.locator('input[name="password"]')).toBeVisible();
  });

  test("learner sign-in surface serves the chooser + PIN pad", async ({ page }) => {
    await page.goto("/signin/learner");
    // PIN pad digits render regardless of device-profile registrations.
    for (const digit of ["1", "5", "9", "0"]) {
      await expect(page.getByRole("button", { name: digit, exact: true })).toBeVisible();
    }
  });

  test("public marketing home renders", async ({ page }) => {
    const res = await page.goto("/");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("adult UI-login journey with staging credentials (env-gated)", async ({ page, context }) => {
    // Fail LOUD on a half-configured pair — a silent skip here would let the
    // evidence lane quietly stop proving logins.
    if (!!PARENT_EMAIL !== !!PARENT_PASSWORD) {
      throw new Error(
        "E2E_STAGING_PARENT_EMAIL and E2E_STAGING_PARENT_PASSWORD must be set together",
      );
    }
    test.skip(!PARENT_EMAIL, "set E2E_STAGING_PARENT_EMAIL/_PASSWORD to enable the login journey");

    await page.goto("/signin");
    await page.locator('input[name="email"]').fill(PARENT_EMAIL!);
    await page.locator('input[name="password"]').fill(PARENT_PASSWORD!);
    await page.getByRole("button", { name: /sign in/i }).first().click();

    // Success = the app's own login action minted a session and left /signin.
    await page.waitForURL((url) => !url.pathname.startsWith("/signin"), { timeout: 30_000 });
    const cookies = await context.cookies();
    expect(cookies.some((c) => c.name === "aivo_session" && c.value.length > 0)).toBe(true);
  });
});
