import { expect, type Browser, type Page } from "@playwright/test";
import { resolvedId } from "../../utils/fixture-manifest";
import { test } from "../../utils/invitation-fixtures";

const BASE = process.env.E2E_BASE_URL;
const MANIFEST = process.env.JOURNEY_FIXTURE_MANIFEST;
const FIXTURE_AUTH = process.env.FIXTURE_AUTH_TOKEN;
const PARENT_EMAIL = process.env.E2E_STAGING_PARENT_EMAIL;
const PARENT_PASSWORD = process.env.E2E_STAGING_PARENT_PASSWORD;
// Canonical (trimmed, lowercased) — family-svc stores recipientEmail that way
// and the fixture controller mints the invitation with the same form, so the
// rows this spec selects by address compare exactly.
const COLLAB_EMAIL = (process.env.E2E_STAGING_COLLAB_EMAIL ?? (() => {
  const parent = PARENT_EMAIL ?? "";
  const at = parent.indexOf("@");
  return at < 0 ? `${parent}+e2e-collab` : `${parent.slice(0, at)}+e2e-collab@${parent.slice(at + 1)}`;
})()).trim().toLowerCase();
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

/**
 * A recognised collaboration link visited signed-out is gated behind sign-in
 * (`/signin?returnTo=…`). Asserted WITHOUT `toHaveURL`: its failure message
 * prints the actual URL, and here that URL carries the invitation token. The
 * comparison happens in the test process and the message names only the path.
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

type InvitationPosture = "v1" | "v2";

/** The invitation card's heading under account entry v2 (AccessInvitation, en auth.invite.title). */
const V2_INVITATION_HEADING = "You're invited";

function exactAddress(email: string): RegExp {
  return new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
}

function acceptPath(invitationId: unknown): string {
  return `/api/bff/family/api/access/invitations/${encodeURIComponent(String(invitationId))}/accept`;
}

/**
 * The account entry v2 invitation card for a live collaboration invitation
 * (AccessInvitation): it names the invited address and offers only a
 * verified sign-in ("Sign in", "Set up sign-in"). With no Clerk session it
 * has no accept button, and a password session from /signin/legacy is not a
 * Clerk session. The card renders only when identity-svc's invitation
 * context answers 200, which it does only for a PENDING invitation that has
 * not expired (an accepted, revoked or expired one answers 410).
 */
async function expectV2InvitationCard(page: Page) {
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: V2_INVITATION_HEADING })).toBeVisible({ timeout: 30_000 });
  // The card prints the address in its one <bdi>; select by structure, assert the text.
  await expect(main.locator("p > bdi"), "the v2 invitation card names the invited address").toHaveText([
    exactAddress(COLLAB_EMAIL),
  ]);
  await expect(main.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(main.getByRole("button", { name: "Set up sign-in", exact: true })).toBeVisible();
  await expect(
    main.getByRole("button", { name: "Accept invitation", exact: true }),
    "without a verified (Clerk) sign-in the v2 card offers no accept",
  ).toHaveCount(0);
}

/**
 * A closed invitation under account entry v2: identity-svc's context answers
 * 410 for any invitation that is no longer PENDING, and the card shows the
 * unavailable screen with no invitation and no way to accept.
 */
async function expectV2InvitationClosed(page: Page) {
  await expect(page.getByTestId("invite-unavailable-expired"), "a closed invitation shows the unavailable screen").toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByRole("heading", { name: V2_INVITATION_HEADING })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Accept invitation", exact: true })).toHaveCount(0);
}

/**
 * Open the collaboration link and report which posture served it. v1 gates
 * a recognised collaboration link behind sign-in (`/signin?returnTo=…`) when
 * the visitor is signed out, and renders `v1SignedInMarker` when they are
 * signed in. Account entry v2 (AIVO_AUTH_ENTRY_V2) sends the link to the
 * invitation card, signed in or not. `closed` expects the v2 unavailable
 * screen in place of the card. Never `toHaveURL`: the URL carries the token.
 */
