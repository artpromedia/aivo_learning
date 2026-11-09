/**
 * lib/focus/entitlement — the 20-state display derivation (board 1b).
 *   • every FocusEntitlementDisplayState is reachable;
 *   • pending/delayed NEVER map to a granted display state;
 *   • grace/retry stay granted ("Focus stays on");
 *   • the web purchase CTA hides for a grant via ANY origin.
 */
import { describe, it, expect } from "vitest";
import { FOCUS_ENTITLEMENT_DISPLAY_STATES, type FocusEntitlementDisplayState } from "@aivo/focus-contract";
import { deriveFocusDisplayState, canOfferWebPurchase, originDisplayState, GRANTED_DISPLAY_STATES, FOCUS_TRIAL_NOT_APPLICABLE } from "./entitlement";
import type { FocusEntitlementWire } from "@/lib/api/wire/billing";

type Wire = Pick<FocusEntitlementWire, "resolution" | "cancelAtPeriodEnd" | "manage">;

function wire(overrides: {
  granted?: boolean;
  source?: string;
  status?: string | null;
  reconciliationDelayed?: boolean;
  cancelAtPeriodEnd?: boolean;
  origin?: string | null;
} = {}): Wire {
  return {
    resolution: {
      granted: overrides.granted ?? false,
      decision: overrides.granted ? "consumer_active" : "denied",
      source: overrides.source ?? "none",
      status: overrides.status === undefined ? null : overrides.status,
      validUntil: null,
      reconciliationDelayed: overrides.reconciliationDelayed ?? false,
    },
    manage: { origin: overrides.origin ?? null, managedOn: null, manageUrl: null },
    cancelAtPeriodEnd: overrides.cancelAtPeriodEnd ?? false,
  };
}

