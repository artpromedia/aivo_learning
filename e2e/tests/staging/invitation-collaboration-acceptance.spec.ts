import { expect, type Browser, type Page } from "@playwright/test";
import { resolvedId } from "../../utils/fixture-manifest";
import { test } from "../../utils/invitation-fixtures";

const BASE = process.env.E2E_BASE_URL;
const MANIFEST = process.env.JOURNEY_FIXTURE_MANIFEST;
const FIXTURE_AUTH = process.env.FIXTURE_AUTH_TOKEN;
const PARENT_EMAIL = process.env.E2E_STAGING_PARENT_EMAIL;
const PARENT_PASSWORD = process.env.E2E_STAGING_PARENT_PASSWORD;
const COLLAB_EMAIL = process.env.E2E_STAGING_COLLAB_EMAIL ?? (() => {
  const parent = PARENT_EMAIL ?? "";
  const at = parent.indexOf("@");
  return at < 0 ? `${parent}+e2e-collab` : `${parent.slice(0, at)}+e2e-collab@${parent.slice(at + 1)}`;
})();
const COLLAB_PASSWORD = process.env.E2E_STAGING_COLLAB_PASSWORD ?? (PARENT_PASSWORD ? `${PARENT_PASSWORD}Cb7!` : undefined);
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";

