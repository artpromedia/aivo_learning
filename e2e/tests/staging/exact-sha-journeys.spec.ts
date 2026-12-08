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

/**
 * Certification mode (set by deploy-staging.yml). A missing prerequisite is a
 * RED gate, not a green one: when this is on, every env-gated journey must
 * actually run, and a `test.skip()` that would otherwise pass silently becomes
 * a hard failure instead.
 *
 * Without it, "credentials were never provisioned" and "the login journey
 * passed" were indistinguishable to the pipeline — a skipped test exits 0, the
 * job goes green, `certify` stamps the staging-certified-<sha> marker, and
 * deploy-production promotes on nothing more than that marker existing.
 */
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";

/** Fail closed in certification mode; skip only in ad-hoc local runs. */
function requireOrSkip(missing: boolean, what: string, how: string) {
  if (missing && REQUIRE_FULL_MATRIX) {
    throw new Error(
      `E2E_REQUIRE_STAGING_CREDS=1 but ${what} is not configured — refusing to certify ` +
        `a release whose ${what} journey never ran. Set ${how}.`,
    );
  }
  test.skip(missing, `set ${how} to enable this journey`);
}

test.describe("exact-SHA staging journeys", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");

  test("health reports ok AND the exact deployed commit", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status(), "deployment must be healthy").toBe(200);
    const body = (await res.json()) as {
      status: string;
      data?: { status?: string; db?: string; sha?: string | null };
    };
    expect(body.status).toBe("success");
    expect(body.data?.db).toBe("ok");

    // The certification linchpin: the running build must BE the commit this
    // pipeline resolved and deployed. A null sha means the image was built
    // without GIT_COMMIT — that is a broken release process, not a pass.
    //
    // In certification mode the binding itself is mandatory. Leaving it behind
    // `if (EXPECT_SHA)` meant an unset variable silently downgraded the run
    // from "these journeys passed on THIS commit" to "these journeys passed on
    // whatever happens to be deployed" — the exact claim the lane exists to make.
    if (REQUIRE_FULL_MATRIX) {
      expect(
        EXPECT_SHA,
        "E2E_EXPECT_SHA must be set in certification mode — without it nothing binds the run to a commit",
      ).toBeTruthy();
    }
    if (EXPECT_SHA) {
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
    // /signin is mode-dependent (ADR 0022 dual rule): a legacy deployment
    // serves the password form directly; dual/clerk serve the unified start,
    // whose redesign (728b6fd9) asks for the email address ON the start
    // screen (`#auth-start-email` + the "Continue" submit) instead of
    // linking out through "Continue with email"; and with account entry v2
    // on (AIVO_AUTH_ENTRY_V2, decision D1) dual/clerk serve AccessEntry
    // (`auth-entry-v2`, `#aivo-entry-email`). Either way the door must be
    // interactive…
    await page.goto("/signin");
    const legacyEmailInput = page.locator('input[name="email"]');
    const unifiedEmailInput = page.locator("#auth-start-email");
    const accessEntryEmail = page.locator("#aivo-entry-email");
    await expect(legacyEmailInput.or(unifiedEmailInput).or(accessEntryEmail).first()).toBeVisible();
    if (await accessEntryEmail.isVisible()) {
      // …on v2 the address comes first and discovery picks the door, so the
      // password and code doors are proven by walking to them. Continue stays
      // disabled until Clerk's sign-in, sign-up and auth resources load, so an
      // enabled Continue also proves the Clerk frontend API answered. The
      // probe address is on a reserved domain: discovery answers "password"
      // for any domain no tenant has claimed for SSO, and neither the step
      // change nor this probe calls Clerk.
      const entry = page.getByTestId("auth-entry-v2");
      await expect(accessEntryEmail).toBeEditable();
      await expect(entry.getByRole("link", { name: "Learner sign-in", exact: true })).toHaveAttribute(
        "href",
        "/signin/learner",
      );
      await expect(entry.getByRole("link", { name: "Need help getting back in?", exact: true })).toHaveAttribute(
        "href",
        "/signin/recovery",
      );
      await expect(entry.getByRole("link", { name: "Create a family account", exact: true })).toHaveAttribute(
        "href",
        "/signup",
      );
      const continueButton = entry.getByRole("button", { name: "Continue", exact: true });
      await expect(continueButton).toBeEnabled();
      await accessEntryEmail.fill("exact-sha-probe@example.com");
      const discovery = page.waitForResponse(
        (r) => r.request().method() === "POST" && r.url().includes("/api/auth/discover"),
      );
      await continueButton.click();
      expect((await discovery).status(), "email discovery must answer on the deployed BFF").toBe(200);
      await expect(page.locator("#aivo-entry-password")).toBeEditable();
      await expect(entry.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
      await expect(entry.getByRole("button", { name: "Forgot password?", exact: true })).toBeEnabled();
      await expect(entry.getByRole("button", { name: "Email me a code instead", exact: true })).toBeEnabled();
    } else if (await unifiedEmailInput.isVisible()) {
      // …a real form on the unified start: the email submit is live, and the
      // other doors (password, legacy, SSO) are one disclosure away — the
      // redesign folds them behind "Other ways to sign in", which is where
      // the Clerk journey drivers (utils/clerk-journey.ts) now start.
      await expect(page.getByTestId("auth-clerk-email-method")).toBeEnabled();
      const otherWays = page.getByRole("button", { name: /other ways to sign in/i });
      await expect(otherWays).toHaveAttribute("aria-expanded", "false");
      await otherWays.click();
      await expect(otherWays).toHaveAttribute("aria-expanded", "true");
      await expect(page.getByTestId("auth-clerk-password-link")).toBeVisible();
      await expect(page.getByTestId("auth-legacy-signin-link")).toBeVisible();
    }
    // …and the password form itself must stay reachable in EVERY mode:
    // /signin/legacy serves it under dual/clerk and redirects to /signin
    // (which serves it) under legacy.
    await page.goto("/signin/legacy");
    await expect(page.locator('input[name="email"]')).toBeVisible();
    await expect(page.locator('input[name="password"]')).toBeVisible();
  });

  test("learner sign-in surface serves the chooser + PIN pad", async ({ page }) => {
    await page.goto("/signin/learner");
    // PIN pad digits render regardless of device-profile registrations. With
    // account entry v2 on, the chooser ("Who’s learning today?") comes first
    // and the pad opens from "Use my learner ID and PIN", which also asks for
    // the learner ID (LearnerProfileForm accessV2). Before v2 the pad is
    // already on the page.
    const firstDigit = page.getByRole("button", { name: "1", exact: true });
    const pinToggle = page.getByTestId("existing-learner-pin-toggle");
    await expect(firstDigit.or(pinToggle).first()).toBeVisible();
    if (!(await firstDigit.isVisible())) {
      await expect(page.getByRole("heading", { level: 1, name: /who.s learning today/i })).toBeVisible();
      await pinToggle.click();
      await expect(page.locator("#existing-learner-id")).toBeEditable();
      await expect(page.getByRole("button", { name: "Done", exact: true })).toBeVisible();
    }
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
    // In certification mode an unset pair is a RED gate: skipping here is what
    // let the evidence lane certify a release having proved no login at all.
    requireOrSkip(
      !PARENT_EMAIL,
      "staging parent credentials",
      "E2E_STAGING_PARENT_EMAIL/_PASSWORD",
    );

    // The staging credentials are identity-svc credentials, so drive the
    // LEGACY form: /signin/legacy serves it under dual/clerk and redirects
    // to /signin (which serves it) under a legacy deployment.
    await page.goto("/signin/legacy");
    await page.locator('input[name="email"]').fill(PARENT_EMAIL!);
    await page.locator('input[name="password"]').fill(PARENT_PASSWORD!);
    await page.getByRole("button", { name: /sign in/i }).first().click();

    // Success = the app's own login action minted a session and left /signin.
    await page.waitForURL((url) => !url.pathname.startsWith("/signin"), { timeout: 30_000 });
    const cookies = await context.cookies();
    expect(cookies.some((c) => c.name === "aivo_session" && c.value.length > 0)).toBe(true);
  });
});
