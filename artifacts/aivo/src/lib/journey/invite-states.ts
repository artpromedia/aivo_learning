/**
 * The fifteen contributor-invitation states (design_handoff_family_journey,
 * Station 2 board D "Invitation state matrix"; sources in
 * handoff/03-API-MAPPING.md "Invitations").
 *
 * Every state is derived from SERVER truth — family-svc `InviteStatus`, the
 * relationship status, the BFF's email-delivery overlay, and the canonical
 * assessment ladder — plus the two pre-send conditions the server answers on
 * the invite attempt itself (seat exhaustion, duplicate principal). Nothing
 * here is optimistic except `sending`, which exists precisely so an in-flight
 * invite is visible instead of silently absent, and which the next server read
 * replaces.
 *
 * Design rule encoded here: EVERY failure state names its recovery. A state
 * with no recovery action is a dead end, so `INVITE_RECOVERY` is exhaustive
 * over the union and unit-tested for non-emptiness on every failure state.
 *
 * PURE. Shared verbatim with apps/mobile through the `@/` alias.
 */
import type { JourneyStatus } from "./status-grammar";

export const INVITE_STATES = [
  "not_invited",
  "sending",
  "sent",
  "delivery_failed",
  "accepted",
  "accepted_not_started",
  "in_progress",
  "submitted_confirming",
  "complete",
  "declined",
  "expired",
  "revoked",
  "suspended",
  "seat_limit",
  "duplicate",
] as const;
export type InviteState = (typeof INVITE_STATES)[number];

/** Decorative glyph; the localized words beside it carry the meaning. */
export const INVITE_GLYPH: Record<InviteState, string> = {
  not_invited: "—",
  sending: "◌",
  sent: "◔",
  delivery_failed: "✕",
  accepted: "✓",
  accepted_not_started: "○",
  in_progress: "●",
  submitted_confirming: "◔",
  complete: "✓",
  declined: "—",
  expired: "◷",
  revoked: "⊘",
  suspended: "⊘",
  seat_limit: "◈",
  duplicate: "◈",
};

/** Which of the ten grammar states paints each invite chip. */
export const INVITE_STATUS: Record<InviteState, JourneyStatus> = {
  not_invited: "waiting",
  sending: "progress",
  sent: "waiting",
  delivery_failed: "failure",
  accepted: "complete",
  accepted_not_started: "waiting",
  in_progress: "progress",
  submitted_confirming: "waiting",
  complete: "complete",
  declined: "decision",
  expired: "expired",
  revoked: "blocked",
  suspended: "blocked",
  seat_limit: "decision",
  duplicate: "decision",
};

export type InviteAction =
  | "invite"
  | "resend"
  | "remind"
  | "edit_email"
  | "copy_link"
  | "fresh_invite"
  | "replace"
  | "revoke"
  | "waive"
  | "make_required"
  | "remove_requirement"
  | "free_seat"
  | "add_seats"
  | "change_role"
  | "use_another_email"
  | "contact_admin"
  | "view_summary";

/**
 * The recovery/next actions each state offers, most important first. The UI
 * renders the first as the primary button and the rest behind the row's ⋯
 * overflow (Station 1 pin 4). States that are simply progressing still list
 * something the family CAN do, so no card is ever inert.
 */
export const INVITE_RECOVERY: Record<InviteState, readonly InviteAction[]> = {
  not_invited: ["invite"],
  sending: [],
  sent: ["remind", "resend", "revoke", "replace"],
  delivery_failed: ["edit_email", "copy_link", "resend"],
  accepted: ["remind"],
  accepted_not_started: ["remind", "replace"],
  in_progress: ["remind"],
  submitted_confirming: [],
  complete: ["view_summary"],
  declined: ["waive", "replace", "resend"],
  expired: ["fresh_invite", "waive", "replace"],
  revoked: ["invite"],
  suspended: ["contact_admin", "waive"],
  seat_limit: ["free_seat", "add_seats"],
  duplicate: ["change_role", "use_another_email"],
};

/** States that must never render without a recovery action beside them. */
export const INVITE_FAILURE_STATES: readonly InviteState[] = [
  "delivery_failed",
  "declined",
  "expired",
  "revoked",
  "suspended",
  "seat_limit",
  "duplicate",
];

/**
 * Server inputs. Every field is optional because different surfaces have
 * different reads available: the contributors page has the invite row and the
 * delivery overlay; the setup-home checklist has the readiness ladder. The
 * function degrades honestly rather than inventing a state.
 */