async function openCollaborationInvite(
  page: Page,
  url: string,
  options: { v1SignedInMarker?: string; closed?: boolean } = {},
): Promise<InvitationPosture> {
  await page.goto(url);
  const v2 = options.closed
    ? page.getByTestId("invite-unavailable-expired")
    : page.getByRole("main").getByRole("heading", { name: V2_INVITATION_HEADING });
  const v1 = options.v1SignedInMarker ? page.getByTestId(options.v1SignedInMarker) : null;
  // Widened on purpose: the poll callback assigns it, which narrowing cannot see.
  let posture = "pending" as InvitationPosture | "pending";
  await expect
    .poll(
      async () => {
        const at = new URL(page.url());
        if (v1 ? await v1.isVisible() : at.pathname === "/signin" && at.searchParams.has("returnTo")) {
          posture = "v1";
        } else if (await v2.isVisible()) {
          posture = "v2";
        }
        return posture;
      },
      {
        message:
          "the collaboration link must reach its v1 screen or the account entry v2 invitation card (token-bearing URL withheld)",
        timeout: 30_000,
      },
    )
    .not.toBe("pending");
  if (posture === "v2") {
    if (options.closed) await expectV2InvitationClosed(page);
    else await expectV2InvitationCard(page);
  }
  return posture as InvitationPosture;
}

function caregiverGrants(rows: Array<Record<string, unknown>>) {
  return rows.filter((row) => row.status === "ACCEPTED" && String(row.relationship).toLowerCase() === "caregiver");
}

/**
 * The ONE grant this lease's acceptance produced, resolved through the
 * invitation's own `grantId` — never "any accepted caregiver grant on the
 * learner", which another fixture identity (caregiver.primary, converged by
 * the mobile lane as the same parent) may legitimately hold.
 */
function grantOfInvitation(state: { invitations: Array<Record<string, unknown>>; grants: Array<Record<string, unknown>> }, invitationId: string) {
  const invitation = state.invitations.find((row) => row.id === invitationId);
  expect(invitation?.status, "the leased invitation must read ACCEPTED").toBe("ACCEPTED");
  expect(invitation?.grantId, "an accepted invitation must record the grant it produced").toBeTruthy();
  const grant = state.grants.find((row) => row.id === invitation!.grantId);
  expect(grant, "the invitation's grant must be readable by the parent").toBeTruthy();
  expect(grant!.status).toBe("ACCEPTED");
  expect(String(grant!.relationship).toLowerCase()).toBe("caregiver");
  // Exactly one active caregiver grant for THIS holder on the learner.
  expect(caregiverGrants(state.grants).filter((row) => row.userId === grant!.userId)).toHaveLength(1);
  return grant!;
}

/**
 * The learner the collaboration lease is minted on. The fixture controller
 * gives invitation leases their own dedicated learner (`learner.collaboration`,
 * required-state.yaml), never learner.alpha, whose persistent caregiver seat
 * the mobile lane holds, so every invitation and grant read here is on it.
 */
function collaborationLearnerId(): string {
  return resolvedId("learner.collaboration", "learnerId")!;
}

/**
 * The parent's view of learner access, read through an ALREADY signed-in
 * page. Every password sign-in spends identity-svc's per-account cooldown
 * (10 per 10 minutes, shared with the fixture controller's own sign-in), so
 * a test signs the parent in ONCE and reads before/after through that one
 * session — never a fresh context per read (Deploy — Staging #1071).
 */
async function accessState(parent: Page, learnerId: string) {
  const [invitationResponse, grantResponse] = await Promise.all([
    parent.request.get(`/api/bff/family/api/access/learner/${learnerId}/invitations`),
    parent.request.get(`/api/bff/family/api/access/learner/${learnerId}/grants`),
  ]);
  expect(invitationResponse.ok()).toBeTruthy();
  expect(grantResponse.ok()).toBeTruthy();
  return {
    invitations: (await invitationResponse.json()).invitations as Array<Record<string, unknown>>,
    grants: (await grantResponse.json()).grants as Array<Record<string, unknown>>,
  };
}

