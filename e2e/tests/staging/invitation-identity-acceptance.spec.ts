import { expect, type Page } from "@playwright/test";
import { test } from "../../utils/invitation-fixtures";
import { ACCESS_ENTRY_EMAIL_INPUT } from "../../utils/clerk-journey";

const BASE = process.env.E2E_BASE_URL;
const MANIFEST = process.env.JOURNEY_FIXTURE_MANIFEST;
const FIXTURE_AUTH = process.env.FIXTURE_AUTH_TOKEN;
const PARENT_EMAIL = process.env.E2E_STAGING_PARENT_EMAIL;
const PARENT_PASSWORD = process.env.E2E_STAGING_PARENT_PASSWORD;
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";

function requireOrSkip(missing: boolean, what: string, how: string) {
  if (missing && REQUIRE_FULL_MATRIX) {
    throw new Error(
      `E2E_REQUIRE_STAGING_CREDS=1 but ${what} is not configured — refusing to certify ` +
        `a release whose ${what} journey never ran. Set ${how}.`,
    );
  }
  test.skip(missing, `set ${how} to enable this journey`);
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/signin/legacy");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /sign in/i }).first().click();
  await page.waitForURL((url) => !url.pathname.startsWith("/signin"), { timeout: 30_000 });
}

/**
 * Gated behind sign-in (`/signin?returnTo=…`). Asserted WITHOUT `toHaveURL`:
 * its failure message prints the actual URL, which carries the token.
 */
async function expectSignInRedirect(page: Page) {
  await expect
    .poll(
      () => {
        const url = new URL(page.url());
        return url.pathname === "/signin" && url.searchParams.has("returnTo");
      },
      { message: "expected a redirect to /signin with a returnTo (token-bearing URL withheld)" },
    )
    .toBe(true);
}

type IdentityInviteScreen = "v1" | "v2";

/** The invitation card's heading under account entry v2 (AccessInvitation, en auth.invite.title). */
const V2_INVITATION_HEADING = "You're invited";

function exactAddress(email: string): RegExp {
  return new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
}

/**
 * Open the identity invitation link and report which posture served it.
 * v1 previews it on /accept-invite (`v1Marker`, invite-preview unless the
 * visitor is signed in as someone else). Account entry v2
 * (AIVO_AUTH_ENTRY_V2) sends the link to the invitation card, which must
 * name the invited address and offer sign-in, never a password form: under
 * v2 an invitation is accepted only by a verified sign-in as that address
 * (POST /api/auth/clerk/accept-invite, proven end to end by the Clerk lane's
 * J7-J9 with Clerk test addresses).
 */
async function openIdentityInvite(
  page: Page,
  url: string,
  recipientEmail: string,
  v1Marker = "invite-preview",
): Promise<IdentityInviteScreen> {
  await page.goto(url);
  const v1 = page.getByTestId(v1Marker);
  const v2 = page.getByRole("heading", { name: V2_INVITATION_HEADING });
  await expect(v1.or(v2), "the identity invitation link must show the invitation").toBeVisible({ timeout: 30_000 });
  if (await v1.isVisible()) return "v1";
  // The card prints the address in its one <bdi> (AccessInvitation); select by
  // structure and assert the text, never select by copy.
  await expect(page.locator("main p > bdi"), "the v2 invitation card names the invited address").toHaveText([
    exactAddress(recipientEmail),
  ]);
  await expect(page.locator('input[name="password"]'), "v2 offers no password form for an invitation").toHaveCount(0);
  return "v2";
}

/**
 * Account entry v2 closes the password acceptance door: identity-svc answers
 * every POST /api/auth/accept-invite 403 verified_invitation_required before
 * it reads the token, so nothing is created and nothing is consumed.
 */