function requireOrSkip(missing: boolean, what: string, how: string) {
  if (missing && REQUIRE_FULL_MATRIX) {
    throw new Error(`E2E_REQUIRE_STAGING_CREDS=1 but ${what} is not configured — set ${how}.`);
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

// signIn() opens /signin/legacy directly, so the invite's returnTo is not honored; reopen the link.
async function signInAndReturn(page: Page, url: string) {
  await signIn(page, COLLAB_EMAIL!, COLLAB_PASSWORD!);
  await page.goto(url);
}

async function parentAccessState(browser: Browser, learnerId: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await signIn(page, PARENT_EMAIL!, PARENT_PASSWORD!);
    const [invitationResponse, grantResponse] = await Promise.all([
      page.request.get(`/api/bff/family/api/access/learner/${learnerId}/invitations`),
      page.request.get(`/api/bff/family/api/access/learner/${learnerId}/grants`),
    ]);
    expect(invitationResponse.ok()).toBeTruthy();
    expect(grantResponse.ok()).toBeTruthy();
    return {
      invitations: (await invitationResponse.json()).invitations as Array<Record<string, unknown>>,
      grants: (await grantResponse.json()).grants as Array<Record<string, unknown>>,
    };
  } finally {
    await context.close();
  }
}

test.describe("collaboration invitation acceptance", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
  requireOrSkip(!MANIFEST, "the journey fixture manifest", "JOURNEY_FIXTURE_MANIFEST");
  requireOrSkip(!FIXTURE_AUTH, "fixture controller credentials", "FIXTURE_AUTH_TOKEN");
  requireOrSkip(!PARENT_EMAIL || !PARENT_PASSWORD, "staging parent credentials", "E2E_STAGING_PARENT_EMAIL/_PASSWORD");
  requireOrSkip(!COLLAB_EMAIL || !COLLAB_PASSWORD, "collaboration recipient credentials", "E2E_STAGING_COLLAB_EMAIL/_PASSWORD");

  test("accepts once, reads the learner grant, and rejects an ID-based replay", async ({ collaborationInvite, redactedPage: page, browser }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const learnerId = resolvedId("learner.alpha", "learnerId")!;
    const before = await parentAccessState(browser, learnerId);
    const invitation = before.invitations.find((row) => row.status === "PENDING" && row.recipientEmail === COLLAB_EMAIL);
    expect(invitation?.id).toBeTruthy();
    const token = collaborationInvite.token();
    const url = `/accept-invite?token=${encodeURIComponent(token)}&email=${encodeURIComponent(COLLAB_EMAIL!)}`;
    await page.goto(url);
    await expect(page).toHaveURL(/\/signin\?returnTo=/);
    await signInAndReturn(page, url);
    await expect(page.getByTestId("invite-preview")).toBeVisible();
    await page.getByTestId("invite-accept-cta").click();
    await expect(page.getByTestId("invite-accepted")).toBeVisible();
    const after = await parentAccessState(browser, learnerId);
    expect(after.invitations.filter((row) => row.status === "ACCEPTED" && row.recipientEmail === COLLAB_EMAIL)).toHaveLength(1);
    expect(after.grants.filter((row) => row.status === "ACCEPTED" && String(row.relationship).toLowerCase() === "caregiver")).toHaveLength(1);
    const replay = await page.request.post(`/api/bff/family/api/access/invitations/${encodeURIComponent(String(invitation!.id))}/accept`, { data: { token } });
    expect(replay.status()).toBe(409);
    const final = await parentAccessState(browser, learnerId);
    expect(final.grants.filter((row) => row.status === "ACCEPTED" && String(row.relationship).toLowerCase() === "caregiver")).toHaveLength(1);
  });

  test("a lost success response resolves to the accepted state", async ({ collaborationInvite, redactedPage: page, browser }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const learnerId = resolvedId("learner.alpha", "learnerId")!;
    const state = await parentAccessState(browser, learnerId);
    const invitation = state.invitations.find((row) => row.status === "PENDING" && row.recipientEmail === COLLAB_EMAIL);
    expect(invitation?.id).toBeTruthy();
    const token = collaborationInvite.token();
    const url = `/accept-invite?token=${encodeURIComponent(token)}&email=${encodeURIComponent(COLLAB_EMAIL!)}`;
    await page.goto(url);
    await expect(page).toHaveURL(/\/signin\?returnTo=/);
    await signIn(page, COLLAB_EMAIL!, COLLAB_PASSWORD!);
    const accepted = await page.request.post(`/api/bff/family/api/access/invitations/${encodeURIComponent(String(invitation!.id))}/accept`, { data: { token } });
    expect(accepted.status()).toBe(201);
    await page.goto(url);
    await expect(page.getByTestId("invite-accepted")).toBeVisible();
  });

  test("wrong recipient cannot accept the collaboration invitation", async ({ collaborationInvite, redactedPage: page, browser }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const learnerId = resolvedId("learner.alpha", "learnerId")!;
    const before = await parentAccessState(browser, learnerId);
    await signIn(page, PARENT_EMAIL!, PARENT_PASSWORD!);
    const parentMe = (await (await page.request.get("/api/bff/identity/api/users/me")).json()) as { id?: string; userId?: string };
    const parentId = parentMe.id ?? parentMe.userId;
    await page.goto(`/accept-invite?token=${encodeURIComponent(collaborationInvite.token())}&email=${encodeURIComponent(COLLAB_EMAIL!)}`);
    await expect(page.getByTestId("invite-wrong-account")).toBeVisible();
    await expect(page.getByTestId("invite-accept-cta")).toBeDisabled();
    const after = await parentAccessState(browser, learnerId);
    expect(after.grants.filter((row) => row.status === "ACCEPTED" && row.userId === parentId)).toHaveLength(
      before.grants.filter((row) => row.status === "ACCEPTED" && row.userId === parentId).length,
    );
  });

  test("interrupted sign-in does not consume the invitation", async ({ collaborationInvite, redactedPage: page, browser }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const url = `/accept-invite?token=${encodeURIComponent(collaborationInvite.token())}&email=${encodeURIComponent(COLLAB_EMAIL!)}`;
    const interrupted = await browser.newContext();
    const first = await interrupted.newPage();
    await first.goto(url);
    await expect(first).toHaveURL(/\/signin\?returnTo=/);
    await interrupted.close();
    await page.goto(url);
    await expect(page).toHaveURL(/\/signin\?returnTo=/);
    await signInAndReturn(page, url);
    await expect(page.getByTestId("invite-preview")).toBeVisible();
  });

  test("revoked invitations cannot be accepted", async ({ collaborationInvite, redactedPage: page }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const url = `/accept-invite?token=${encodeURIComponent(collaborationInvite.token())}&email=${encodeURIComponent(COLLAB_EMAIL!)}`;
    await collaborationInvite.revoke();
    await page.goto(url);
    await expect(page).toHaveURL(/\/signin\?returnTo=/);
    await signInAndReturn(page, url);
    await expect(page.getByTestId(/invite-unavailable-(revoked|consumed)/)).toBeVisible();
  });

  test("malformed collaboration tokens fail closed", async ({ redactedPage: page }) => {
    await page.goto("/accept-invite?token=malformed-collaboration-token");
    await expect(page.getByTestId(/invite-unavailable-(invalid|unknown|consumed)/)).toBeVisible();
  });
});
