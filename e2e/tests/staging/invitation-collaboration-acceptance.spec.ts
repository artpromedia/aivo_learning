import { expect, type Browser, type Page } from "@playwright/test";
import { ACCESS_ENTRY_EMAIL_INPUT } from "../../utils/clerk-journey";
import {
  COLLABORATION_INVITE_ALIAS,
  acceptCollaborationAsRecipient,
  canProveVerifiedAcceptance,
  collaborationRecipient,
  type CollaborationRecipient,
} from "../../utils/collab-recipient";
import { resolvedId } from "../../utils/fixture-manifest";
import { test } from "../../utils/invitation-fixtures";
import { CONTROLLER_TIMEOUT_MS } from "../../utils/invitation-lease";
import {
  INVITE_UNAVAILABLE,
  V2_INVITATION_HEADING,
  V2_ACCEPT_CONTROL,
  V2_SIGN_IN_CONTROL,
  deadInvitationDisclosureProblems,
  expectV2InvitationCard,
  invitationPosture,
  isSignInRedirect,
  liveCardDisclosureProblems,
  type DisclosureFacts,
  type InvitationPosture,
} from "../../utils/invitation-posture";
import { OTP_JOURNEY_TEST_TIMEOUT_MS } from "../../utils/otp-budget";

const BASE = process.env.E2E_BASE_URL;
const MANIFEST = process.env.JOURNEY_FIXTURE_MANIFEST;
const FIXTURE_AUTH = process.env.FIXTURE_AUTH_TOKEN;
const PARENT_EMAIL = process.env.E2E_STAGING_PARENT_EMAIL;
const PARENT_PASSWORD = process.env.E2E_STAGING_PARENT_PASSWORD;
/**
 * The recipient the fixture controller converged, read from the manifest and
 * never derived here: with the Clerk test recipient (decision D3) the address
 * is `<parent>+e2e-collab+clerk_test@<domain>`, and a derived address would
 * look for the wrong invitation. Canonical (trimmed, lowercased) — family-svc
 * stores recipientEmail that way, so the rows this spec selects by address
 * compare exactly.
 */
function recipient(): CollaborationRecipient {
  const converged = collaborationRecipient();
  if (!converged) {
    throw new Error(`fixture alias "${COLLABORATION_INVITE_ALIAS}" publishes no recipientEmail; this spec does not derive one`);
  }
  return { ...converged, email: converged.email.trim().toLowerCase() };
}
const collabEmail = () => recipient().email;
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
  await signIn(page, collabEmail(), COLLAB_PASSWORD!);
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
    .poll(() => isSignInRedirect(page), {
      message: "expected a redirect to /signin with a returnTo (token-bearing URL withheld)",
    })
    .toBe(true);
}

function inviteUrl(token: string): string {
  return `/accept-invite?token=${encodeURIComponent(token)}&email=${encodeURIComponent(collabEmail())}`;
}

/**
 * Which posture served a signed-out visitor, read from the page: v1 gates a
 * recognised collaboration link behind `/signin?returnTo=…`; account entry
 * v2 opens the invitation card on /invite/<token> (`v2Marker` names another
 * v2 surface, such as the dead state).
 */
function signedOutPosture(page: Page, v2Marker?: ReturnType<Page["getByTestId"]>): Promise<InvitationPosture> {
  return invitationPosture(
    page,
    isSignInRedirect,
    "a signed-out collaboration link must open the sign-in gate (v1) or the invitation (v2)",
    { v2Marker },
  );
}

function pendingInvitationFor(state: { invitations: Array<Record<string, unknown>> }, address: string) {
  return state.invitations.find((row) => row.status === "PENDING" && row.recipientEmail === address);
}

const acceptControl = (page: Page) => page.getByRole("button", { name: V2_ACCEPT_CONTROL, exact: true });
const signInControl = (page: Page) => page.getByRole("button", { name: V2_SIGN_IN_CONTROL, exact: true });

