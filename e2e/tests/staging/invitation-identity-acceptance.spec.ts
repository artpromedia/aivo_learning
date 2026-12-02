import { expect, type Page } from "@playwright/test";
import { test } from "../../utils/invitation-fixtures";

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

  test("previews twice, accepts once, reads the account, and rejects replay", async ({ identityInvite, redactedPage: page }) => {
    test.info().annotations.push({ type: "fixture", description: identityInvite.masked });
    const token = identityInvite.token();
    const url = `/accept-invite?token=${encodeURIComponent(token)}`;
    await page.goto(url);
    await expect(page.getByTestId("invite-preview")).toBeVisible();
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
    await page.goto(`/accept-invite?token=${encodeURIComponent(identityInvite.token())}`);
    await expect(page.getByTestId("invite-wrong-account")).toBeVisible();
    await expect(page.getByTestId("invite-accept-cta")).toHaveCount(0);
    const after = await page.request.get("/api/bff/identity/api/users/me");
    expect(await after.json()).toEqual(beforeBody);
  });

  test("cancel/back leaves the identity invitation previewable", async ({ identityInvite, redactedPage: page }) => {
    test.info().annotations.push({ type: "fixture", description: identityInvite.masked });
    const url = `/accept-invite?token=${encodeURIComponent(identityInvite.token())}`;
    await page.goto(url);
    await expect(page.getByTestId("invite-preview")).toBeVisible();
    await page.getByTestId("invite-decline").click();
    await page.goto(url);
    await expect(page.getByTestId("invite-preview")).toBeVisible();
  });

  test("concurrent identity acceptance creates exactly one account", async ({ identityInvite, redactedPage: page }) => {
    test.info().annotations.push({ type: "fixture", description: identityInvite.masked });
    const token = identityInvite.token();
    const password = `E2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}!`;
    const accept = () => page.request.post("/api/bff/identity/api/auth/accept-invite", {
      data: { token, password, confirm: password },
    });
    const responses = await Promise.all([accept(), accept()]);
    const statuses = responses.map((response) => response.status());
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
