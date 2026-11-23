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
  const db = await getDb();
  const { learners } = await import("../db/schema");
  await db.insert(learners).values(["learner-9", "learner-fail", "learner-x"].map((id) => ({ id, tenantId: T, firstName: "Checkout fixture", lastName: id, guardianIds: ["parent-1"] })));
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  // A parent authorized to manage billing (session-supplied additive permission).
  currentCookie = await sealSession({ userId: "parent-1", role: "parent", tenantId: T, permissions: ["billing:manage"] });
}, 120_000);

beforeEach(() => {
  delete process.env.BILLING_SVC_URL;
  process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
  process.env.STRIPE_PRICE_PRO = "price_pro_test";
  process.env.STRIPE_PRICE_PREMIUM = "price_premium_test";
  process.env.STRIPE_PRICE_PRO_TRIAL30 = "price_pro_test";
  process.env.STRIPE_PRICE_PREMIUM_TRIAL30 = "price_premium_test";
});
afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...ORIG_ENV };
});

describe("F-34 BFF checkout session route", () => {
  it("refuses an unapproved release offer before Stripe or a durable payment intent", async () => {
    const { installEnrollmentPolicy } = await import("@aivo/billing-entitlements/qualification");
    const { getDb } = await import("../db/client");
    const db = await getDb();
    const { paymentIntents } = await import("../db/schema");
    const before = await db.select().from(paymentIntents);
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    const { POST } = await import("../../app/api/billing/checkout/session/route");
    const restore = installEnrollmentPolicy(db, { resolveInput: async (_db, request) => request, authorize: () => ({ allowed: false }) });
    try {
      const response = await POST(req({ tenantId: T, planId: "pro", learnerId: "learner-9", termsAccepted: true }));
      expect(response.status).toBe(409); expect((await json(response)).error?.code).toBe("UNSUPPORTED_FEATURE");
      expect(fetch).not.toHaveBeenCalled(); expect(await db.select().from(paymentIntents)).toEqual(before);
    } finally { restore(); }
  });
  it("refuses an unrelated learner before constructing a provider request", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    const { POST } = await import("../../app/api/billing/checkout/session/route");
    const response = await POST(req({ tenantId: T, planId: "pro", learnerId: "liam", termsAccepted: true }));
    expect(response.status).toBe(404); expect(fetch).not.toHaveBeenCalled();
  });
  it("creates a real Stripe Checkout Session and persists a pending intent", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown, init?: RequestInit) => {
        const u = String(url);
        calls.push({ url: u, init });
        if (u.includes("/v1/prices/")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ id: "price_pro_test", unit_amount: 11900, currency: "usd", active: true, recurring: { interval: "month" } }),
          } as unknown as Response;
        }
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

    // Verified the Stripe Price and then created the Checkout Session in subscription mode.
    const sessionCall = calls.find((c) => c.url === "https://api.stripe.com/v1/checkout/sessions");
    expect(sessionCall).toBeDefined();
    const sentBody = decodeURIComponent(String(sessionCall?.init?.body).replace(/\+/g, " "));
    expect(sentBody).toContain("price_pro_test");
    expect(sentBody).toContain("mode=subscription");
    expect(String((sessionCall?.init?.headers as Record<string, string>)["authorization"])).toContain("sk_test_dummy");

    // Under offer 2026-11-22.1, paid checkout starts a direct subscription (0 provider trial days;
    // the 30-day family trial is granted separately with no payment method).
    expect(sentBody).not.toContain("subscription_data[trial_period_days]");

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
    expect(rows[0].amountCents).toBe(11900);
  });

  it("refuses checkout with 503 offer.price_mismatch when Stripe Price amount differs from active offer", async () => {
    process.env.STRIPE_PRICE_PRO = "price_pro_old_3999";
    process.env.STRIPE_PRICE_PRO_TRIAL30 = "price_pro_old_3999";
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown, init?: RequestInit) => {
        const u = String(url);
        calls.push({ url: u, init });
        return {
          ok: true,
          status: 200,
          json: async () => ({ id: "price_pro_old_3999", unit_amount: 3999, currency: "usd", active: true, recurring: { interval: "month" } }),
        } as unknown as Response;
      }),
    );

    const { POST } = await import("../../app/api/billing/checkout/session/route");
    const res = await POST(req({ tenantId: T, planId: "pro", learnerId: "learner-9", termsAccepted: true }));
    const body = await json(res);

    expect(res.status).toBe(503);
    expect(body.error?.code).toBe("offer.price_mismatch");
    expect(body.error?.message).toMatch(/unit_amount 3999 != 11900/);
    expect(calls.some((c) => c.url.includes("/v1/checkout/sessions"))).toBe(false);
  });

  it("UX pack M-2: hands back into the signup journey when the plan step passes same-origin return URLs", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown, init?: RequestInit) => {
        const u = String(url);
        calls.push({ url: u, init });
        if (u.includes("/v1/prices/")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ id: "price_pro_test", unit_amount: 11900, currency: "usd", active: true, recurring: { interval: "month" } }),
          } as unknown as Response;
        }
        return { ok: true, status: 200, json: async () => ({ id: "cs_test_journey", url: "https://checkout.stripe.com/c/cs_test_journey" }) } as unknown as Response;
      }),
    );
    const { POST } = await import("../../app/api/billing/checkout/session/route");
    const res = await POST(
      req({
        tenantId: T,
        planId: "pro",
        learnerId: "learner-9",
        termsAccepted: true,
        successUrl: "http://localhost/onboarding/assessment?learnerId=learner-9",
        cancelUrl: "http://localhost/onboarding/plan?learnerId=learner-9&plan=pro&checkout=cancelled",
      }),
    );
    expect(res.status).toBe(200);
    const sessionCall = calls.find((c) => c.url === "https://api.stripe.com/v1/checkout/sessions")!;
    const form = new URLSearchParams(String(sessionCall.init?.body));
    expect(form.get("success_url")).toBe("http://localhost/onboarding/assessment?learnerId=learner-9");
    expect(form.get("cancel_url")).toBe("http://localhost/onboarding/plan?learnerId=learner-9&plan=pro&checkout=cancelled");
    // A journey-specific session never reuses the default flow's idempotency key.
    const key = String((sessionCall.init?.headers as Record<string, string>)["idempotency-key"] ?? "");
    expect(key).toMatch(/:[0-9a-f]{12}$/);
  });

  it("UX pack M-2: ignores off-origin / off-journey return URLs and keeps the billing defaults", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown, init?: RequestInit) => {
        const u = String(url);
        calls.push({ url: u, init });
        if (u.includes("/v1/prices/")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ id: "price_premium_test", unit_amount: 14999, currency: "usd", active: true, recurring: { interval: "month" } }),
          } as unknown as Response;
        }
        return { ok: true, status: 200, json: async () => ({ id: "cs_test_default", url: "https://checkout.stripe.com/c/cs_test_default" }) } as unknown as Response;
      }),
    );
    const { POST } = await import("../../app/api/billing/checkout/session/route");
    await POST(
      req({
        tenantId: T,
        planId: "premium",
        learnerId: "learner-9",
        termsAccepted: true,
        successUrl: "https://evil.example/onboarding/assessment",
        cancelUrl: "http://localhost/admin/district",
      }),
    );
    const sessionCall = calls.find((c) => c.url === "https://api.stripe.com/v1/checkout/sessions")!;
    const form = new URLSearchParams(String(sessionCall.init?.body));
    expect(form.get("success_url")).toContain("http://localhost/parent/billing/success?learnerId=learner-9&plan=premium");
    expect(form.get("cancel_url")).toContain("http://localhost/parent/billing/upgrade?learnerId=learner-9&plan=premium&canceled=1");
  });

  it("fails LOUD (502) and records a failed intent when Stripe rejects the request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        if (String(url).includes("/v1/prices/")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ id: "price_premium_test", unit_amount: 14999, currency: "usd", active: true, recurring: { interval: "month" } }),
          } as unknown as Response;
        }
        return {
          ok: false,
          status: 400,
          json: async () => ({ error: { message: "No such price: price_pro_test" } }),
        } as unknown as Response;
      }),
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
    delete process.env.STRIPE_PRICE_PRO_TRIAL30;
    delete process.env.STRIPE_PRICE_PREMIUM_TRIAL30;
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
    delete process.env.STRIPE_PRICE_PRO_TRIAL30;
    delete process.env.STRIPE_PRICE_PREMIUM_TRIAL30;
    process.env.STRIPE_PRICE_FAMILY = "price_family_legacy";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { POST } = await import("../../app/api/billing/checkout/session/route");
    const res = await POST(req({ tenantId: T, planId: "premium", learnerId: "learner-x", termsAccepted: true }));
    const body = await json(res);

    expect(res.status).toBe(503);
    expect(body.error?.code).toBe("STRIPE_PRICE_UNCONFIGURED");
    expect(body.error?.message).toMatch(/STRIPE_PRICE_PREMIUM_TRIAL30/);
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

