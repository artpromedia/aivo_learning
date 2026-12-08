/**
 * The pure half of collab-recipient.ts: the recipient shape and the
 * classification of the acceptance exchange. No browser and no manifest, so
 * the unit test beside it runs without Playwright.
 */
import type { ExchangeCapture } from "./clerk-journey.ts";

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
