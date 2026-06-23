/**
 * M4 billing surface flip — adapter shape reconciliation + transport fallback.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { adaptPlans, adaptSubscription } from "@/lib/api/wire/billing";
import { viaService } from "@/lib/api/wire/transport";

describe("billing adapters (billing-svc → frontend)", () => {
  it("maps the plan catalog, marking the current plan", () => {
    const out = adaptPlans(
      { plans: [{ id: "family", name: "Family", price: 39.99, features: ["a", "b"] }], addons: [] },
      "family",
    );
    expect(out[0]).toEqual({ id: "family", name: "Family", pricePerMonth: 39.99, features: ["a", "b"], current: true });
  });
  it("falls back unknown plan ids (e.g. 'enterprise') to a known PlanId", () => {
    expect(adaptPlans({ plans: [{ id: "enterprise", name: "E", price: 0, features: [] }], addons: [] })[0].id).toBe("family");
  });
  it("maps a subscription, deriving cancel_at_period_end", () => {
    const s = adaptSubscription({ tenantId: "family", plan: "family", status: "active", currentPeriodEnd: "2026-07-01", cancelAtPeriodEnd: true, paymentMethod: { brand: "visa", last4: "4242" } });
    expect(s.status).toBe("cancel_at_period_end");
    expect(s.renewsAt).toBe("2026-07-01");
    expect(s.paymentMethod?.last4).toBe("4242");
  });
  it("maps the un-seeded 'none/inactive' default to cancelled with no payment method", () => {
    const s = adaptSubscription({ tenantId: "t1", plan: "none", status: "inactive", currentPeriodEnd: null, cancelAtPeriodEnd: false, paymentMethod: null });
    expect(s.status).toBe("cancelled");
    expect(s.paymentMethod).toBeUndefined();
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