/** The live v2 card seen signed out: names the invited address, offers sign-in, no password form, nothing to accept. */
async function expectSignedOutCard(page: Page, address: string) {
  await expectV2InvitationCard(page, address);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: V2_INVITATION_HEADING })).toBeVisible();
  await expect(main.getByRole("button", { name: "Set up sign-in", exact: true })).toBeVisible();
  await expect(signInControl(page), "the card offers a signed-out visitor sign-in").toBeVisible();
  await expect(acceptControl(page), "nothing can be accepted signed out").toHaveCount(0);
}

async function cardText(page: Page): Promise<string> {
  return page.locator("main").innerText();
}

/**
 * The facts decision D1 is checked against, read through the parent's own
 * session: the inviter is the parent, the role is the caregiver seat, and
 * the learner is learner.collaboration as the parent's roster names it.
 */
async function disclosureFacts(parent: Page, learnerId: string, address: string): Promise<DisclosureFacts> {
  const me = (await (await parent.request.get("/api/bff/identity/api/users/me")).json()) as { name?: string };
  const inviter = String(me.name ?? "").trim();
  expect(inviter, "the inviting parent must have a display name to check the card against").not.toBe("");
  const roster = await parent.request.get("/api/parent/learners");
  expect(roster.ok(), "the parent's learner roster must be readable").toBeTruthy();
  const rows = ((await roster.json()) as { data?: Array<{ id?: string; firstName?: string; lastName?: string }> }).data ?? [];
  const learner = rows.find((row) => row.id === learnerId);
  expect(learner, "learner.collaboration must be on the parent's roster").toBeTruthy();
  const fullName = [learner!.firstName, learner!.lastName].filter(Boolean).join(" ").trim();
  const learnerNames = [fullName, String(learner!.lastName ?? "").trim()].filter((name) => name.length >= 3);
  expect(learnerNames.length, "the learner must have a name to check the card against").toBeGreaterThan(0);
  return { address, inviter, role: "Caregiver", learnerId, learnerNames };
}

/**
 * The v2 acceptance is a Clerk test-mode email-code sign-in plus the
 * acceptance's exchange (otp-budget.ts). The lease's renew and cleanup keep
 * their own budget (INVITATION_TEST_TIMEOUT_MS) on top of it.
 */
function allowVerifiedSignInBudget() {
  test.setTimeout(Math.max(test.info().timeout, OTP_JOURNEY_TEST_TIMEOUT_MS + 2 * CONTROLLER_TIMEOUT_MS));
}

/**
 * Account entry v2 without a verified Clerk recipient, or without Clerk test
 * mode in this lane (canProveVerifiedAcceptance false): acceptance cannot be
 * proven here, so prove the door is closed and that nothing was consumed. The
 * card already showed no password form and nothing to accept; the acceptance
 * route refuses a visitor without a Clerk session.
 */
async function expectAcceptanceDoorClosed(
  page: Page,
  parent: Page,
  learnerId: string,
  before: Awaited<ReturnType<typeof accessState>>,
  invitationId: string,
  token: string,
) {
  const door = await page.request.post("/api/auth/clerk/accept-invite", { data: { token } });
  expect(door.status(), "account entry v2 accepts an invitation only through a verified Clerk sign-in").toBe(401);
  const after = await accessState(parent, learnerId);
  expect(after.invitations.find((row) => row.id === invitationId)?.status, "the refused acceptance consumed nothing").toBe("PENDING");
  expect(caregiverGrants(after.grants), "the refused acceptance granted nothing").toHaveLength(caregiverGrants(before.grants).length);
  test.info().annotations.push({
    type: "unproven",
    description: "acceptance through a verified sign-in is unproven in this run: no verified Clerk test recipient in the manifest, or no Clerk test mode in the lane",
  });
}

