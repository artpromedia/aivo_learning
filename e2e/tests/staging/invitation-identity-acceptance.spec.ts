import { expect } from "@playwright/test";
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

test.describe("identity invitation acceptance", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
  requireOrSkip(!MANIFEST, "the journey fixture manifest", "JOURNEY_FIXTURE_MANIFEST");
  requireOrSkip(!FIXTURE_AUTH, "fixture controller credentials", "FIXTURE_AUTH_TOKEN");
  requireOrSkip(!PARENT_EMAIL || !PARENT_PASSWORD, "staging parent credentials", "E2E_STAGING_PARENT_EMAIL/_PASSWORD");

  test("previews twice, accepts once, and rejects replay", async ({ identityInvite, redactedPage: page }) => {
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

    const preview = await page.request.get(`/api/bff/identity/api/auth/invite/${encodeURIComponent(token)}`);
    expect([404, 409, 410]).toContain(preview.status());

    await page.goto(url);
    await expect(page.getByTestId(/invite-unavailable-(consumed|unknown|invalid)/)).toBeVisible();
  });

  test("malformed identity tokens fail closed without consumption", async ({ redactedPage: page }) => {
    await page.goto("/accept-invite?token=malformed-e2e-token");
    await expect(page.getByTestId(/invite-unavailable-(invalid|unknown)/)).toBeVisible();
  });

  test.fixme("expired identity token is rejected", "The fixture controller does not expose a short-TTL mint option.");
});
