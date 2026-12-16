import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Which invitation surface a link served, read from what the page renders,
 * never from an environment variable or a presumed flag. v1 is the legacy
 * /accept-invite gate (a caller-named marker: a test id, or a sign-in
 * redirect). Account entry v2 (AIVO_AUTH_ENTRY_V2) sends every recognised
 * link to the invitation card (AccessInvitation, /invite/<token>).
 */
export type InvitationPosture = "v1" | "v2";

/**
 * The invitation card's heading under account entry v2: en auth.invite.title,
 * or, with the one-product design switched on, the invitation's kind
 * (AccessInvitationLabels en: family, school staff, district). Exact, whole
 * names only, so a card that shows none of them still fails to be found.
 */
export const V2_INVITATION_HEADING =
  /^(?:You're invited|Family invitation|School staff invitation|District invitation)$/;
/** The card prints the invited address in its one <bdi> (AccessInvitation). */
export const V2_INVITED_ADDRESS = "main p > bdi";
/** The card's accept control, rendered only to a signed-in Clerk session (en auth.access.acceptInvite). */
export const V2_ACCEPT_CONTROL = "Accept invitation";
/** The card's sign-in control for a signed-out visitor (en auth.password.cta). */
export const V2_SIGN_IN_CONTROL = "Sign in";
/** Every dead invitation renders InviteUnavailable (`invite-unavailable-<reason>`). */
export const INVITE_UNAVAILABLE = /^invite-unavailable-/;

export const POSTURE_TIMEOUT_MS = 30_000;
const POLL_MS = 250;

/** A v1 marker: a locator that renders only on the v1 surface, or a predicate over the page (a redirect). */
export type V1Marker = Locator | ((page: Page) => boolean);

export function exactAddress(email: string): RegExp {
  return new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
}

/**
 * The signed-out v1 gate for a recognised collaboration link: `/signin` with
 * a returnTo. Compared in the test process; the token-bearing URL is never
 * printed.
 */
export function isSignInRedirect(page: Page): boolean {
  const url = new URL(page.url());
  return url.pathname === "/signin" && url.searchParams.has("returnTo");
}

async function shows(page: Page, marker: V1Marker): Promise<boolean> {
  if (typeof marker === "function") return marker(page);
  return marker.isVisible().catch(() => false);
}

/**
 * Wait until the page renders either the v1 marker or the v2 marker (the
 * card heading unless the caller names another v2 surface, such as the dead
 * state) and report which. v1 is checked first on each poll, as the identity
 * spec always did. The failure names `what`, never the URL (it carries the
 * token).
 */
export async function invitationPosture(
  page: Page,
  v1: V1Marker,
  what: string,
  { v2Marker, timeout = POSTURE_TIMEOUT_MS }: { v2Marker?: Locator; timeout?: number } = {},
): Promise<InvitationPosture> {
  const v2 = v2Marker ?? page.getByRole("heading", { name: V2_INVITATION_HEADING });
  const deadline = Date.now() + timeout;
  for (;;) {
    if (await shows(page, v1)) return "v1";
    if (await v2.isVisible().catch(() => false)) return "v2";
    if (Date.now() >= deadline) {
      throw new Error(
        `${what}: neither the v1 invitation surface nor the v2 invitation surface ` +
          `rendered within ${timeout} ms (token-bearing URL withheld)`,
      );
    }
    await page.waitForTimeout(POLL_MS);
  }
}

/**
 * The live v2 card: it names the invited address and offers no password form.
 * Under v2 an invitation is accepted only by a verified sign-in as that
 * address (POST /api/auth/clerk/accept-invite).
 */
export async function expectV2InvitationCard(page: Page, recipientEmail: string): Promise<void> {
  // Select by structure and assert the text, never select by copy.
  await expect(page.locator(V2_INVITED_ADDRESS), "the v2 invitation card names the invited address").toHaveText([
    exactAddress(recipientEmail),
  ]);
  await expect(page.locator('input[name="password"]'), "v2 offers no password form for an invitation").toHaveCount(0);
}

/** What a signed-out holder of the link may and may not read (decision D1). */
export interface DisclosureFacts {
  address: string;
  inviter: string;
  role: string;
  learnerId: string;
  /** The learner's display names as the parent's roster reads them (full name, last name). */
  learnerNames: string[];
}

function contains(text: string, value: string): boolean {
  return value.trim().length > 0 && text.toLowerCase().includes(value.trim().toLowerCase());
}

/**
 * D1 for a LIVE card seen signed out: the role, the inviter and the invited
 * address are shown; no learner information is. Returns the violated
 * clauses by name, never the values (they are fixture PII).
 */
export function liveCardDisclosureProblems(text: string, facts: DisclosureFacts): string[] {
  const problems: string[] = [];
  if (!contains(text, facts.role)) problems.push("the role is not shown");
  if (!contains(text, facts.inviter)) problems.push("the inviter is not shown");
  // The required email contains the same "E2E" marker as the roster
  // surname. The card's one <bdi> was checked by expectV2InvitationCard.
  // Isolate only its exact line. An embedded or repeated address, and any
  // learner detail in the rest of the card, must still fail disclosure.
  const lines = text.split(/\r?\n/);
  const address = exactAddress(facts.address);
  const index = facts.address.trim() ? lines.findIndex((line) => address.test(line.trim())) : -1;
  if (index < 0) problems.push("the invited address is not shown");
  else lines.splice(index, 1);
  const otherText = lines.join("\n");
  if (index >= 0 && contains(otherText, facts.address)) problems.push("the invited address is shown more than once");
  if (contains(text, facts.learnerId)) problems.push("the learner id is shown before sign-in");
  if (facts.learnerNames.some((name) => contains(otherText, name))) problems.push("the learner name is shown before sign-in");
  return problems;
}

/**
 * D1 for a DEAD invitation (revoked, expired or used), seen signed out: it
 * shows the unavailable state only, so neither the address, the inviter nor
 * any learner detail is readable.
 */
export function deadInvitationDisclosureProblems(text: string, facts: Omit<DisclosureFacts, "role">): string[] {
  const problems: string[] = [];
  if (contains(text, facts.address)) problems.push("the invited address is shown");
  if (contains(text, facts.inviter)) problems.push("the inviter is shown");
  if (contains(text, facts.learnerId)) problems.push("the learner id is shown");
  if (facts.learnerNames.some((name) => contains(text, name))) problems.push("the learner name is shown");
  return problems;
}