describe("Aivo Focus add-on purchase kind", () => {
  const addonReq = (over: Record<string, unknown> = {}) =>
    req({ tenantId: T, purchaseKind: "addon", addOnId: "focus", learnerId: "liam", termsAccepted: true, ...over });

  /** ppl-sarah IS a seeded guardian of liam (guardian scoping is enforced). */
  const asGuardian = async () => {
    const { sealSession } = await import("../../lib/auth/cookie-crypto");
    currentCookie = await sealSession({ userId: "ppl-sarah", role: "parent", tenantId: T });
  };

  beforeEach(async () => {
    process.env.STRIPE_PRICE_FOCUS = "price_focus_test";
    process.env.AIVO_FEATURE_FOCUS_SESSIONS = "true";
    const { __resetWebTenantFlagCacheForTests } = await import("../services/tenant-flags");
    __resetWebTenantFlagCacheForTests();
  });

  it("creates a learner-scoped Focus checkout: catalog price env, addon metadata, NO trial, focus return URLs", async () => {
    await asGuardian();
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown, init?: RequestInit) => {
        calls.push({ url: String(url), init });
        return { ok: true, status: 200, json: async () => ({ id: "cs_focus_1", url: "https://checkout.stripe.com/c/cs_focus_1" }) } as unknown as Response;
      }),
    );
    const { POST } = await import("../../app/api/billing/checkout/session/route");
    const res = await POST(addonReq());
    const body = await json(res);
    expect(res.status).toBe(200);
    expect(body.data?.checkoutUrl).toContain("cs_focus_1");

    const sentBody = decodeURIComponent(String(calls[0].init?.body).replace(/\+/g, " "));
    expect(sentBody).toContain("price_focus_test");
    expect(sentBody).toContain("metadata[aivo_addon_id]=focus");
    expect(sentBody).toContain("metadata[aivo_purchase_kind]=addon");
    expect(sentBody).toContain("metadata[aivo_learner_id]=liam");
    expect(sentBody).toContain("metadata[aivo_catalog_version]=");
    expect(sentBody).not.toContain("trial_period_days"); // Focus has NO trial by catalog
    expect(sentBody).toContain("/parent/focus?learner=liam&purchase=success");
    expect(sentBody).toContain("/parent/focus?learner=liam&purchase=canceled");
    expect(sentBody).not.toContain("aivo_plan_id"); // never a plan purchase

    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    const rows = await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.gatewayRef, "cs_focus_1"));
    expect(rows).toHaveLength(1);
    expect(rows[0].plan).toBe("focus-addon|liam"); // descriptor, never a PlanId
    expect(rows[0].amountCents).toBe(999); // from the canonical add-on catalog
  });

  it("blocks a cross-rail duplicate with 'managed on <origin>' (one active paid rail per learner)", async () => {
    await asGuardian();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const db = await getDb();
    await db
      .insert(s.focusAddonEntitlements)
      .values({ tenantId: T, learnerId: "liam", addOnId: "focus", status: "active", origin: "google", externalRef: "gp_1" })
      .onConflictDoUpdate({
        target: [s.focusAddonEntitlements.tenantId, s.focusAddonEntitlements.learnerId, s.focusAddonEntitlements.addOnId],
        set: { status: "active", origin: "google", externalRef: "gp_1" },
      });
    try {
      const { POST } = await import("../../app/api/billing/checkout/session/route");
      const res = await POST(addonReq());
      const body = await json(res);
      expect(res.status).toBe(409);
      expect(body.error?.code).toBe("ADDON_ALREADY_ACTIVE");
      expect(body.error?.message).toContain("managed on google");
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      await db.delete(s.focusAddonEntitlements).where(eq(s.focusAddonEntitlements.learnerId, "liam"));
    }
  });

  it("fails LOUD when STRIPE_PRICE_FOCUS is unset; 404s a non-guardian caller", async () => {
    await asGuardian();
    delete process.env.STRIPE_PRICE_FOCUS;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { POST } = await import("../../app/api/billing/checkout/session/route");
    let res = await POST(addonReq());
    expect(res.status).toBe(503);
    expect((await json(res)).error?.code).toBe("STRIPE_PRICE_UNCONFIGURED");
    expect(fetchMock).not.toHaveBeenCalled();

    // parent-1 guards nobody — the learner is not revealed to exist.
    const { sealSession } = await import("../../lib/auth/cookie-crypto");
    currentCookie = await sealSession({ userId: "parent-1", role: "parent", tenantId: T, permissions: ["billing:manage"] });
    process.env.STRIPE_PRICE_FOCUS = "price_focus_test";
    res = await POST(addonReq());
    expect(res.status).toBe(404);
  });
});
