/**
 * Focus entitlement DISPLAY-state derivation (board 1b, the 20 states).
 * The server resolution (@aivo/focus-contract FocusEntitlementResolution)
 * is the truth; this maps it — plus surface context the server cannot know
 * (a checkout redirect in flight, a store restore in progress on mobile) —
 * onto exactly one FocusEntitlementDisplayState.
 *
 * Invariants enforced here (PRODUCT-SPEC):
 *  - pending/delayed states NEVER map to "active";
 *  - grace/retry keep a granted state (Focus stays on) with a warning-class
 *    display state, never a punitive one;
 *  - Aivo Pad inclusion is its own state (never a paid subscription);
 *  - a foreign-origin grant surfaces "managed_by_another_origin" on
 *    purchase surfaces instead of a second checkout.
 */
import type { FocusEntitlementDisplayState } from "@aivo/focus-contract";
import type { FocusEntitlementWire } from "@/lib/api/wire/billing";

export interface FocusDisplayContext {
  /** The user just returned from checkout and the projection hasn't landed. */
  checkoutPending?: boolean;
  /** Mobile-only store flows mirrored for parity; web leaves these unset. */
  storeFlow?: "restoring" | "restore_empty" | "store_unavailable";
  /** True when this surface is the web purchase card and the grant is foreign-origin. */
  purchaseSurface?: boolean;
}

/** Map a granted resolution source onto its "purchased on <rail>" state. */
export function originDisplayState(source: string): FocusEntitlementDisplayState | null {
  switch (source) {
    case "stripe":
      return "purchased_web";
    case "apple":
      return "purchased_apple";
    case "google":
      return "purchased_google";
    default:
      return null;
  }
}

/** Display states in which the learner currently HAS Focus (never pending). */
export const GRANTED_DISPLAY_STATES: readonly FocusEntitlementDisplayState[] = [
  "active",
  "included_on_aivo_pad",
  "grace_period",
  "billing_retry",
  "canceling_at_period_end",
];

export function deriveFocusDisplayState(
  wire: Pick<FocusEntitlementWire, "resolution" | "cancelAtPeriodEnd" | "manage">,
  ctx: FocusDisplayContext = {},
): FocusEntitlementDisplayState {
  const r = wire.resolution;

  // Store flows the user explicitly started override a plain "not purchased".
  if (!r.granted && ctx.storeFlow === "restoring") return "restoring";
  if (!r.granted && ctx.storeFlow === "restore_empty") return "restore_empty";
  if (!r.granted && ctx.storeFlow === "store_unavailable") return "store_unavailable";

  if (r.granted) {
    // Granted — the learner HAS Focus right now. Never claim more than the row.
    if (r.source === "device_included") return "included_on_aivo_pad";
    if (r.status === "grace") return "grace_period";
    if (r.status === "billing_retry") return "billing_retry";
    if (wire.cancelAtPeriodEnd) return "canceling_at_period_end";
    if (ctx.purchaseSurface) {
      const origin = originDisplayState(r.source);
      // A purchase surface facing a grant it cannot manage (bought on another
      // rail) says so instead of offering a second charge.
      if (origin && origin !== "purchased_web") return "managed_by_another_origin";
    }
    return "active";
  }

  // NOT granted. Nothing below may ever enable an enforcement/"active" claim.
  if (ctx.checkoutPending) return "pending_purchase";
  switch (r.status) {
    case "pending":
      return "pending_purchase";
    case "on_hold":
      return "play_account_hold";
    case "paused":
      return "play_account_hold";
    case "revoked":
      return "revoked";
    case "refunded":
      return "refunded";
    case "canceled":
    case "expired":
      return "expired";
    case "grace":
    case "billing_retry":
      // A lapsed grace window resolves ungranted server-side → honest "expired".
      return "expired";
    default:
      break;
  }
  if (r.reconciliationDelayed) return "reconciliation_delayed";
  return "not_purchased";
}

/**
 * Whether the WEB purchase CTA may render. Hidden whenever Focus is granted
 * via ANY origin, a purchase is pending, or the row still exists on another
 * rail in a non-terminal state ("managed on <origin>" instead).
 */
export function canOfferWebPurchase(
  wire: Pick<FocusEntitlementWire, "resolution" | "cancelAtPeriodEnd" | "manage">,
  ctx: FocusDisplayContext = {},
): boolean {
  const state = deriveFocusDisplayState(wire, { ...ctx, purchaseSurface: true });
  return (
    state === "not_purchased" ||
    state === "expired" ||
    state === "revoked" ||
    state === "refunded" ||
    state === "restore_empty"
  );
}

/** trial_not_applicable is a catalog FACT (0 trial days), surfaced as copy. */
export const FOCUS_TRIAL_NOT_APPLICABLE: FocusEntitlementDisplayState = "trial_not_applicable";