const familyAccept = (page: Page, invitationId: string, token: string) =>
  page.request.post(`/api/bff/family/api/access/invitations/${encodeURIComponent(invitationId)}/accept`, { data: { token } });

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
  requireOrSkip(!COLLAB_PASSWORD, "collaboration recipient credentials", "E2E_STAGING_COLLAB_PASSWORD");

  test("acceptance door closed under account entry v2 without a verified Clerk recipient, without consuming the invite; otherwise accepts once, reads the learner grant, and rejects an ID-based replay", async ({ collaborationInvite, redactedPage: page, browser }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const learnerId = collaborationLearnerId();
    await withParent(browser, async (parent) => {
      const before = await accessState(parent, learnerId);
      const token = collaborationInvite.token();
      const url = inviteUrl(token);
      await page.goto(url);
      if ((await signedOutPosture(page)) === "v2") {
        // Account entry v2: the card, then a verified sign-in as the invited
        // address through it, then the card's own acceptance.
        const converged = recipient();
        const address = converged.email;
        const invitation = pendingInvitationFor(before, address);
        expect(invitation?.id).toBeTruthy();
        await expectSignedOutCard(page, address);
        expect(
          liveCardDisclosureProblems(await cardText(page), await disclosureFacts(parent, learnerId, address)),
          "D1: signed out, the card shows the role, the inviter and the invited address, and no learner information",
        ).toEqual([]);
        if (!canProveVerifiedAcceptance(converged)) {
          await expectAcceptanceDoorClosed(page, parent, learnerId, before, String(invitation!.id), token);
          return;
        }
        allowVerifiedSignInBudget();
        // Throws a named CollaborationRecipientRefusal when the exchange does
        // not resolve to the converged account; never caught here.
        const exchange = await acceptCollaborationAsRecipient(page, converged);
        expect(exchange.status, "the acceptance's exchange must succeed").toBe(200);
        await page.waitForURL((u) => !u.pathname.startsWith("/invite"), { timeout: 30_000 });
        const after = await accessState(parent, learnerId);
        const grant = grantOfInvitation(after, String(invitation!.id));
        const replay = await familyAccept(page, String(invitation!.id), token);
        expect(replay.status(), "an ID-based replay of a consumed invitation is refused").toBe(409);
        const final = await accessState(parent, learnerId);
        expect(caregiverGrants(final.grants).filter((row) => row.userId === grant.userId)).toHaveLength(1);
        return;
      }
      const invitation = before.invitations.find((row) => row.status === "PENDING" && row.recipientEmail === collabEmail());
      expect(invitation?.id).toBeTruthy();
      await expectSignInRedirect(page);
      await signInAndReturn(page, url);
      await expect(page.getByTestId("invite-preview")).toBeVisible();
      await expect(page.getByTestId("invite-accept-cta")).toBeEnabled();
      await page.getByTestId("invite-accept-cta").click();
      await expect(page.getByTestId("invite-accepted")).toBeVisible();
      const after = await accessState(parent, learnerId);
      // Scoped to THIS lease's invitation and the grant it produced, not to
      // every accepted caregiver grant on the learner.
      const grant = grantOfInvitation(after, String(invitation!.id));
      const replay = await page.request.post(`/api/bff/family/api/access/invitations/${encodeURIComponent(String(invitation!.id))}/accept`, { data: { token } });
      expect(replay.status()).toBe(409);
      const final = await accessState(parent, learnerId);
      expect(caregiverGrants(final.grants).filter((row) => row.userId === grant.userId)).toHaveLength(1);
    });
  });

  test("acceptance door closed under account entry v2 without a verified Clerk recipient, without consuming the invite; otherwise a lost success response resolves to the accepted state", async ({ collaborationInvite, redactedPage: page, browser }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const learnerId = collaborationLearnerId();
    await withParent(browser, async (parent) => {
      const state = await accessState(parent, learnerId);
      const token = collaborationInvite.token();
      const url = inviteUrl(token);
      await page.goto(url);
      if ((await signedOutPosture(page)) === "v2") {
        const converged = recipient();
        const address = converged.email;
        const invitation = pendingInvitationFor(state, address);
        expect(invitation?.id).toBeTruthy();
        await expectSignedOutCard(page, address);
        if (!canProveVerifiedAcceptance(converged)) {
          await expectAcceptanceDoorClosed(page, parent, learnerId, state, String(invitation!.id), token);
          return;
        }
        allowVerifiedSignInBudget();
        const exchange = await acceptCollaborationAsRecipient(page, converged);
        expect(exchange.status, "the acceptance's exchange must succeed").toBe(200);
        await page.waitForURL((u) => !u.pathname.startsWith("/invite"), { timeout: 30_000 });
        const accepted = grantOfInvitation(await accessState(parent, learnerId), String(invitation!.id));
        // The success response is "lost": the client retries the same
        // acceptance with the same verified session. It must resolve to THIS
        // acceptance, never a second one.
        const retry = await page.request.post("/api/auth/clerk/accept-invite", { data: { token } });
        expect(retry.status(), "a retried acceptance resolves to the accepted state").toBe(200);
        const after = await accessState(parent, learnerId);
        const grant = grantOfInvitation(after, String(invitation!.id));
        expect(grant.id, "the retry must resolve to the grant the lost response created").toBe(accepted.id);
        // Reopened, a used invitation reads as every dead invitation does
        // (decision D1) and offers nothing to accept.
        await page.goto(url);
        await expect(page.getByTestId(INVITE_UNAVAILABLE), "a used invitation shows the unavailable state").toBeVisible();
        await expect(page.getByRole("heading", { name: V2_INVITATION_HEADING })).toHaveCount(0);
        await expect(acceptControl(page)).toHaveCount(0);
        const replay = await familyAccept(page, String(invitation!.id), token);
        expect(replay.status()).toBe(409);
        return;
      }
      const invitation = state.invitations.find((row) => row.status === "PENDING" && row.recipientEmail === collabEmail());
      expect(invitation?.id).toBeTruthy();
      await expectSignInRedirect(page);
      await signIn(page, collabEmail(), COLLAB_PASSWORD!);
      const accepted = await page.request.post(`/api/bff/family/api/access/invitations/${encodeURIComponent(String(invitation!.id))}/accept`, { data: { token } });
      expect(accepted.status()).toBe(201);
      const acceptedBody = (await accepted.json()) as { grantId?: string; invitationId?: string };
      expect(acceptedBody.invitationId).toBe(String(invitation!.id));
      // The 201 is "lost": reopening the link must resolve THIS invitation's
      // accepted state from the server — no second acceptance, no replay.
      await page.goto(url);
      await expect(page.getByTestId("invite-accepted")).toBeVisible();
      await expect(page.getByTestId("invite-accept-cta")).toHaveCount(0);
      const after = await accessState(parent, learnerId);
      const grant = grantOfInvitation(after, String(invitation!.id));
      expect(grant.id, "the recovered screen must describe the grant the lost 201 created").toBe(acceptedBody.grantId);
      const replay = await page.request.post(`/api/bff/family/api/access/invitations/${encodeURIComponent(String(invitation!.id))}/accept`, { data: { token } });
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
    await page.goto(inviteUrl(collaborationInvite.token()));
    const posture = await invitationPosture(
      page,
      page.getByTestId("invite-wrong-account"),
      "a collaboration link opened by the wrong account must show the wrong-account review (v1) or the invitation (v2)",
    );
    if (posture === "v2") {
      // The card names the invited address, not the parent's, and a legacy
      // session is not a verified sign-in as it: nothing to accept.
      await expectV2InvitationCard(page, collabEmail());
      await expect(acceptControl(page), "the wrong recipient is offered nothing to accept").toHaveCount(0);
    } else {
      await expect(page.getByTestId("invite-wrong-account")).toBeVisible();
      await expect(page.getByTestId("invite-accept-cta")).toBeDisabled();
    }
    const after = await accessState(page, learnerId);
    expect(after.grants.filter((row) => row.status === "ACCEPTED" && row.userId === parentId)).toHaveLength(
      before.grants.filter((row) => row.status === "ACCEPTED" && row.userId === parentId).length,
    );
  });

  test("interrupted sign-in does not consume the invitation", async ({ collaborationInvite, redactedPage: page, browser }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const url = inviteUrl(collaborationInvite.token());
    const interrupted = await browser.newContext();
    const first = await interrupted.newPage();
    await first.goto(url);
    if ((await signedOutPosture(first)) === "v2") {
      const address = collabEmail();
      await expectSignedOutCard(first, address);
      // Start the sign-in as the invited address, then abandon it.
      await signInControl(first).click();
      await expect(first.locator(ACCESS_ENTRY_EMAIL_INPUT), "the sign-in started for the invited address").toHaveValue(address);
      await interrupted.close();
      await page.goto(url);
      expect(await signedOutPosture(page), "the reopened link serves the same posture").toBe("v2");
      await expectSignedOutCard(page, address);
      await withParent(browser, async (parent) => {
        const state = await accessState(parent, collaborationLearnerId());
        expect(pendingInvitationFor(state, address)?.id, "the interrupted sign-in consumed nothing: the invitation is still PENDING").toBeTruthy();
      });
      return;
    }
    await expectSignInRedirect(first);
    await interrupted.close();
    await page.goto(url);
    await expectSignInRedirect(page);
    await signInAndReturn(page, url);
    await expect(page.getByTestId("invite-preview")).toBeVisible();
    await expect(page.getByTestId("invite-accept-cta")).toBeEnabled();
  });

  test("revoked invitations cannot be accepted", async ({ collaborationInvite, redactedPage: page, browser }) => {
    test.info().annotations.push({ type: "fixture", description: collaborationInvite.masked });
    const learnerId = collaborationLearnerId();
    const token = collaborationInvite.token();
    const url = inviteUrl(token);
    await withParent(browser, async (parent) => {
      const before = await accessState(parent, learnerId);
      const v1Invitation = pendingInvitationFor(before, collabEmail());
      const lease = collaborationInvite;

      await lease.revoke();

      // Invariant under test: a revoked invitation cannot be accepted and creates
      // no permission. Two deterministic surfaces, asserted separately:
      // (1) signed out, a recognised collaboration link reveals NOTHING about its
      //     state — it is gated behind sign-in exactly like a live one;
      await page.goto(url);
      const posture = await signedOutPosture(page, page.getByTestId(INVITE_UNAVAILABLE));
      // The posture is only readable once the link is opened, so the PENDING
      // check reads the `before` snapshot taken ahead of the revocation.
      const invitation = posture === "v2" ? pendingInvitationFor(before, collabEmail()) : v1Invitation;
      expect(invitation?.id, "the leased invitation must be PENDING before it is revoked").toBeTruthy();
      if (posture === "v2") {
        // Account entry v2: the dead state, identical for revoked, expired
        // and used invitations (decision D1), shows nothing about the
        // invitation and offers nothing for it.
        const address = collabEmail();
        await expect(page.getByTestId(INVITE_UNAVAILABLE), "a revoked invitation shows the unavailable state").toBeVisible();
        await expect(page.getByRole("heading", { name: V2_INVITATION_HEADING })).toHaveCount(0);
        await expect(acceptControl(page)).toHaveCount(0);
        await expect(signInControl(page), "a dead invitation offers no sign-in for itself").toHaveCount(0);
        await expect(page.locator('input[name="password"]')).toHaveCount(0);
        const { role: _role, ...facts } = await disclosureFacts(parent, learnerId, address);
        expect(
          deadInvitationDisclosureProblems(await cardText(page), facts),
          "D1: a dead invitation names neither the address, the inviter nor the learner",
        ).toEqual([]);
        // The real acceptance endpoint refuses it too. Its non-PENDING check
        // precedes any recipient check, so the parent's session reaches it.
        const attempt = await familyAccept(parent, String(invitation!.id), token);
        expect(attempt.status()).toBe(409);
      } else {
        await expectSignInRedirect(page);
        // (2) the authenticated intended recipient sees the specific revoked state
        //     and no acceptance affordance at all.
        await signInAndReturn(page, url);
        await expect(page.getByTestId("invite-unavailable-revoked")).toBeVisible();
        await expect(page.getByTestId("invite-accept-cta")).toHaveCount(0);
        // The real acceptance endpoint refuses it too — the UI is not the only gate.
        const attempt = await page.request.post(`/api/bff/family/api/access/invitations/${encodeURIComponent(String(invitation!.id))}/accept`, { data: { token } });
        expect(attempt.status()).toBe(409);
      }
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