async function expectPasswordAcceptanceRefused(page: Page, token: string, why: string): Promise<void> {
  const password = `E2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}!`;
  const response = await page.request.post("/api/bff/identity/api/auth/accept-invite", {
    data: { token, password, confirm: password },
  });
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  expect({ status: response.status(), error: body?.error }, why).toEqual({
    status: 403,
    error: "verified_invitation_required",
  });
}

// Token-bearing URLs would land verbatim in a Playwright trace (which cannot
// be redacted after capture); tracing is off for this flow and the
// redactedPage fixture keeps token-scrubbed page/console diagnostics.
// File-level on purpose: `trace` forces a new worker, and Playwright refuses
// to load a spec that sets it inside a describe group (Deploy — Staging #927
// collected ZERO fixture-lane tests because of exactly that).
test.use({ trace: "off" });

test.describe("identity invitation acceptance", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
  requireOrSkip(!MANIFEST, "the journey fixture manifest", "JOURNEY_FIXTURE_MANIFEST");
  requireOrSkip(!FIXTURE_AUTH, "fixture controller credentials", "FIXTURE_AUTH_TOKEN");
  requireOrSkip(!PARENT_EMAIL || !PARENT_PASSWORD, "staging parent credentials", "E2E_STAGING_PARENT_EMAIL/_PASSWORD");

  test("previews twice; password door closed under account entry v2 without consuming the invite; otherwise accepts once, reads the account, and rejects replay", async ({ identityInvite, redactedPage: page }) => {
    test.info().annotations.push({ type: "fixture", description: identityInvite.masked });
    const token = identityInvite.token();
    const url = `/accept-invite?token=${encodeURIComponent(token)}`;
    if ((await openIdentityInvite(page, url, identityInvite.recipientEmail)) === "v2") {
      await expectPasswordAcceptanceRefused(page, token, "account entry v2 must refuse a password acceptance");
      const me = await page.request.get("/api/bff/identity/api/users/me");
      expect(me.ok(), "a refused acceptance signs no one in").toBe(false);
      // The second preview, after the refusal: the invitation still opens for
      // the invited address, so the refusal consumed nothing.
      expect(await openIdentityInvite(page, url, identityInvite.recipientEmail)).toBe("v2");
      return;
    }
    await page.reload();
    await expect(page.getByTestId("invite-preview")).toBeVisible();
    const password = `E2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}!`;
    await page.locator('input[name="password"]').fill(password);
    await page.locator('input[name="confirm"]').fill(password);
    await page.getByTestId("invite-accept-cta").click();
    await page.waitForURL((current) => !current.pathname.startsWith("/accept-invite"), { timeout: 30_000 });
    const me = await page.request.get("/api/bff/identity/api/users/me");
    expect(me.ok()).toBeTruthy();
    expect(JSON.stringify(await me.json())).toContain(identityInvite.recipientEmail);
    const preview = await page.request.get(`/api/bff/identity/api/auth/invite/${encodeURIComponent(token)}`);
    expect(preview.status()).toBe(409);
    await page.goto(url);
    await expect(page.getByTestId(/invite-unavailable-consumed/)).toBeVisible();
  });

  test("wrong signed-in account cannot accept or merge the identity invite", async ({ identityInvite, redactedPage: page }) => {
    test.info().annotations.push({ type: "fixture", description: identityInvite.masked });
    await signIn(page, PARENT_EMAIL!, PARENT_PASSWORD!);
    const before = await page.request.get("/api/bff/identity/api/users/me");
    const beforeBody = await before.json();
    const token = identityInvite.token();
    const url = `/accept-invite?token=${encodeURIComponent(token)}`;
    const screen = await openIdentityInvite(page, url, identityInvite.recipientEmail, "invite-wrong-account");
    if (screen === "v2") {
      // A password session is not a verified sign-in as the invited address:
      // the card offers sign-in only, and the password door refuses this
      // session too.
      await expect(page.getByRole("button", { name: "Accept invitation", exact: true })).toHaveCount(0);
      await expectPasswordAcceptanceRefused(page, token, "account entry v2 must refuse the signed-in wrong account");
    }
    await expect(page.getByTestId("invite-accept-cta")).toHaveCount(0);
    const after = await page.request.get("/api/bff/identity/api/users/me");
    expect(await after.json()).toEqual(beforeBody);
  });

  test("cancel/back leaves the identity invitation previewable", async ({ identityInvite, redactedPage: page }) => {
    test.info().annotations.push({ type: "fixture", description: identityInvite.masked });
    const url = `/accept-invite?token=${encodeURIComponent(identityInvite.token())}`;
    const screen = await openIdentityInvite(page, url, identityInvite.recipientEmail);
    if (screen === "v1") {
      await page.getByTestId("invite-decline").click();
    } else {
      // v2 has no decline: the visitor starts setting up sign-in for the
      // invited address, then leaves before sending a code.
      await page.getByRole("button", { name: "Set up sign-in", exact: true }).click();
      await expect(page.locator(ACCESS_ENTRY_EMAIL_INPUT)).toHaveValue(exactAddress(identityInvite.recipientEmail));
    }
    expect(await openIdentityInvite(page, url, identityInvite.recipientEmail)).toBe(screen);
  });

  test("concurrent identity acceptance: account entry v2 refuses both password accepts and creates none; otherwise exactly one account", async ({ identityInvite, redactedPage: page }) => {
    test.info().annotations.push({ type: "fixture", description: identityInvite.masked });
    const token = identityInvite.token();
    const url = `/accept-invite?token=${encodeURIComponent(token)}`;
    // The posture is read from the page before the race, never from its answers.
    const screen = await openIdentityInvite(page, url, identityInvite.recipientEmail);
    const password = `E2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}!`;
    const accept = () => page.request.post("/api/bff/identity/api/auth/accept-invite", {
      data: { token, password, confirm: password },
    });
    const responses = await Promise.all([accept(), accept()]);
    const statuses = responses.map((response) => response.status());
    if (screen === "v2") {
      const errors = await Promise.all(
        responses.map(async (response) => ((await response.json().catch(() => null)) as { error?: string } | null)?.error),
      );
      expect({ statuses, errors }, "account entry v2 must refuse both password accepts").toEqual({
        statuses: [403, 403],
        errors: ["verified_invitation_required", "verified_invitation_required"],
      });
      // Nothing consumed: the invitation still opens for the invited address.
      expect(await openIdentityInvite(page, url, identityInvite.recipientEmail)).toBe("v2");
      return;
    }
    expect(statuses.filter((status) => status >= 200 && status < 300)).toHaveLength(1);
    expect(statuses.filter((status) => status === 409 || (status >= 400 && status < 500))).toHaveLength(1);
    const preview = await page.request.get(`/api/bff/identity/api/auth/invite/${encodeURIComponent(token)}`);
    expect(preview.status()).toBe(409);
  });

  test("malformed identity tokens fail closed without consumption", async ({ redactedPage: page }) => {
    const token = "malformed-e2e-token";
    // identity-svc does not know the token: there is nothing to preview and nothing to consume.
    const preview = await page.request.get(`/api/bff/identity/api/auth/invite/${encodeURIComponent(token)}`);
    expect([400, 404], "an unknown identity token is refused as a client error, never previewed").toContain(preview.status());
    // A token identity-svc does not know may still be a private family offer,
    // which only its signed-in recipient can read, so a signed-out visitor is
    // asked to sign in and is shown no invitation (accept-invite/page.tsx,
    // `review=recipient`). What that account then sees is asserted by
    // "malformed collaboration tokens fail closed", which signs in: the page
    // takes the same path for any unknown token, and a second password sign-in
    // here would spend the parent account's sign-in cooldown.
    await page.goto(`/accept-invite?token=${token}`);
    await expectSignInRedirect(page);
    await expect(page.getByTestId("invite-preview")).toHaveCount(0);
    await expect(page.getByTestId("invite-accept-cta")).toHaveCount(0);
  });
});
