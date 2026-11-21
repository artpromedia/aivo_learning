/**
 * M4 billing surface flip — adapter shape reconciliation + transport fallback.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { adaptPlans, adaptSubscription } from "@/lib/api/wire/billing";
import { viaService } from "@/lib/api/wire/transport";

describe("billing adapters (billing-svc → frontend)", () => {
  it("maps the canonical plan catalog (free/pro/premium/enterprise), marking the current plan", () => {
    const out = adaptPlans(
      {
        plans: [
          { id: "free", name: "Aivo Free", price: 0, features: [] },
          { id: "pro", name: "Aivo Pro", price: 119.00, features: ["a", "b"] },
          { id: "premium", name: "Aivo Premium", price: 149.99, features: [] },
          { id: "enterprise", name: "Aivo Enterprise", price: 0, features: [] },
        ],
        addons: [],
      },
      "pro",
    );
    // Canonical ids pass through untouched — no collapsing onto a stale union.
    expect(out.map((p) => p.id)).toEqual(["free", "pro", "premium", "enterprise"]);
    expect(out[1]).toMatchObject({ id: "pro", name: "Aivo Pro", pricePerMonth: 119.00, features: ["a", "b"], current: true });
  });
  it("carries the structured catalog fields through (or backfills them from @aivo/billing-entitlements)", () => {
    // Wire WITH structured fields → passed through verbatim.
    const [withFields] = adaptPlans({
      plans: [{
        id: "pro", name: "Aivo Pro", price: 119.00, features: [],
        amountCents: 11900, priceLabel: "$119.00/learner/month", interval: "month",
        trialDays: 30, requiresPaymentMethodForTrial: true,
        weeklyInstructionMinutes: null, learnerLimit: 3,
        includedTutors: ["sage", "nova"], selfServeCheckout: true,
      }],
      addons: [],
    });
    expect(withFields.amountCents).toBe(11900);
    expect(withFields.priceLabel).toBe("$119.00/learner/month");
    expect(withFields.trialDays).toBe(30);
    expect(withFields.requiresPaymentMethodForTrial).toBe(true);
    expect(withFields.learnerLimit).toBe(3);
    expect(withFields.selfServeCheckout).toBe(true);
    // Wire WITHOUT the structured fields (older billing-svc) → canonical catalog values.
    const [backfilled] = adaptPlans({ plans: [{ id: "free", name: "Aivo Free", price: 0, features: [] }], addons: [] });
    expect(backfilled.amountCents).toBe(0);
    expect(backfilled.trialDays).toBe(0);
    expect(backfilled.weeklyInstructionMinutes).toBe(60);
    expect(backfilled.selfServeCheckout).toBe(false);
  });
  it("normalizes legacy stored plan ids like normalizeStoredPlan (family→premium, district→enterprise)", () => {
    const ids = (raw: string) =>
      adaptPlans({ plans: [{ id: raw, name: "X", price: 0, features: [] }], addons: [] })[0].id;
    expect(ids("family")).toBe("premium"); // grandfathered all-access
    expect(ids("single")).toBe("premium");
    expect(ids("district")).toBe("enterprise");
    expect(ids("school")).toBe("enterprise");
  });
  it("maps a subscription, deriving cancel_at_period_end", () => {
    const s = adaptSubscription({ tenantId: "family", plan: "premium", status: "active", currentPeriodEnd: "2026-07-01", cancelAtPeriodEnd: true, paymentMethod: { brand: "visa", last4: "4242" } });
    expect(s.plan).toBe("premium");
    expect(s.status).toBe("cancel_at_period_end");
    expect(s.renewsAt).toBe("2026-07-01");
    expect(s.paymentMethod?.last4).toBe("4242");
  });
  it("preserves 'trialing' as a distinct status with trial dates + card on file — never collapsed into active", () => {
    const s = adaptSubscription({
      tenantId: "t1", plan: "pro", status: "trialing", paymentStatus: null,
      currentPeriodEnd: "2026-08-01", cancelAtPeriodEnd: false,
      trialEndsAt: "2026-08-01", trialStartedAt: "2026-07-02",
      paymentMethod: { brand: "visa", last4: "4242" },
    });
    expect(s.status).toBe("trialing");
    expect(s.trialEndsAt).toBe("2026-08-01");
    expect(s.trialStartedAt).toBe("2026-07-02");
    expect(s.paymentMethod).toEqual({ brand: "visa", last4: "4242" });
  });
  it("carries paymentStatus through for the payment-failed banner", () => {
    const s = adaptSubscription({ tenantId: "t1", plan: "pro", status: "active", paymentStatus: "failed", currentPeriodEnd: null, cancelAtPeriodEnd: false, paymentMethod: null });
    expect(s.status).toBe("active");
    expect(s.paymentStatus).toBe("failed");
  });
  it("maps the un-seeded 'none/inactive' default to free + cancelled with no payment method", () => {
    const s = adaptSubscription({ tenantId: "t1", plan: "none", status: "inactive", currentPeriodEnd: null, cancelAtPeriodEnd: false, paymentMethod: null });
    expect(s.plan).toBe("free"); // never subscribed → the free tier, not a paid plan
    expect(s.status).toBe("cancelled");
    expect(s.paymentMethod).toBeNull();
  });
});

describe("viaService transport", () => {
  const originalFixtureFallback = process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK;

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalFixtureFallback === undefined) {
      delete process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK;
    } else {
      process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK = originalFixtureFallback;
    }
  });
  const fb = () => Promise.resolve({ status: "success" as const, data: ["FIXTURE"] });

  it("surfaces service-unconfigured errors by default", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "SERVICE_UNCONFIGURED" } }), { status: 503 })));
    const r = await viaService("billing", "/x", (w: string[]) => w, fb);
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SERVICE_UNCONFIGURED");
  });
  it("surfaces network failures by default", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
    const r = await viaService("billing", "/x", (w: string[]) => w, fb);
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SERVICE_UNREACHABLE");
  });
  it("falls back to the fixture only when explicitly enabled", async () => {
    process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK = "true";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "SERVICE_UNCONFIGURED" } }), { status: 503 })));
    expect(await viaService("billing", "/x", (w: string[]) => w, fb)).toEqual({ status: "success", data: ["FIXTURE"] });
  });
  it("adapts a successful service response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ n: 2 }), { status: 200 })));
    const numFb = () => Promise.resolve({ status: "success" as const, data: 0 });
    expect(await viaService("billing", "/x", (w: { n: number }) => w.n * 10, numFb)).toEqual({ status: "success", data: 20 });
  });
  it("surfaces a real error (non-503) instead of masking it with the fixture", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 500 })));
    const r = await viaService("billing", "/x", (w: unknown) => w, fb);
    expect(r.status).toBe("error");
  });
});
