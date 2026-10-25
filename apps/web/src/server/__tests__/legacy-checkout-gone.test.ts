/**
 * B15 (G-047, G-048).
 *
 *   - The legacy country-gateway checkout (flat $19 / ₹999 / KSh1500 and
 *     fabricated Razorpay / M-Pesa references) has no caller left in apps/,
 *     so it answers 410 with the replacement route.
 *   - In production the BFF's self-contained Stripe checkout refuses with
 *     503 SERVICE_UNCONFIGURED while BILLING_SVC_URL is unset: its webhook
 *     only ever grants, so a refunded plan would keep paid access. Outside
 *     production the fallback is unchanged.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  getDb: vi.fn(),
  scopeLocalLearner: vi.fn(),
}));

vi.mock("@/server/core/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/core/http")>();
  return { ...actual, authorize: mocks.authorize };
});
vi.mock("@/server/db/client", () => ({ getDb: mocks.getDb }));
vi.mock("@/server/services/billing/learnerPlanReads", () => ({
  scopeLocalLearner: mocks.scopeLocalLearner,
  loadLocalAssignment: vi.fn(),
}));

import { GET as legacyGet, POST as legacyPost } from "@/app/api/billing/checkout/route";
import { POST as sessionPost } from "@/app/api/billing/checkout/session/route";

const sessionRequest = () =>
  new Request("https://aivo.invalid/api/billing/checkout/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ planId: "pro", learnerId: "learner-1", termsAccepted: true }),
  });

describe("legacy /api/billing/checkout", () => {
  it("POST answers 410 billing.checkout_moved", async () => {
    const res = await legacyPost();
    expect(res.status).toBe(410);
    expect(await res.json()).toEqual({
      code: "billing.checkout_moved",
      use: "/api/billing/checkout/session",
    });
  });

  it("GET answers 410 too (no flat-price gateway quote)", async () => {
    const res = await legacyGet();
    expect(res.status).toBe(410);
    expect((await res.json()).code).toBe("billing.checkout_moved");
  });
});

describe("BFF self-contained checkout in production", () => {
  beforeEach(() => {
    mocks.authorize.mockResolvedValue({ actor: { id: "parent-1", tenantId: "tenant-1" } });
    mocks.getDb.mockResolvedValue({
      insert: vi.fn(() => ({
        values: vi.fn(() => Object.assign(Promise.resolve(), { onConflictDoNothing: async () => undefined })),
      })),
      update: vi.fn(),
      delete: vi.fn(),
    });
    mocks.scopeLocalLearner.mockResolvedValue(true);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_b15_bff");
    vi.stubEnv("STRIPE_PRICE_PRO", "price_test_pro");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("refuses with 503 SERVICE_UNCONFIGURED when BILLING_SVC_URL is unset", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BILLING_SVC_URL", "");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const res = await sessionPost(sessionRequest());
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error.code).toBe("SERVICE_UNCONFIGURED");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("outside production the fallback still reaches Stripe", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("BILLING_SVC_URL", "");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ error: { message: "stub" } }), { status: 500 }));
    const res = await sessionPost(sessionRequest());
    expect(res.status).not.toBe(503);
    expect(fetchSpy).toHaveBeenCalled();
  });
});
