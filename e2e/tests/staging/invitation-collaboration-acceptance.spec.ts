import { expect, type Page } from "@playwright/test";
import { test } from "../../utils/invitation-fixtures";

const BASE = process.env.E2E_BASE_URL;
const MANIFEST = process.env.JOURNEY_FIXTURE_MANIFEST;
const FIXTURE_AUTH = process.env.FIXTURE_AUTH_TOKEN;
const PARENT_EMAIL = process.env.E2E_STAGING_PARENT_EMAIL;
const PARENT_PASSWORD = process.env.E2E_STAGING_PARENT_PASSWORD;
const COLLAB_EMAIL = process.env.E2E_STAGING_COLLAB_EMAIL ?? (PARENT_EMAIL ? `${PARENT_EMAIL}+e2e-collab` : undefined);
const COLLAB_PASSWORD = process.env.E2E_STAGING_COLLAB_PASSWORD ?? (PARENT_PASSWORD ? `${PARENT_PASSWORD}Cb7!` : undefined);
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

test.describe("collaboration invitation acceptance", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
  requireOrSkip(!MANIFEST, "the journey fixture manifest", "JOURNEY_FIXTURE_MANIFEST");
  requireOrSkip(!FIXTURE_AUTH, "fixture controller credentials", "FIXTURE_AUTH_TOKEN");
  requireOrSkip(!PARENT_EMAIL || !PARENT_PASSWORD, "staging parent credentials", "E2E_STAGING_PARENT_EMAIL/_PASSWORD");
  requireOrSkip(!COLLAB_EMAIL || !COLLAB_PASSWORD, "collaboration recipient credentials", "E2E_STAGING_COLLAB_EMAIL/_PASSWORD");

  test("signed-out recipient can preview, decline, return, and accept", async ({ collaborationInvite, redactedPage: page }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const token = collaborationInvite.token();
    const url = `/accept-invite?token=${encodeURIComponent(token)}`;
    await page.goto(url);
    await expect(page).toHaveURL(/\/signin\?returnTo=/);
    await signIn(page, COLLAB_EMAIL!, COLLAB_PASSWORD!);
    await expect(page.getByTestId("invite-preview")).toBeVisible();
    await page.getByTestId("invite-decline").click();
    await expect(page.getByTestId("invite-decline")).toBeVisible();
    await page.getByRole("button", { name: /go back/i }).click();
    await expect(page.getByTestId("invite-preview")).toBeVisible();
    await page.getByTestId("invite-accept-cta").click();
    await expect(page.getByTestId("invite-accepted")).toBeVisible();
    const replay = await page.request.post("/api/bff/family/api/access/invitations/accept", {
      data: { token },
    });
    expect(replay.status()).toBe(409);
  });

  test("malformed collaboration tokens fail closed", async ({ redactedPage: page }) => {
    await page.goto("/accept-invite?token=malformed-collaboration-token");
    await expect(page.getByTestId(/invite-unavailable-(invalid|unknown|consumed)/)).toBeVisible();
  });
});
