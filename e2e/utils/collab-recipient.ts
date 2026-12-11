/**
 * The collaboration invitation's recipient under account entry v2
 * (Deploy — Staging #1282, decision D3).
 *
 * Under v2 a collaboration invitation is accepted only by a verified sign-in
 * as the invited address. The staging fixture controller therefore converges
 * a recipient that Clerk test mode can verify, and publishes it in the
 * `invite.collaboration_existing_account` manifest entry: the address, the
 * existing account's id, and the door of the account's tenant. The controller
 * refuses by name when the account or the tenant door cannot support a Clerk
 * sign-in.
 *
 * One condition is observable only in the browser: whether the EXISTING
 * account at that address is the one the first Clerk exchange resolves to.
 * This helper drives the acceptance and refuses by name when it is not. It
 * never retries, never falls back to another sign-in, and never weakens the
 * assertion: an account that does not link is a finding, not a flake.
 */
import type { Page } from "@playwright/test";
import {
  CLERK_TEST_MODE,
  acceptInvitationWithClerkEmailCode,
  clerkState,
  clerkTokenClaims,
  seedCohort,
  type ExchangeCapture,
} from "./clerk-journey.ts";
import {
  COLLABORATION_INVITE_ALIAS,
  assertCollaborationRecipientExists,
  assertLinkedCollaborationRecipient,
  assertRecipientExchange,
  mapAcceptInviteError,
  type CollaborationRecipient,
} from "./collab-recipient-exchange.ts";

export {
  COLLABORATION_INVITE_ALIAS,
  CollaborationRecipientRefusal,
  assertLinkedCollaborationRecipient,
  assertRecipientExchange,
  mapAcceptInviteError,
  type CollaborationRecipient,
} from "./collab-recipient-exchange.ts";
import { resolvedId } from "./fixture-manifest.ts";


/** The recipient the controller converged, read from the manifest; null when the alias carries no recipient. */
export function collaborationRecipient(): CollaborationRecipient | null {
  const email = resolvedId(COLLABORATION_INVITE_ALIAS, "recipientEmail");
  if (!email) return null;
  return {
    email,
    userId: resolvedId(COLLABORATION_INVITE_ALIAS, "recipientUserId"),
    clerkTestAddress: resolvedId(COLLABORATION_INVITE_ALIAS, "recipientClerkTestAddress") === "true",
  };
}

/**
 * Whether this run can prove acceptance through a verified sign-in: the
 * controller converged a Clerk test recipient AND the lane has Clerk test
 * mode. When false, the journey proves the closed door instead (acceptance
 * then stays unproven in this lane, and the journey must say so).
 */
export function canProveVerifiedAcceptance(recipient: CollaborationRecipient | null): recipient is CollaborationRecipient {
  return Boolean(recipient?.clerkTestAddress && recipient.userId && CLERK_TEST_MODE);
}

/**
 * From the v2 invitation card, sign in as the invited address with Clerk test
 * mode, link the signed-in Clerk subject to the converged recipient account
 * (standing in for the release import), verify the link points at
 * recipient.userId with role CAREGIVER, and accept. Returns the exchange after
 * proving it resolved to the existing account. Call only when
 * canProveVerifiedAcceptance() is true.
 */
export async function acceptCollaborationAsRecipient(page: Page, recipient: CollaborationRecipient): Promise<ExchangeCapture> {
  if (!canProveVerifiedAcceptance(recipient)) {
    throw new Error(
      "acceptCollaborationAsRecipient: the manifest carries no verified Clerk test recipient or the lane has no Clerk test mode; " +
        "prove the closed door instead of calling this",
    );
  }
  let exchange: ExchangeCapture;
  try {
    exchange = await acceptInvitationWithClerkEmailCode(page, recipient.email, {
      beforeAccept: async (signedInPage) => {
        const claims = await clerkTokenClaims(signedInPage);
        // Check the target first: the seed would create a new family for an email it cannot find.
        assertCollaborationRecipientExists(recipient, await clerkState(signedInPage.request, { email: recipient.email }));
        await seedCohort(signedInPage.request, {
          kind: "identity_link",
          email: recipient.email,
          clerkUserId: claims.sub,
          issuer: claims.iss,
        });
        const state = await clerkState(signedInPage.request, {
          email: recipient.email,
          subject: claims.sub,
        });
        assertLinkedCollaborationRecipient(recipient, state);
      },
    });
  } catch (err) {
    throw mapAcceptInviteError(err);
  }
  assertRecipientExchange(recipient, exchange);
  return exchange;
}
