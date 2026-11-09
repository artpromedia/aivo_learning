/**
 * UX pack 2026-10-19 (M-2): the onboarding plan step must not render a price
 * the public pricing surface would refuse to show. A served billing catalog
 * whose economics disagree with PLAN_CATALOG is reported as
 * `catalog_mismatch` (the views fall back to the canonical catalog and the
 * UI withholds paid figures), mirroring family-pricing's degrade rule.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL_PLAN_IDS, PLAN_CATALOG } from "@aivo/billing-entitlements";
import { fetchSignupPlans, wirePlansMatchCanonical, type PlanWire } from "./signupPlan";

const servedWire = (): PlanWire[] =>
  ALL_PLAN_IDS.map((id) => ({
    id,
    name: PLAN_CATALOG[id].displayName,
    amountCents: PLAN_CATALOG[id].amountCents,
    trialDays: PLAN_CATALOG[id].trialDays,
    requiresPaymentMethodForTrial: PLAN_CATALOG[id].requiresPaymentMethodForTrial,
    pricingModel: PLAN_CATALOG[id].pricingModel,
  }));

const respond = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("wirePlansMatchCanonical", () => {
  it("accepts a served catalog that agrees with PLAN_CATALOG", () => {
    expect(wirePlansMatchCanonical(servedWire())).toBe(true);
  });

  it("rejects a disagreeing price, trial length or card policy, or a missing family plan", () => {
    const priced = servedWire().map((p) => (p.id === "pro" ? { ...p, amountCents: (PLAN_CATALOG.pro.amountCents ?? 0) + 100 } : p));
    expect(wirePlansMatchCanonical(priced)).toBe(false);
    const trial = servedWire().map((p) => (p.id === "premium" ? { ...p, trialDays: PLAN_CATALOG.premium.trialDays + 16 } : p));
    expect(wirePlansMatchCanonical(trial)).toBe(false);
    const card = servedWire().map((p) => (p.id === "pro" ? { ...p, requiresPaymentMethodForTrial: !PLAN_CATALOG.pro.requiresPaymentMethodForTrial } : p));
    expect(wirePlansMatchCanonical(card)).toBe(false);
    expect(wirePlansMatchCanonical(servedWire().filter((p) => p.id !== "free"))).toBe(false);
  });

  it("does not hold unrendered fields against the served catalog", () => {
    const partial = servedWire().map(({ id }) => ({ id }));
    expect(wirePlansMatchCanonical(partial)).toBe(true);
  });
});

describe("fetchSignupPlans consistency", () => {
  it("live when billing serves a consistent catalog", async () => {
    fetchMock.mockResolvedValue(respond(200, { plans: servedWire() }));
    const res = await fetchSignupPlans();
    expect(res).toMatchObject({ live: true, consistency: "live" });
  });

  it("catalog_mismatch when billing serves disagreeing economics — canonical views, never the served price", async () => {
    const drift = servedWire().map((p) => (p.id === "pro" ? { ...p, amountCents: 4999 } : p));
    fetchMock.mockResolvedValue(respond(200, { plans: drift }));
    const res = await fetchSignupPlans();
    expect(res.consistency).toBe("catalog_mismatch");
    expect(res.live).toBe(false);
    expect(res.plans.find((p) => p.id === "pro")?.amountCents).toBe(PLAN_CATALOG.pro.amountCents);
  });

  it("catalog_fallback when billing is unreadable", async () => {
    fetchMock.mockResolvedValue(respond(503, {}));
    const res = await fetchSignupPlans();
    expect(res).toMatchObject({ live: false, consistency: "catalog_fallback" });
  });
});