export interface InviteStateInput {
  /** family-svc InviteStatus: PENDING | ACCEPTED | DECLINED | REVOKED | EXPIRED. */
  inviteStatus?: string | null;
  /** Relationship lifecycle: active | suspended | revoked (relationship events). */
  relationshipStatus?: string | null;
  /**
   * BFF-only overlay on the outbound email; NOT an InviteStatus.
   *
   * The union is the union of what the platform's mail rails actually emit —
   * family-svc's `email_outbox.status` (`pending | sent | failed`) plus the
   * `queued`/`sending`/`delivered` spellings the comms rail uses — rather than
   * an invented vocabulary, so a real "pending" is never read as "not sent".
   */
  emailDelivery?: "queued" | "pending" | "sending" | "sent" | "delivered" | "failed" | null;
  /** Canonical assessment ladder for an accepted contributor. */
  assessmentStatus?: string | null;
  syncStatus?: "canonical_complete" | "canonical_pending" | "none" | null;
  completionStatus?: "completed" | "pending" | "waived" | "invalid" | null;
  /** Answered by the invite attempt, not by a row: the plan has no free seat. */
  seatExhausted?: boolean;
  /** Answered by the invite attempt: this principal already holds a role here. */
  duplicatePrincipal?: boolean;
  /** True only while THIS client's send is in flight. */
  optimisticSending?: boolean;
}

const norm = (v: string | null | undefined): string => (v ?? "").trim().toLowerCase();

/** Delivery states that mean "the mail rail still has it". */
const IN_FLIGHT_DELIVERY: ReadonlySet<string> = new Set(["queued", "pending", "sending"]);

/**
 * Resolve one contributor row to exactly one of the fifteen states.
 *
 * Precedence, highest first:
 *   1. pre-send blocks (duplicate, seat limit) — these describe the invite the
 *      family is trying to create, and must beat any stale row;
 *   2. this client's in-flight send;
 *   3. relationship suspension/revocation — an access decision outranks
 *      whatever the assessment ladder last said;
 *   4. terminal invite statuses (declined / expired / revoked);
 *   5. email delivery failure on a still-pending invite;
 *   6. the canonical assessment ladder for an accepted contributor;
 *   7. plain pending / not invited.
 */
export function inviteStateFor(input: InviteStateInput): InviteState {
  if (input.duplicatePrincipal) return "duplicate";
  if (input.seatExhausted) return "seat_limit";
  if (input.optimisticSending) return "sending";

  const relationship = norm(input.relationshipStatus);
  if (relationship === "suspended") return "suspended";
  if (relationship === "revoked") return "revoked";

  const invite = norm(input.inviteStatus);
  if (invite === "declined") return "declined";
  if (invite === "expired") return "expired";
  if (invite === "revoked") return "revoked";

  const delivery = norm(input.emailDelivery);
  if (delivery === "failed" && invite !== "accepted") return "delivery_failed";
  if (IN_FLIGHT_DELIVERY.has(delivery) && invite !== "accepted") return "sending";

  const accepted = invite === "accepted" || relationship === "active";
  if (accepted) {
    // Canonical completion is the only thing that may render "Complete".
    if (input.completionStatus === "completed" || input.syncStatus === "canonical_complete") return "complete";
    switch (norm(input.assessmentStatus)) {
      case "completed":
        // Submitted, canonical row not yet requirement-grade: honest "confirming".
        return "submitted_confirming";
      case "submitted_sync_pending":
        return "submitted_confirming";
      case "submitted_sync_failed":
        return "delivery_failed";
      case "in_progress":
        return "in_progress";
      case "accepted":
      case "":
        return "accepted_not_started";
      default:
        return "accepted";
    }
  }

  if (invite === "pending") return "sent";
  if (norm(input.assessmentStatus) === "invited") return "sent";
  return "not_invited";
}

/**
 * Is a resend legal? family-svc frees the slot only for rows that are no
 * longer live (`resendable = PENDING || DECLINED`, and an expired/revoked row
 * needs a fresh invite instead). Encoding it here keeps the button out of the
 * UI rather than letting the family discover a 409.
 */
export function canResend(state: InviteState): boolean {
  return state === "sent" || state === "declined" || state === "delivery_failed";
}

/**
 * Does this row still occupy a contributor seat? Only REVOKED / DECLINED /
 * EXPIRED rows free the slot (family-svc collaboration duplicate rule), so
 * the seat meter must count everything else.
 */
export function holdsSeat(state: InviteState): boolean {
  return !(state === "revoked" || state === "declined" || state === "expired" || state === "not_invited");
}

/**
 * A REQUIRED row in one of these states auto-flags "Needs your decision" on
 * the setup checklist: the baseline is waiting on something that will never
 * arrive on its own (Station 2 matrix, Declined row).
 */
export function needsFamilyDecision(state: InviteState, required: boolean): boolean {
  if (!required) return false;
  return state === "declined" || state === "expired" || state === "revoked" || state === "suspended";
}
