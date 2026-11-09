/**
 * B05 — refund adapter classification. A provider error is only `failed`
 * when the provider definitively refused; anything that may have created a
 * refund is `unknown` (reconciled, never re-sent under a new key). Live
 * Razorpay/M-Pesa have no refund call yet, so they block instead of
 * reporting a pending refund nobody submitted.
 */
import { afterEach, describe, expect, it } from "vitest";
import {
  classifyStripeRefundError,
  gatewayByName,
  mapStripeRefundStatus,
  summarizeStripeRefunds,
} from "../services/billing/gateways";

const ORIG = { ...process.env };
afterEach(() => {
  process.env = { ...ORIG };
});

describe("Stripe refund classification", () => {
  it("maps refund.status without inventing success", () => {
    expect(mapStripeRefundStatus("succeeded").status).toBe("succeeded");
    expect(mapStripeRefundStatus("pending").status).toBe("pending");
    expect(mapStripeRefundStatus("requires_action").status).toBe("pending");
    expect(mapStripeRefundStatus(null).status).toBe("pending");
    expect(mapStripeRefundStatus("failed")).toEqual({ status: "failed", failureReason: "provider_refund_failed" });
    expect(mapStripeRefundStatus("canceled").status).toBe("failed");
  });

  it("treats transport and server errors as unknown, definitive refusals as failed", () => {
    expect(classifyStripeRefundError({ type: "StripeConnectionError" }).status).toBe("unknown");
    expect(classifyStripeRefundError({ type: "StripeAPIError" }).status).toBe("unknown");
    expect(classifyStripeRefundError({ type: "StripeRateLimitError" }).status).toBe("unknown");
    expect(classifyStripeRefundError(new Error("ETIMEDOUT")).status).toBe("unknown");
    expect(classifyStripeRefundError({ type: "StripeInvalidRequestError", code: "charge_disputed" })).toEqual({
      status: "failed",
      failureReason: "provider_rejected:charge_disputed",
    });
    // Money already moved: confirm through lookup rather than calling it failed.
    expect(classifyStripeRefundError({ type: "StripeInvalidRequestError", code: "charge_already_refunded" }).status).toBe("unknown");
  });

  it("summarizes a payment's refunds into one truth", () => {
    expect(summarizeStripeRefunds([], "k").status).toBe("not_found");
    expect(
      summarizeStripeRefunds(
        [
          { id: "re_old", status: "failed", metadata: { aivo_refund_key: "k:a1" } },
          { id: "re_new", status: "succeeded", metadata: { aivo_refund_key: "k:a2" } },
        ],
        "k:a2",
      ),
    ).toEqual({ status: "succeeded", providerRefundId: "re_new" });
    expect(summarizeStripeRefunds([{ id: "re_p", status: "pending", metadata: { aivo_refund_key: "k" } }], "k").status).toBe("pending");
    expect(summarizeStripeRefunds([{ id: "re_f", status: "failed", metadata: { aivo_refund_key: "k" } }], "k").status).toBe("failed");
  });
});

describe("live-credential gateways without a refund call", () => {
  it("razorpay and mpesa block truthfully instead of reporting pending", async () => {
    process.env.RAZORPAY_KEY_ID = "rzp_live_x";
    process.env.MPESA_CONSUMER_KEY = "mpesa_live_x";
    const input = { gatewayRef: "order_1", amountCents: 7500, currency: "USD", idempotencyKey: "pad-refund:RSV-1" };
    for (const name of ["razorpay", "mpesa"]) {
      const g = gatewayByName(name)!;
      expect(await g.refund(input)).toEqual({ status: "failed", sandbox: false, failureReason: "provider_refund_unsupported" });
      expect((await g.lookupRefund({ gatewayRef: "order_1", idempotencyKey: "k" })).status).toBe("unsupported");
    }
  });

  it("stripe without a key fails closed in production", async () => {
    delete process.env.STRIPE_SECRET_KEY;
    (process.env as Record<string, string>).NODE_ENV = "production";
    const g = gatewayByName("stripe")!;
    expect((await g.refund({ gatewayRef: "pi_1", amountCents: 1, currency: "USD", idempotencyKey: "k" })).status).toBe("failed");
    expect((await g.lookupRefund({ gatewayRef: "pi_1", idempotencyKey: "k" })).status).toBe("unknown");
  });
});