/** One parent session for the whole test, in its own context (the main page is the invitee's). */
async function withParent<T>(browser: Browser, fn: (parent: Page) => Promise<T>): Promise<T> {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await signIn(page, PARENT_EMAIL!, PARENT_PASSWORD!);
    return await fn(page);
  } finally {
    await context.close();
  }
}

// Every journey in this file navigates to token-bearing URLs. A Playwright
// trace records those URLs (and request bodies) verbatim and cannot be
// redacted after the fact, so tracing is off for this flow; the redactedPage
// fixture keeps targeted, token-scrubbed page/console diagnostics on every
// step. File-level on purpose: `trace` forces a new worker, and Playwright
// refuses to load a spec that sets it inside a describe group (Deploy —
// Staging #927: the whole fixture project collected ZERO tests).
test.use({ trace: "off" });

test.describe("collaboration invitation acceptance", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
  requireOrSkip(!MANIFEST, "the journey fixture manifest", "JOURNEY_FIXTURE_MANIFEST");
  requireOrSkip(!FIXTURE_AUTH, "fixture controller credentials", "FIXTURE_AUTH_TOKEN");
  requireOrSkip(!PARENT_EMAIL || !PARENT_PASSWORD, "staging parent credentials", "E2E_STAGING_PARENT_EMAIL/_PASSWORD");
  requireOrSkip(!COLLAB_EMAIL || !COLLAB_PASSWORD, "collaboration recipient credentials", "E2E_STAGING_COLLAB_EMAIL/_PASSWORD");

  test("accepts once, reads the learner grant, and rejects an ID-based replay", async ({ collaborationInvite, redactedPage: page, browser }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const learnerId = collaborationLearnerId();
    await withParent(browser, async (parent) => {
      const before = await accessState(parent, learnerId);
      const invitation = before.invitations.find((row) => row.status === "PENDING" && row.recipientEmail === COLLAB_EMAIL);
      expect(invitation?.id).toBeTruthy();
      const token = collaborationInvite.token();
      const url = `/accept-invite?token=${encodeURIComponent(token)}&email=${encodeURIComponent(COLLAB_EMAIL!)}`;
      if ((await openCollaborationInvite(page, url)) === "v2") {
        // Account entry v2: the link opens the invitation card, signed in or
        // not. A password session is not a verified (Clerk) sign-in, so after
        // it the card still offers only sign-in. The recipient accepts through
        // family-svc, which binds the acceptance to the emailed token and the
        // caller's verified address.
        await signInAndReturn(page, url);
        await expectV2InvitationCard(page);
        const accepted = await page.request.post(acceptPath(invitation!.id), { data: { token } });
        expect(accepted.status(), "the invited recipient's first acceptance must create the grant").toBe(201);
      } else {
        await signInAndReturn(page, url);
        await expect(page.getByTestId("invite-preview")).toBeVisible();
        await expect(page.getByTestId("invite-accept-cta")).toBeEnabled();
        await page.getByTestId("invite-accept-cta").click();
        await expect(page.getByTestId("invite-accepted")).toBeVisible();
      }
      const after = await accessState(parent, learnerId);
      // Scoped to THIS lease's invitation and the grant it produced, not to
      // every accepted caregiver grant on the learner.
      const grant = grantOfInvitation(after, String(invitation!.id));
      const replay = await page.request.post(acceptPath(invitation!.id), { data: { token } });
      expect(replay.status()).toBe(409);
      const final = await accessState(parent, learnerId);
      expect(caregiverGrants(final.grants).filter((row) => row.userId === grant.userId)).toHaveLength(1);
    });
  });

  test("a lost success response resolves to the accepted state", async ({ collaborationInvite, redactedPage: page, browser }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const learnerId = collaborationLearnerId();
    await withParent(browser, async (parent) => {
      const state = await accessState(parent, learnerId);
      const invitation = state.invitations.find((row) => row.status === "PENDING" && row.recipientEmail === COLLAB_EMAIL);
      expect(invitation?.id).toBeTruthy();
      const token = collaborationInvite.token();
      const url = `/accept-invite?token=${encodeURIComponent(token)}&email=${encodeURIComponent(COLLAB_EMAIL!)}`;
      const posture = await openCollaborationInvite(page, url);
      await signIn(page, COLLAB_EMAIL!, COLLAB_PASSWORD!);
      const accepted = await page.request.post(acceptPath(invitation!.id), { data: { token } });
      expect(accepted.status()).toBe(201);
      const acceptedBody = (await accepted.json()) as { grantId?: string; invitationId?: string };
      expect(acceptedBody.invitationId).toBe(String(invitation!.id));
      // The 201 is "lost": reopening the link must resolve THIS invitation's
      // accepted state from the server — no second acceptance, no replay.
      if (posture === "v2") {
        // Account entry v2 reads the invitation closed (identity-svc context
        // 410) and shows no invitation and no accept.
        expect(await openCollaborationInvite(page, url, { closed: true })).toBe("v2");
      } else {
        await page.goto(url);
        await expect(page.getByTestId("invite-accepted")).toBeVisible();
        await expect(page.getByTestId("invite-accept-cta")).toHaveCount(0);
      }
      const after = await accessState(parent, learnerId);
      const grant = grantOfInvitation(after, String(invitation!.id));
      expect(grant.id, "the server must hold the grant the lost 201 created").toBe(acceptedBody.grantId);
      const replay = await page.request.post(acceptPath(invitation!.id), { data: { token } });
      expect(replay.status()).toBe(409);
    });
  });

  test("wrong recipient cannot accept the collaboration invitation", async ({ collaborationInvite, redactedPage: page }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const learnerId = collaborationLearnerId();
    // The main page IS the parent here (the wrong recipient), so it reads the
    // access state itself: one sign-in for the whole journey.
    await signIn(page, PARENT_EMAIL!, PARENT_PASSWORD!);
    const before = await accessState(page, learnerId);
    const parentMe = (await (await page.request.get("/api/bff/identity/api/users/me")).json()) as { id?: string; userId?: string };
    const parentId = parentMe.id ?? parentMe.userId;
    const token = collaborationInvite.token();
    const url = `/accept-invite?token=${encodeURIComponent(token)}&email=${encodeURIComponent(COLLAB_EMAIL!)}`;
    if ((await openCollaborationInvite(page, url, { v1SignedInMarker: "invite-wrong-account" })) === "v2") {
      // Account entry v2: the card names the invited address and offers no
      // accept to this session. family-svc, the acceptance gate, refuses the
      // token for an account whose address is not the invited one.
      const invitation = before.invitations.find((row) => row.status === "PENDING" && row.recipientEmail === COLLAB_EMAIL);
      expect(invitation?.id, "the leased invitation must be PENDING").toBeTruthy();
      const attempt = await page.request.post(acceptPath(invitation!.id), { data: { token } });
      expect(attempt.status(), "family-svc must refuse the invitation to a different account").toBe(403);
      const still = (await accessState(page, learnerId)).invitations.find((row) => row.id === invitation!.id);
      expect(still?.status, "a refused acceptance must leave the invitation PENDING").toBe("PENDING");
    } else {
      await expect(page.getByTestId("invite-accept-cta")).toBeDisabled();
    }
    const after = await accessState(page, learnerId);
    expect(after.grants.filter((row) => row.status === "ACCEPTED" && row.userId === parentId)).toHaveLength(
      before.grants.filter((row) => row.status === "ACCEPTED" && row.userId === parentId).length,
    );
  });

  test("interrupted sign-in does not consume the invitation", async ({ collaborationInvite, redactedPage: page, browser }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const url = `/accept-invite?token=${encodeURIComponent(collaborationInvite.token())}&email=${encodeURIComponent(COLLAB_EMAIL!)}`;
    const interrupted = await browser.newContext();
    const first = await interrupted.newPage();
    const posture = await openCollaborationInvite(first, url);
    await interrupted.close();
    expect(await openCollaborationInvite(page, url), "the reopened link must be served the same way").toBe(posture);
    await signInAndReturn(page, url);
    if (posture === "v2") {
      // The card renders only for a PENDING invitation that has not expired
      // (identity-svc's context answers 410 otherwise), so the abandoned
      // visit consumed nothing.
      await expectV2InvitationCard(page);
    } else {
      await expect(page.getByTestId("invite-preview")).toBeVisible();
      await expect(page.getByTestId("invite-accept-cta")).toBeEnabled();
    }
  });

  test("revoked invitations cannot be accepted", async ({ collaborationInvite, redactedPage: page, browser }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const learnerId = collaborationLearnerId();
    const token = collaborationInvite.token();
    const url = `/accept-invite?token=${encodeURIComponent(token)}&email=${encodeURIComponent(COLLAB_EMAIL!)}`;
    await withParent(browser, async (parent) => {
      const before = await accessState(parent, learnerId);
      const invitation = before.invitations.find((row) => row.status === "PENDING" && row.recipientEmail === COLLAB_EMAIL);
      expect(invitation?.id, "the leased invitation must be PENDING before it is revoked").toBeTruthy();

      await collaborationInvite.revoke();

      // Invariant under test: a revoked invitation cannot be accepted and creates
      // no permission. Two deterministic surfaces, asserted separately.
      // (1) Signed out. v1: a recognised collaboration link reveals NOTHING
      //     about its state; it is gated behind sign-in exactly like a live
      //     one. Account entry v2: the link opens the invitation card, which
      //     shows the one unavailable screen identity-svc's context gives every
      //     invitation that is no longer PENDING (accepted, revoked or expired
      //     alike), with no invitation and no way to accept.
      const posture = await openCollaborationInvite(page, url, { closed: true });
      // (2) The authenticated intended recipient. v1: the specific revoked
      //     state. v2: the same closed card. Neither offers an accept.
      await signInAndReturn(page, url);
      if (posture === "v2") {
        await expectV2InvitationClosed(page);
      } else {
        await expect(page.getByTestId("invite-unavailable-revoked")).toBeVisible();
        await expect(page.getByTestId("invite-accept-cta")).toHaveCount(0);
      }
      // The real acceptance endpoint refuses it too — the UI is not the only gate.
      const attempt = await page.request.post(acceptPath(invitation!.id), { data: { token } });
      expect(attempt.status()).toBe(409);
      // No new grant, no unauthorized status side effect.
      const after = await accessState(parent, learnerId);
      const revoked = after.invitations.find((row) => row.id === invitation!.id);
      expect(revoked?.status).toBe("CANCELLED");
      expect(revoked, "a revoked invitation must never record a grant").toHaveProperty("grantId", null);
      expect(caregiverGrants(after.grants)).toHaveLength(caregiverGrants(before.grants).length);
    });
  });

  test("malformed collaboration tokens fail closed", async ({ redactedPage: page }) => {
    // A token identity-svc does not know may still be a private family offer,
    // which only its signed-in recipient can read. So the page shows a
    // signed-out visitor neither an invitation nor a verdict on the token: it
    // asks for sign-in and checks the token for that account
    // (apps/web/src/app/accept-invite/page.tsx, `review=recipient`). This
    // journey still expected the unavailable screen before sign-in; it had not
    // run on staging while the fixture lane was blocked (Deploy — Staging #1265).
    const url = "/accept-invite?token=malformed-collaboration-token";
    await page.goto(url);
    await expectSignInRedirect(page);
    await signInAndReturn(page, url);
    await expect(page.getByTestId(/invite-unavailable-(invalid|unknown|consumed)/)).toBeVisible();
    await expect(page.getByTestId("invite-accept-cta")).toHaveCount(0);
  });
});