describe("deriveFocusDisplayState", () => {
  it("covers all 20 contract display states", () => {
    const reached = new Set<FocusEntitlementDisplayState>([
      deriveFocusDisplayState(wire()), // not_purchased
      deriveFocusDisplayState(wire({ granted: true, source: "device_included" })), // included_on_aivo_pad
      deriveFocusDisplayState(wire({ granted: true, source: "stripe", status: "active" })), // active
      deriveFocusDisplayState(wire({ status: "pending" })), // pending_purchase
      deriveFocusDisplayState(wire(), { storeFlow: "restoring" }), // restoring
      deriveFocusDisplayState(wire(), { storeFlow: "restore_empty" }), // restore_empty
      FOCUS_TRIAL_NOT_APPLICABLE, // trial_not_applicable — a catalog fact, surfaced as copy
      deriveFocusDisplayState(wire({ granted: true, source: "stripe", status: "grace" })), // grace_period
      deriveFocusDisplayState(wire({ granted: true, source: "stripe", status: "billing_retry" })), // billing_retry
      deriveFocusDisplayState(wire({ status: "on_hold" })), // play_account_hold
      deriveFocusDisplayState(wire({ granted: true, source: "stripe", status: "active", cancelAtPeriodEnd: true })), // canceling_at_period_end
      deriveFocusDisplayState(wire({ status: "expired" })), // expired
      deriveFocusDisplayState(wire({ status: "revoked" })), // revoked
      deriveFocusDisplayState(wire({ status: "refunded" })), // refunded
      originDisplayState("stripe")!, // purchased_web
      originDisplayState("apple")!, // purchased_apple
      originDisplayState("google")!, // purchased_google
      deriveFocusDisplayState(wire({ granted: true, source: "apple", status: "active" }), { purchaseSurface: true }), // managed_by_another_origin
      deriveFocusDisplayState(wire(), { storeFlow: "store_unavailable" }), // store_unavailable
      deriveFocusDisplayState(wire({ reconciliationDelayed: true })), // reconciliation_delayed
    ]);
    for (const state of FOCUS_ENTITLEMENT_DISPLAY_STATES) {
      expect(reached.has(state), `display state ${state} must be reachable`).toBe(true);
    }
  });

  it("maps the exact expected states", () => {
    expect(deriveFocusDisplayState(wire())).toBe("not_purchased");
    expect(deriveFocusDisplayState(wire({ granted: true, source: "device_included" }))).toBe("included_on_aivo_pad");
    expect(deriveFocusDisplayState(wire({ granted: true, source: "stripe", status: "active" }))).toBe("active");
    expect(deriveFocusDisplayState(wire({ granted: true, source: "stripe", status: "grace" }))).toBe("grace_period");
    expect(deriveFocusDisplayState(wire({ granted: true, source: "stripe", status: "billing_retry" }))).toBe("billing_retry");
    expect(deriveFocusDisplayState(wire({ status: "on_hold" }))).toBe("play_account_hold");
    expect(deriveFocusDisplayState(wire({ status: "canceled" }))).toBe("expired");
    expect(deriveFocusDisplayState(wire({ status: "revoked" }))).toBe("revoked");
    expect(deriveFocusDisplayState(wire({ status: "refunded" }))).toBe("refunded");
    expect(deriveFocusDisplayState(wire({ reconciliationDelayed: true }))).toBe("reconciliation_delayed");
  });

  it("pending NEVER claims a granted state — including a checkout redirect", () => {
    const granted = new Set<string>(GRANTED_DISPLAY_STATES);
    expect(granted.has(deriveFocusDisplayState(wire({ status: "pending" })))).toBe(false);
    expect(granted.has(deriveFocusDisplayState(wire(), { checkoutPending: true }))).toBe(false);
    expect(deriveFocusDisplayState(wire(), { checkoutPending: true })).toBe("pending_purchase");
    expect(granted.has(deriveFocusDisplayState(wire({ reconciliationDelayed: true })))).toBe(false);
  });

  it("grace and retry remain GRANTED display states (Focus stays on)", () => {
    const granted = new Set<string>(GRANTED_DISPLAY_STATES);
    expect(granted.has(deriveFocusDisplayState(wire({ granted: true, source: "stripe", status: "grace" })))).toBe(true);
    expect(granted.has(deriveFocusDisplayState(wire({ granted: true, source: "stripe", status: "billing_retry" })))).toBe(true);
  });

  it("a foreign-origin grant on the purchase surface reads managed_by_another_origin", () => {
    expect(deriveFocusDisplayState(wire({ granted: true, source: "apple", status: "active" }), { purchaseSurface: true })).toBe(
      "managed_by_another_origin",
    );
    expect(deriveFocusDisplayState(wire({ granted: true, source: "google", status: "active" }), { purchaseSurface: true })).toBe(
      "managed_by_another_origin",
    );
    // The web's own rail stays "active" — it CAN be managed here.
    expect(deriveFocusDisplayState(wire({ granted: true, source: "stripe", status: "active" }), { purchaseSurface: true })).toBe("active");
  });
});

describe("canOfferWebPurchase", () => {
  it("offers purchase only when nothing is live on any rail", () => {
    expect(canOfferWebPurchase(wire())).toBe(true);
    expect(canOfferWebPurchase(wire({ status: "expired" }))).toBe(true);
    expect(canOfferWebPurchase(wire({ status: "revoked" }))).toBe(true);
  });

  it("hides the CTA for a grant via ANY origin — and for Pad inclusion", () => {
    expect(canOfferWebPurchase(wire({ granted: true, source: "stripe", status: "active" }))).toBe(false);
    expect(canOfferWebPurchase(wire({ granted: true, source: "apple", status: "active" }))).toBe(false);
    expect(canOfferWebPurchase(wire({ granted: true, source: "google", status: "grace" }))).toBe(false);
    expect(canOfferWebPurchase(wire({ granted: true, source: "contract", status: "active" }))).toBe(false);
    expect(canOfferWebPurchase(wire({ granted: true, source: "device_included" }))).toBe(false);
  });

  it("hides the CTA while a purchase or reconciliation is pending", () => {
    expect(canOfferWebPurchase(wire({ status: "pending" }))).toBe(false);
    expect(canOfferWebPurchase(wire(), { checkoutPending: true })).toBe(false);
    expect(canOfferWebPurchase(wire({ reconciliationDelayed: true }))).toBe(false);
  });
});
