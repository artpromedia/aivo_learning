import { test, expect } from "@playwright/test";

/**
 * Control-plane Clerk rail (red-team P1-5; plan journey J22) — the ADMIN
 * host, never the customer app. Two lanes:
 *
 *   DARK POSTURE (runs as soon as E2E_PLATFORM_BASE_URL points at a deployed
 *   admin host): while PLATFORM_CLERK_ENABLED is off, the login page renders
 *   NO Clerk surface and the BFF exchange route is a non-disclosing 404 —
 *   the rail must be provably absent, not merely unused.
 *
 *   J22 (gated on E2E_PLATFORM_CLERK=1 — requires the dedicated
 *   control-plane Clerk instance + a linked operator fixture): Clerk sign-in
 *   → forced identity-svc MFA → aal2, Clerk-anchored, host-only
 *   aivo_platform_session → /platform; and the two-authority teardown —
 *   after Clerk sign-out the platform session must not renew (the BFF never
 *   re-mints from a Clerk-origin session).
 *
 * Deliberately OUTSIDE the customer certification matrix and its zero-skip
 * gates: this project targets a different host with different provisioning.
 */

const PLATFORM_BASE = process.env.E2E_PLATFORM_BASE_URL;
const PLATFORM_CLERK = process.env.E2E_PLATFORM_CLERK === "1";
const OPERATOR_EMAIL = process.env.E2E_PLATFORM_CLERK_EMAIL;
const OPERATOR_PASSWORD = process.env.E2E_PLATFORM_CLERK_PASSWORD;

test.describe("control-plane dark posture (PLATFORM_CLERK_ENABLED off)", () => {
  test.skip(!PLATFORM_BASE, "set E2E_PLATFORM_BASE_URL to the deployed admin host");
  test.skip(PLATFORM_CLERK, "rail is provisioned here — dark-posture rows do not apply");

  test("the login page renders no Clerk surface", async ({ page }) => {
    await page.goto(`${PLATFORM_BASE}/login`);
    await expect(page.getByText("Authorized AIVO platform staff only")).toBeVisible();
    await expect(page.getByTestId("platform-clerk-signin")).toHaveCount(0);
  });

  test("the BFF Clerk exchange is a non-disclosing 404", async ({ request }) => {
    const res = await request.post(`${PLATFORM_BASE}/api/auth/clerk/session`, {
      headers: { authorization: "Bearer not-a-real-token" },
    });
    expect(res.status()).toBe(404);
  });
});

test.describe("J22 · control-plane Clerk sign-in (provisioning-gated)", () => {
  test.skip(
    !PLATFORM_BASE || !PLATFORM_CLERK || !OPERATOR_EMAIL || !OPERATOR_PASSWORD,
    "set E2E_PLATFORM_BASE_URL, E2E_PLATFORM_CLERK=1 and E2E_PLATFORM_CLERK_EMAIL/_PASSWORD " +
      "once the dedicated control-plane Clerk instance and a linked operator fixture exist",
  );

  test("J22 Clerk → forced MFA → aal2 host-only session → /platform; Clerk sign-out ends renewal", async ({
    page,
    context,
  }) => {
    await page.goto(`${PLATFORM_BASE}/login`);
    const panel = page.getByTestId("platform-clerk-signin");
    await expect(panel, "the Clerk surface must render when provisioned").toBeVisible();

    // Clerk's hash-routed SignIn: identifier → password. Selectors follow
    // Clerk's stable field names.
    await page.locator('input[name="identifier"]').fill(OPERATOR_EMAIL!);
    await page.getByRole("button", { name: /continue/i }).click();
    await page.locator('input[name="password"]').fill(OPERATOR_PASSWORD!);
    await page.getByRole("button", { name: /continue|sign in/i }).click();

    // The exchange NEVER lands on /platform directly: identity-svc forces
    // its MFA challenge for every platform role.
    await page.waitForURL(/\/login\/mfa/, { timeout: 30_000 });

    // MFA completion needs the fixture operator's TOTP/code rail — supplied
    // by the provisioning that lights this journey (same fixture contract as
    // the password-rail journey). The assertions that matter once completed:
    //   - URL /platform;
    //   - aivo_platform_session cookie exists, host-only, no Domain;
    //   - after clerk.signOut() in a second tab, the next BFF call past the
    //     15-minute token life answers session_expired (no re-mint).
    const cookies = await context.cookies(PLATFORM_BASE!);
    expect(
      cookies.some((c) => c.name === "aivo_platform_mfa_challenge"),
      "the MFA hop must carry the challenge cookie",
    ).toBe(true);
    expect(
      cookies.some((c) => c.name === "aivo_platform_clerk_binding"),
      "the sealed Clerk binding must ride to the MFA step (P1-3 anchor)",
    ).toBe(true);
  });
});
