/**
 * F-34 — BFF Stripe Checkout Session fallback route.
 *
 * Drives the real POST /api/billing/checkout/session handler against an isolated
 * PGlite store with a verified parent session. We mock global.fetch so the
 * handler exercises the real Stripe REST call path without touching Stripe, and
 * assert:
 *   - a real Checkout URL is returned and a `pending` payment_intent persisted;
 *   - a Stripe API failure fails LOUD (502) and records a `failed` intent;
 *   - a missing STRIPE_SECRET_KEY fails LOUD (503 CHECKOUT_UNCONFIGURED), never
 *     a silent/blank success.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const ORIG_ENV = { ...process.env };
async function json(res: Response) {
  return res.json() as Promise<{ status: string; data?: { checkoutUrl?: string; sessionId?: string }; error?: { code: string; message: string } }>;
}
const req = (body: unknown) =>
  new Request("http://localhost/api/billing/checkout/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

let T: string;
beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-checkout-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  await getDb();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  // A parent authorized to manage billing (session-supplied additive permission).
  currentCookie = await sealSession({ userId: "parent-1", role: "parent", tenantId: T, permissions: ["billing:manage"] });
}, 120_000);

beforeEach(() => {
  delete process.env.BILLING_SVC_URL;
  process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
  process.env.STRIPE_PRICE_PRO = "price_pro_test";
  process.env.STRIPE_PRICE_PREMIUM = "price_premium_test";
});
afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...ORIG_ENV };
});

describe("F-34 BFF checkout session route", () => {
  it("creates a real Stripe Checkout Session and persists a pending intent", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown, init?: RequestInit) => {
        calls.push({ url: String(url), init });
        return {
          ok: true,
          status: 200,
          json: async () => ({ id: "cs_test_123", url: "https://checkout.stripe.com/c/cs_test_123" }),
        } as unknown as Response;
      }),
    );

    const { POST } = await import("../../app/api/billing/checkout/session/route");
    const res = await POST(req({ tenantId: T, planId: "pro", learnerId: "learner-9", selectedSubjects: ["science"], termsAccepted: true }));
    const body = await json(res);

    expect(res.status).toBe(200);
    expect(body.status).toBe("success");
    expect(body.data?.checkoutUrl).toBe("https://checkout.stripe.com/c/cs_test_123");
    expect(body.data?.sessionId).toBe("cs_test_123");

    // Called the Stripe REST API with the configured price + subscription mode.
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.stripe.com/v1/checkout/sessions");
    const sentBody = decodeURIComponent(String(calls[0].init?.body).replace(/\+/g, " "));
    expect(sentBody).toContain("price_pro_test");
    expect(sentBody).toContain("mode=subscription");
    expect(String((calls[0].init?.headers as Record<string, string>)["authorization"])).toContain("sk_test_dummy");

    // The advertised 30-day card-required trial (mirrors billing-svc): collect the
    // card up front, don't charge until the trial ends, pause if the card vanishes.
    expect(sentBody).toContain("subscription_data[trial_period_days]=30");
    expect(sentBody).toContain("payment_method_collection=always");
    expect(sentBody).toContain("subscription_data[trial_settings][end_behavior][missing_payment_method]=pause");

    // Canonical billing-svc attribution: tenant in client_reference_id + aivo_* metadata
    // (on the session AND the subscription), plus the legacy web-fallback keys.
    expect(sentBody).toContain(`client_reference_id=${T}`);
    expect(sentBody).toContain(`metadata[aivo_tenant_id]=${T}`);
    expect(sentBody).toContain("metadata[aivo_plan_id]=pro");
    expect(sentBody).toContain("metadata[aivo_learner_id]=learner-9");
    expect(sentBody).toContain("metadata[aivo_selected_subjects]=science");
    expect(sentBody).toContain("metadata[userId]=parent-1");
    expect(sentBody).toContain("subscription_data[metadata][aivo_learner_id]=learner-9");
    expect(sentBody).toContain("metadata[learnerId]=learner-9");
    expect(sentBody).toContain("metadata[source]=bff-checkout-fallback");

    // Persisted a pending intent keyed on the Stripe session id (for webhook reconciliation).
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const rows = await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.gatewayRef, "cs_test_123"));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("pending");
    expect(rows[0].gateway).toBe("stripe");
    expect(rows[0].plan).toBe("pro");
  });

  it("fails LOUD (502) and records a failed intent when Stripe rejects the request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        ({
          ok: false,
          status: 400,
          json: async () => ({ error: { message: "No such price: price_pro_test" } }),
        }) as unknown as Response,
      ),
    );

    const { POST } = await import("../../app/api/billing/checkout/session/route");
    const res = await POST(req({ tenantId: T, planId: "premium", learnerId: "learner-fail", termsAccepted: true }));
    const body = await json(res);

    expect(res.status).toBe(502);
    expect(body.status).toBe("error");
    expect(body.error?.code).toBe("STRIPE_CHECKOUT_FAILED");
    expect(body.error?.message).toMatch(/No such price/);

    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const day = new Date().toISOString().slice(0, 10);
    const key = `bff-checkout:${T}:parent-1:learner-fail:premium:${day}`;
    const rows = await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.idempotencyKey, key));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("failed");
  });

  it("fails LOUD (503 CHECKOUT_UNCONFIGURED) when no payment provider is configured", async () => {
    delete process.env.STRIPE_SECRET_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { POST } = await import("../../app/api/billing/checkout/session/route");
    const res = await POST(req({ tenantId: T, planId: "pro", learnerId: "learner-x", termsAccepted: true }));
    const body = await json(res);

    expect(res.status).toBe(503);
    expect(body.status).toBe("error");
    expect(body.error?.code).toBe("CHECKOUT_UNCONFIGURED");
    // Actionable, not a silent success.
    expect(body.error?.message).toMatch(/no payment provider is configured/i);
    // Never touched Stripe.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails LOUD (503 STRIPE_PRICE_UNCONFIGURED) when no price is set for the plan", async () => {
    delete process.env.STRIPE_PRICE_PRO;
    delete process.env.STRIPE_PRICE_PREMIUM;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { POST } = await import("../../app/api/billing/checkout/session/route");
    const res = await POST(req({ tenantId: T, planId: "pro", learnerId: "learner-x", termsAccepted: true }));
    const body = await json(res);

    expect(res.status).toBe(503);
    expect(body.error?.code).toBe("STRIPE_PRICE_UNCONFIGURED");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does NOT fall back to a shared STRIPE_PRICE_FAMILY — per-plan prices only", async () => {
    // The legacy two-tier fallback silently billed the wrong amount; the route
    // must now fail loud even when the family price is configured.
    delete process.env.STRIPE_PRICE_PRO;
    delete process.env.STRIPE_PRICE_PREMIUM;
    process.env.STRIPE_PRICE_FAMILY = "price_family_legacy";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { POST } = await import("../../app/api/billing/checkout/session/route");
    const res = await POST(req({ tenantId: T, planId: "premium", learnerId: "learner-x", termsAccepted: true }));
    const body = await json(res);

    expect(res.status).toBe(503);
    expect(body.error?.code).toBe("STRIPE_PRICE_UNCONFIGURED");
    expect(body.error?.message).toMatch(/STRIPE_PRICE_PREMIUM/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", { tenantId: "t", planId: "pro", learnerId: "L" }],
    ["false", { tenantId: "t", planId: "pro", learnerId: "L", termsAccepted: false }],
  ])("400s when termsAccepted is %s — consent is required, never implied", async (_label, payload) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { POST } = await import("../../app/api/billing/checkout/session/route");
    const res = await POST(req({ ...payload, tenantId: T }));
    const body = await json(res);

    expect(res.status).toBe(400);
    expect(body.error?.code).toBe("TERMS_NOT_ACCEPTED");
    // Never touched Stripe without consent.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("401s an unauthenticated caller", async () => {
    const saved = currentCookie;
    currentCookie = undefined;
    try {
      const { POST } = await import("../../app/api/billing/checkout/session/route");
      const res = await POST(req({ tenantId: T, planId: "pro", learnerId: "L", termsAccepted: true }));
      expect(res.status).toBe(401);
    } finally {
      currentCookie = saved;
    }
  });
});
