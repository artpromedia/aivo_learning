/**
 * Paid signup checkout goes to billing-svc (through the BFF) first.
 *
 * Production 2026-07 demo: onboarding POSTed straight to the web app's own
 * Stripe route, which answers 503 CHECKOUT_UNCONFIGURED wherever billing-svc
 * owns Stripe — so every Premium/Pro selection read "billing unavailable".
 * The web route is only the self-contained fallback.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { startSignupCheckout, isCheckoutUnavailable } from "@/lib/api/signupPlan";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const BFF = "/api/bff/billing/api/billing/checkout/session";
const LOCAL = "/api/billing/checkout/session";

function respond(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}
function notJson(status: number) {
  return {
    ok: false,
    status,
    json: async () => {
      throw new SyntaxError("Unexpected token <");
    },
  } as unknown as Response;
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const calledPaths = () => fetchMock.mock.calls.map((c) => String(c[0]));
const args = {
  tenantId: "t-1",
  planId: "premium" as const,
  learnerId: LEARNER,
  successUrl: "https://app.example.com/assessment/x",
  cancelUrl: "https://app.example.com/onboarding/plan?checkout=cancelled",
};

describe("startSignupCheckout", () => {
  it("creates the session through billing-svc and never touches the web fallback", async () => {
    fetchMock.mockResolvedValue(respond(200, { checkoutUrl: "https://checkout.stripe.com/c/pay/cs_live_1", sessionId: "cs_live_1" }));
    const res = await startSignupCheckout(args);
    expect(res).toEqual({ status: "success", data: { checkoutUrl: "https://checkout.stripe.com/c/pay/cs_live_1" } });
    expect(calledPaths()).toHaveLength(1);
    expect(calledPaths()[0]).toContain(BFF);
    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toEqual({
      tenantId: "t-1",
      planId: "premium",
      learnerId: LEARNER,
      termsAccepted: true,
      successUrl: args.successUrl,
      cancelUrl: args.cancelUrl,
    });
  });

  it.each([
    ["no billing-svc URL", respond(503, { status: "error", error: { code: "SERVICE_UNCONFIGURED", ref: "AIVO-BFF-503" } })],
    ["billing-svc unreachable", respond(502, { status: "error", error: { code: "SERVICE_UNREACHABLE", ref: "AIVO-BFF-502" } })],
    ["route not proxied", respond(404, { status: "error", error: { code: "NOT_FOUND", ref: "AIVO-BFF-404" } })],
    ["no BFF route at all", notJson(404)],
  ])("falls back to the web app's Stripe route when %s", async (_why, first) => {
    fetchMock
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(respond(200, { status: "success", data: { checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_2" } }));
    const res = await startSignupCheckout(args);
    expect(calledPaths()[1]).toContain(LOCAL);
    expect(calledPaths()[1]).not.toContain("/api/bff/");
    expect(res).toEqual({ status: "success", data: { checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_2" } });
  });

  it("falls back when the BFF request itself fails on the network", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(respond(200, { status: "success", data: { checkoutUrl: "https://checkout.stripe.com/c/pay/cs_3" } }));
    const res = await startSignupCheckout(args);
    expect(res.status).toBe("success");
    expect(calledPaths()[1]).toContain(LOCAL);
  });

  it("billing-svc's own refusal is final — it is never retried on the web route", async () => {
    fetchMock.mockResolvedValue(respond(422, { error: "Learner already has an active plan" }));
    const res = await startSignupCheckout(args);
    expect(calledPaths()).toHaveLength(1);
    expect(res.status).toBe("error");
    expect(res.error?.code).toBe("SVC_422");
    expect(isCheckoutUnavailable(res)).toBe(false);
  });

  it("a billing-svc without Stripe prices is reported as unavailable, not relabelled by the web route", async () => {
    fetchMock.mockResolvedValue(respond(503, { error: "Stripe not configured: STRIPE_PRICE_PREMIUM" }));
    const res = await startSignupCheckout(args);
    expect(calledPaths()).toHaveLength(1);
    expect(isCheckoutUnavailable(res)).toBe(true);
  });

  it("reports NETWORK when neither route can be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const res = await startSignupCheckout(args);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.error?.code).toBe("NETWORK");
    expect(isCheckoutUnavailable(res)).toBe(true);
  });
});
