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
          { id: "free", name: "AIVO Free", price: 0, features: [] },
          { id: "pro", name: "AIVO Pro", price: 39.99, features: ["a", "b"] },
          { id: "premium", name: "AIVO Premium", price: 59.99, features: [] },
          { id: "enterprise", name: "AIVO Enterprise", price: 0, features: [] },
        ],
        addons: [],
      },
      "pro",
    );
    // Canonical ids pass through untouched — no collapsing onto a stale union.
    expect(out.map((p) => p.id)).toEqual(["free", "pro", "premium", "enterprise"]);
    expect(out[1]).toEqual({ id: "pro", name: "AIVO Pro", pricePerMonth: 39.99, features: ["a", "b"], current: true });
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
  it("maps the un-seeded 'none/inactive' default to free + cancelled with no payment method", () => {
    const s = adaptSubscription({ tenantId: "t1", plan: "none", status: "inactive", currentPeriodEnd: null, cancelAtPeriodEnd: false, paymentMethod: null });
    expect(s.plan).toBe("free"); // never subscribed → the free tier, not a paid plan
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
