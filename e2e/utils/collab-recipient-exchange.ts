/**
 * The pure half of collab-recipient.ts: the recipient shape and the
 * classification of the acceptance exchange. No browser and no manifest, so
 * the unit test beside it runs without Playwright.
 */
import type { ClerkStateResult, ExchangeCapture } from "./clerk-journey.ts";
import { AcceptInviteRefusalError } from "./accept-invite-diagnosis.ts";

export const COLLABORATION_INVITE_ALIAS = "invite.collaboration_existing_account";

export interface CollaborationRecipient {
  /** The invited address, as the controller converged it. Never derive it in a spec. */
  email: string;
  /** The existing AIVO account the acceptance must resolve to; null when the controller did not converge a Clerk test recipient. */
  userId: string | null;
  /** True only when the controller verified a Clerk test address whose tenant accepts a Clerk sign-in. */
  clerkTestAddress: boolean;
}

export type CollaborationRecipientRefusalCode =
  | "collab-recipient-tenant-refuses-clerk"
  | "collab-recipient-not-linked"
  | "collab-recipient-linked-to-another-account";

export class CollaborationRecipientRefusal extends Error {
  readonly code: CollaborationRecipientRefusalCode;
  constructor(code: CollaborationRecipientRefusalCode, detail: string) {
    super(`${code}: ${detail}`);
    this.name = "CollaborationRecipientRefusal";
    this.code = code;
  }
}

/** Map a 409 identity_review from POST /api/auth/clerk/accept-invite to the named recipient refusal. */
export function mapAcceptInviteError(error: unknown): unknown {
  if (error instanceof AcceptInviteRefusalError && error.kind === "identity_review") {
    return new CollaborationRecipientRefusal(
      "collab-recipient-not-linked",
      `POST /api/auth/clerk/accept-invite answered ${error.status} ${error.errorCode ?? "identity_review"} instead of accepting for the existing account`,
    );
  }
  return error;
}

/**
 * Verify through clerk-state that the seeded identity link points at the
 * converged recipient account with role CAREGIVER (never a shadow account).
 */
/**
 * Before the fixture writes an identity link: the invited email must belong to
 * exactly one active account, the converged recipient, as a CAREGIVER. The
 * identity_link seed creates a family for an email it cannot find, so writing
 * first and checking afterwards would leave a shadow account and an active link
 * in staging when the lookup misses.
 */
export function assertCollaborationRecipientExists(
  recipient: CollaborationRecipient,
  state: ClerkStateResult,
): void {
  const activeHolders = (state.usersByEmail ?? []).filter((user) => !user.deactivated);
  const holder = activeHolders[0];
  if (!recipient.userId || activeHolders.length !== 1 || holder?.userId !== recipient.userId || holder.role !== "CAREGIVER") {
    throw new CollaborationRecipientRefusal(
      "collab-recipient-not-linked",
      `before linking, clerk-state must show exactly one active CAREGIVER account for the invited email, the converged recipient; it shows ${activeHolders.length} active holder(s)`,
    );
  }
}

export function assertLinkedCollaborationRecipient(
  recipient: CollaborationRecipient,
  state: ClerkStateResult,
): void {
  if (!recipient.userId) {
    throw new CollaborationRecipientRefusal(
      "collab-recipient-not-linked",
      "the manifest carries no converged recipient account id to verify the identity link against",
    );
  }
  const activeLinks = (state.links ?? []).filter((link) => link.status === "active");
  if (activeLinks.length === 0) {
    throw new CollaborationRecipientRefusal(
      "collab-recipient-not-linked",
      "clerk-state shows no active identity link for the signed-in Clerk subject after linking",
    );
  }
  if (!activeLinks.every((link) => link.userId === recipient.userId)) {
    throw new CollaborationRecipientRefusal(
      "collab-recipient-linked-to-another-account",
      "clerk-state shows an active identity link pointing to a different account than the converged recipient",
    );
  }
  const activeHolders = (state.usersByEmail ?? []).filter((user) => !user.deactivated);
  const matched = activeHolders.find((user) => user.userId === recipient.userId);
  if (!matched || activeHolders.length !== 1) {
    throw new CollaborationRecipientRefusal(
      "collab-recipient-linked-to-another-account",
      `clerk-state shows ${activeHolders.length} active account(s) for the invited address instead of the single converged recipient`,
    );
  }
  if (matched.role !== "CAREGIVER") {
    throw new CollaborationRecipientRefusal(
      "collab-recipient-linked-to-another-account",
      `clerk-state shows role ${matched.role} for the linked recipient instead of CAREGIVER`,
    );
  }
}

/** Classify the exchange the acceptance produced. Exported for the unit test. */
export function assertRecipientExchange(recipient: CollaborationRecipient, exchange: ExchangeCapture): void {
  const error = typeof exchange.body?.error === "string" ? exchange.body.error : "no error code";
  if (exchange.status !== 200) {
    if (error === "tenant_legacy_only") {
      throw new CollaborationRecipientRefusal(
        "collab-recipient-tenant-refuses-clerk",
        `the exchange answered ${exchange.status} ${error}; the recipient's tenant does not accept a Clerk sign-in, although the controller read its door as accepting`,
      );
    }
    throw new CollaborationRecipientRefusal(
      "collab-recipient-not-linked",
      `the first verified sign-in as the invited address answered ${exchange.status} ${error} instead of resolving to the existing account`,
    );
  }
  const resolved = exchange.body?.user?.id ?? null;
  if (!resolved || resolved !== recipient.userId) {
    throw new CollaborationRecipientRefusal(
      "collab-recipient-linked-to-another-account",
      `the exchange resolved to ${resolved ? "a different account" : "no account"} than the existing account the controller converged; the invitation would be accepted by the wrong identity`,
    );
  }
}
