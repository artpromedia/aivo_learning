import { describe, expect, it } from "vitest";
import {
  derivePadDepositState,
  isPadDepositRefundable,
  isPadRefundInFlight,
  PAD_DEPOSIT_STATE_LABEL,
  PAD_DEPOSIT_STATES,
} from "./pad-deposit.js";

describe("derivePadDepositState", () => {
  it("maps the payment lifecycle without refunds", () => {
    expect(derivePadDepositState("created", null)).toBe("payment_pending");
    expect(derivePadDepositState("held", null)).toBe("held");
    expect(derivePadDepositState("canceled", null)).toBe("canceled");
  });

  it("never reports refunded without a provider-confirmed operation", () => {
    expect(derivePadDepositState("refunded", "succeeded")).toBe("refunded");
    expect(derivePadDepositState("refunded", null)).toBe("refund_unverified");
    expect(derivePadDepositState("refunded", "unverified")).toBe("refund_unverified");
    expect(derivePadDepositState("refunded", "pending")).toBe("refund_unverified");
  });

  it("keeps in-flight and uncertain refunds distinct", () => {
    expect(derivePadDepositState("refund_pending", "requested")).toBe("refund_pending");
    expect(derivePadDepositState("refund_pending", "pending")).toBe("refund_pending");
    expect(derivePadDepositState("refund_pending", "reconciling")).toBe("refund_reconciling");
    expect(derivePadDepositState("refund_pending", null)).toBe("refund_pending");
    expect(derivePadDepositState("held", "failed")).toBe("refund_failed");
  });

  it("resolves unrecognised inputs to unknown, never to subscribed or held", () => {
    expect(derivePadDepositState("mystery", null)).toBe("unknown");
    expect(derivePadDepositState(null, null)).toBe("unknown");
    expect(derivePadDepositState("held", "weird")).toBe("unknown");
  });

  it("only offers refunds on held or failed-refund deposits", () => {
    const refundable = PAD_DEPOSIT_STATES.filter(isPadDepositRefundable);
    expect(refundable).toEqual(["held", "refund_failed"]);
    expect(PAD_DEPOSIT_STATES.filter(isPadRefundInFlight)).toEqual(["refund_pending", "refund_reconciling"]);
  });

  it("labels every state", () => {
    for (const s of PAD_DEPOSIT_STATES) expect(PAD_DEPOSIT_STATE_LABEL[s]).toBeTruthy();
    expect(PAD_DEPOSIT_STATE_LABEL.subscribed).toBe("Subscribed");
  });
});
