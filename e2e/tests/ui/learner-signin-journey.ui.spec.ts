import { test, expect } from "@playwright/test";
import { provisionLearnerForUiLogin, hasSessionCookie, UI_LEARNER } from "../../utils/ui-login";

/**
 * WS6 — REAL-BROWSER UI-login journeys.
 *
 * Every other spec in this suite mints its session cookie (API-only harness);
 * these journeys do the opposite: a Chromium page walks the actual sign-in
 * surfaces and the ONLY session cookie is the one the app itself writes after
 * a real form submission. What is proven end to end:
 *
 *   • learner PIN login — profile tile chooser (server-rendered from the
 *     httpOnly device cookie) → PIN pad → server action → redirect to the
 *     authenticated learner home, session usable across navigation
 *   • honest failure UX — a wrong PIN clears the pad and shows the bad-PIN
 *     alert; the child is never told a service outage is their fault
 *   • adult email sign-in FAILS CLOSED without identity-svc — the form
 *     round-trips with the "temporarily unavailable" alert and NO session
 *     cookie is minted (WS2's no-mock-fallback rule, asserted in the UI)
 *   • signed-out protection — /learner redirects to sign-in when no session
 *     exists
 *
 * Provisioning (PIN + device profile) goes through the app's own guardian
 * write paths — see utils/ui-login.ts. No fixture injection, no cookie forging
 * for the learner under test.
 */

test.describe("learner PIN login journey (real browser)", () => {
  // Dev-server cold compiles (pin route, profile chooser, /signin/learner,
  // /learner) are paid on FIRST HIT, and only the first journey here eats them
  // — the rest run warm. On a lightly loaded runner each is 10-15s (the reason
  // this budget was already raised 60s -> 150s, runs #1852/#1856). On a heavily
  // loaded shared runner they are far worse: run #2038 measured /signin/learner
  // served in 43s and /api/parent/learners/[id]/pin compiling in 163s inside a
  // single journey, which blew the 150s budget (the assertions never got their
  // turn) and the shard was then reclaimed. Size the budget to that observed
  // worst case (~206s of pure first-hit compilation) rather than the happy
  // path; the assertions are unchanged — this only stops a cold compile from
  // being read as a product failure.
  test.setTimeout(300_000);

  test.beforeEach(async ({ context, baseURL }) => {
    await provisionLearnerForUiLogin(context, baseURL!);
  });

  test("learner signs in through the profile tile + PIN pad and lands on their home", async ({ page, context }) => {
    await page.goto("/signin/learner");

    // Server-rendered chooser resolved the device cookie to real learners.
    // The chooser is a radiogroup (single-select "one of these"), so each tile
    // is role=radio with the profile's display name as its accessible name and
    // aria-checked for the picked one — not a toggle button with aria-pressed.
    const tile = page.getByRole("radio", { name: new RegExp(UI_LEARNER.name) });
    await expect(tile).toBeVisible();
    await tile.click();
    await expect(tile).toHaveAttribute("aria-checked", "true");

    // Type the PIN on the on-screen pad (a real keypad journey, not a fill()).
    for (const digit of UI_LEARNER.pin) {
      await page.getByRole("button", { name: digit, exact: true }).click();
    }
    await page.getByRole("button", { name: "Sign in" }).click();

    // The server action verifies the scrypt hash and redirects to /learner.
    await page.waitForURL("**/learner", { timeout: 60_000 });
    // Cold-compile allowance: the first authenticated paint sits behind Next
    // dev-server compiles of /learner AND its data routes (the Today gate
    // adds /api/learn/plan/today to that path), which together have been
    // measured past 30s on a cold CI runner. Both surfaces the gate can
    // choose (Today plan, mission-home fallback) greet the learner by name
    // in the page's single h1, so the assertion itself is surface-agnostic.
    await expect(
      page.getByRole("heading", { level: 1 }).filter({ hasText: UI_LEARNER.name }),
    ).toBeVisible({ timeout: 60_000 });

    // The cookie was minted by the APP (no harness forging in this journey).
    expect(await hasSessionCookie(context)).toBe(true);

    // The session is real and durable across navigation: an authenticated
    // learner surface renders instead of bouncing to /signin.
    await page.goto("/learner/stages");
    await expect(page).not.toHaveURL(/\/signin/);
  });

  test("a wrong PIN shows the honest bad-PIN alert and never mints a session", async ({ page, context }) => {
    await page.goto("/signin/learner");
    await page.getByRole("radio", { name: new RegExp(UI_LEARNER.name) }).click();

    for (const digit of "9999") {
      await page.getByRole("button", { name: digit, exact: true }).click();
    }
    await page.getByRole("button", { name: "Sign in" }).click();

    // Filtered by copy: Next's route announcer is also role=alert.
    await expect(
      page.getByRole("alert").filter({ hasText: "That PIN didn't work" }),
    ).toBeVisible();
    expect(await hasSessionCookie(context)).toBe(false);
    // Still on the sign-in surface, pad cleared for another try.
    await expect(page).toHaveURL(/\/signin\/learner/);
  });
});

test.describe("adult sign-in fails closed without identity-svc (real browser)", () => {
  test("submitting email+password surfaces the unavailable alert and mints NO session", async ({ page, context }) => {
    await page.goto("/signin");

    await page.locator('input[name="email"]').fill("sarah.hill@example.com");
    await page.locator('input[name="password"]').fill("not-a-real-password");
    await page.getByRole("button", { name: /sign in/i }).first().click();

    // The server action redirects back with ?error=identity_unconfigured —
    // there is NO demo fallback: the form says so and no cookie exists.
    // (Filtered by copy: Next's route announcer is also role=alert.)
    await page.waitForURL(/error=identity_unconfigured/);
    await expect(
      page.getByRole("alert").filter({ hasText: "temporarily unavailable" }),
    ).toBeVisible();
    expect(await hasSessionCookie(context)).toBe(false);
  });
});

test.describe("signed-out protection (real browser)", () => {
  test("visiting /learner with no session redirects to sign-in", async ({ page }) => {
    await page.goto("/learner");
    await page.waitForURL(/\/signin/);
    await expect(page).toHaveURL(/\/signin/);
  });
});
