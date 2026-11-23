import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class UnsupportedEnrollmentError extends Error {
    code = "UNSUPPORTED_FEATURE";
    statusCode = 409;
  }
  return {
    authorizeEnrollment: vi.fn(),
    authorize: vi.fn(),
    scopeLocalLearner: vi.fn(),
    getDb: vi.fn(),
    UnsupportedEnrollmentError,
  };
});

vi.mock("@/server/core/http", () => ({
  authorize: mocks.authorize,
  ok: vi.fn(),
  fail: (code: string, message: string, statusCode: number) =>
    new Response(JSON.stringify({ code, message }), {
      status: statusCode,
      headers: { "content-type": "application/json" },
    }),
  guard: async (handler: () => Promise<Response>) => {
    try {
      return await handler();
    } catch {
      return new Response("unexpected error", { status: 500 });
    }
  },
}));
vi.mock("@/server/db/client", () => ({ getDb: mocks.getDb }));
vi.mock("@/server/services/billing/learnerPlanReads", () => ({
  scopeLocalLearner: mocks.scopeLocalLearner,
  loadLocalAssignment: vi.fn(),
}));
vi.mock("@aivo/billing-entitlements/qualification", () => ({
  authorizeEnrollment: mocks.authorizeEnrollment,
  certificationRequestContext: vi.fn(() => ({})),
  UnsupportedEnrollmentError: mocks.UnsupportedEnrollmentError,
}));

import { POST } from "../api/billing/checkout/session/route";

describe("checkout certification refusal", () => {
  beforeEach(() => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_checkout_refusal");
    vi.stubEnv("STRIPE_PRICE_PRO", "price_test_pro");
    vi.stubEnv("STRIPE_PRICE_PRO_TRIAL30", "price_test_pro");
    vi.stubEnv("BILLING_SVC_URL", "");
    mocks.authorize.mockResolvedValue({
      actor: { id: "parent-1", tenantId: "tenant-1" },
    });
    mocks.scopeLocalLearner.mockResolvedValue(true);
    mocks.getDb.mockResolvedValue({
      insert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    });
    mocks.authorizeEnrollment.mockRejectedValue(
      new mocks.UnsupportedEnrollmentError(),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("returns 409 before creating a Stripe session or writing durable state", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const response = await POST(
      new Request("https://aivo.invalid/api/billing/checkout/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          planId: "pro",
          learnerId: "learner-1",
          termsAccepted: true,
        }),
      }),
    );
    const db = await mocks.getDb.mock.results[0].value;

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "UNSUPPORTED_FEATURE",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.update).not.toHaveBeenCalled();
    expect(db.delete).not.toHaveBeenCalled();
    expect(mocks.authorizeEnrollment).toHaveBeenCalledOnce();
  });
});
