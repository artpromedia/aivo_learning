import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  ADDON_CATALOG,
  HOUSEHOLD_DISCOUNT_POLICY_VERSION,
  PLAN_CATALOG,
  getActiveHouseholdDiscountPolicy,
  listAmountCentsForPlan,
} from "@aivo/billing-entitlements";
import { getFamilyPricingViewModel, savingsRenderable, paidPlans } from "../family-pricing";
import { __resetServedBillingCatalogCacheForTests, ladderIsWellFormed } from "@/server/services/billing/publicCatalog";

/**
 * The public family-pricing view model is the single commercial story every
 * marketing surface tells. These tests pin its fail-closed contract against
 * the SERVED billing catalog: figures come only from the canonical catalog
 * and the served policy; disagreement degrades; absence renders nothing.
 */

const policy = getActiveHouseholdDiscountPolicy();
const servedPlans = () =>
  (["free", "pro", "premium", "enterprise"] as const).map((id) => {
    const def = PLAN_CATALOG[id];
    return {
      id,
      name: def.displayName,
      amountCents: def.amountCents,
      annualAmountCents: id === "pro" || id === "premium" ? listAmountCentsForPlan(id, "annual") : null,
      selfServeCheckout: def.selfServeCheckout,
      trialDays: def.trialDays,
      requiresPaymentMethodForTrial: def.requiresPaymentMethodForTrial,
    };
  });
const servedCatalog = (overrides: Record<string, unknown> = {}) => ({
  plans: servedPlans(),
  addons: [{ id: "focus", amountCents: ADDON_CATALOG.focus.amountCents, active: true, selfServeCheckout: true }],
  householdDiscountPolicy: {
    version: HOUSEHOLD_DISCOUNT_POLICY_VERSION,
    tiers: policy.tiers.map((t) => ({ ...t })),
  },
  ...overrides,
});

function stubFetch(body: unknown, status = 200) {
  const fn = vi.fn(async () => ({ ok: status < 400, status, json: async () => body }) as unknown as Response);
  return fn as unknown as typeof fetch;
}

const ENV_KEYS = ["BILLING_SVC_URL", "MARKETING_FLAGS", "NEXT_PUBLIC_APP_HOST", "AIVO_FEATURE_FOCUS_SESSIONS", "AIVO_KILL_FOCUS"] as const;
const saved: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};

beforeEach(() => {
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  process.env.BILLING_SVC_URL = "http://billing.test";
  delete process.env.MARKETING_FLAGS;
  delete process.env.AIVO_FEATURE_FOCUS_SESSIONS;
  delete process.env.AIVO_KILL_FOCUS;
  delete process.env.NEXT_PUBLIC_APP_HOST;
  __resetServedBillingCatalogCacheForTests();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.restoreAllMocks();
});

describe("getFamilyPricingViewModel — canonical plans", () => {
  it("renders Free/Pro/Premium from PLAN_CATALOG with catalog-formatted prices and plan-intent signup links", async () => {
    const vm = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(servedCatalog()), noCache: true } });
    expect(vm.degraded).toBe(false);
    expect(vm.plans.map((p) => p.id)).toEqual(["free", "pro", "premium"]);
    const pro = vm.plans.find((p) => p.id === "pro")!;
    expect(pro.displayPrice).toBe(`$${(PLAN_CATALOG.pro.amountCents! / 100).toFixed(2)}`);
    expect(vm.plans.find((p) => p.id === "free")!.displayPrice).toBe("$0");
    expect(pro.trialDays).toBe(PLAN_CATALOG.pro.trialDays);
    expect(pro.requiresCardForTrial).toBe(PLAN_CATALOG.pro.requiresPaymentMethodForTrial);
    expect(pro.signupHref).toBe("https://app.aivolearning.com/signup?plan=pro");
    expect(vm.plans.find((p) => p.id === "free")!.signupHref).toBe("https://app.aivolearning.com/signup?plan=free");
    expect(pro.featured).toBe(true);
    expect(vm.catalogVersion).toBe(PLAN_CATALOG.pro.version);
    expect(paidPlans(vm).map((p) => p.id)).toEqual(["pro", "premium"]);
  });

  it("never rounds: facts mirror the catalog (tutors, minutes, selectable subjects, trial)", async () => {
    const vm = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(servedCatalog()), noCache: true } });
    expect(vm.facts.freeWeeklyMinutes).toBe(PLAN_CATALOG.free.weeklyInstructionMinutes);
    expect(vm.facts.freeTutors).toBe(PLAN_CATALOG.free.includedTutors.length);
    expect(vm.facts.totalTutors).toBe(PLAN_CATALOG.premium.includedTutors.length);
    expect(vm.facts.proSelectableSubjects).toBe(PLAN_CATALOG.pro.selectableSubjectLimit);
    expect(vm.facts.trialDays).toBe(PLAN_CATALOG.pro.trialDays);
    expect(vm.facts.trialNeedsCard).toBe(false);
  });
});

describe("getFamilyPricingViewModel — served household policy", () => {
  it("served graduated ladder → active policy with the served version and tiers verbatim", async () => {
    const vm = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(servedCatalog()), noCache: true } });
    expect(vm.policyState).toBe("active");
    expect(vm.policy?.version).toBe(HOUSEHOLD_DISCOUNT_POLICY_VERSION);
    expect(vm.policy?.tiers).toEqual(policy.tiers.map((t) => ({ ...t })));
    expect(savingsRenderable(vm)).toBe(true);
  });

  it("served flat ladder (rollout off) → policyState flat and nothing numeric renders", async () => {
    const body = servedCatalog({
      householdDiscountPolicy: {
        version: "household-flat-list.v1",
        tiers: [{ paidLearnerPositionFrom: 1, paidLearnerPositionTo: null, percentageOff: 0 }],
      },
    });
    const vm = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(body), noCache: true } });
    expect(vm.policyState).toBe("flat");
    expect(savingsRenderable(vm)).toBe(false);
    expect(vm.degraded).toBe(false);
  });

  it("billing unreachable → policy null, plans still canonical, never a fabricated ladder", async () => {
    const vm = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch({ error: "down" }, 503), noCache: true } });
    expect(vm.policy).toBeNull();
    expect(vm.policyState).toBe("unavailable");
    expect(savingsRenderable(vm)).toBe(false);
    expect(vm.plans).toHaveLength(3);
    expect(vm.degraded).toBe(false);
  });

  it("billing unconfigured (no BILLING_SVC_URL) → same fail-closed shape", async () => {
    delete process.env.BILLING_SVC_URL;
    const vm = await getFamilyPricingViewModel({ read: { noCache: true } });
    expect(vm.policy).toBeNull();
    expect(vm.policyState).toBe("unavailable");
    expect(vm.plans).toHaveLength(3);
  });

  it("malformed policy (non-contiguous or out-of-range tiers) fails closed", async () => {
    const gap = servedCatalog({
      householdDiscountPolicy: {
        version: "x",
        tiers: [
          { paidLearnerPositionFrom: 1, paidLearnerPositionTo: 1, percentageOff: 0 },
          { paidLearnerPositionFrom: 3, paidLearnerPositionTo: null, percentageOff: 15 },
        ],
      },
    });
    const vm = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(gap), noCache: true } });
    expect(vm.policy).toBeNull();
    expect(vm.policyState).toBe("unavailable");

    const range = servedCatalog({
      householdDiscountPolicy: { version: "x", tiers: [{ paidLearnerPositionFrom: 1, paidLearnerPositionTo: null, percentageOff: 140 }] },
    });
    const vm2 = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(range), noCache: true } });
    expect(vm2.policy).toBeNull();
  });

  it("ladderIsWellFormed accepts the canonical ladder and rejects an open tier that is not last", () => {
    expect(ladderIsWellFormed(policy.tiers)).toBe(true);
    expect(
      ladderIsWellFormed([
        { paidLearnerPositionFrom: 1, paidLearnerPositionTo: null, percentageOff: 0 },
        { paidLearnerPositionFrom: 2, paidLearnerPositionTo: null, percentageOff: 15 },
      ]),
    ).toBe(false);
  });
});

describe("getFamilyPricingViewModel — cross-system drift degrades the surface", () => {
  it("a served price that disagrees with PLAN_CATALOG → degraded, no plans, no figures", async () => {
    const plans = servedPlans().map((p) => (p.id === "pro" ? { ...p, amountCents: 4999 } : p));
    const vm = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(servedCatalog({ plans })), noCache: true } });
    expect(vm.degraded).toBe(true);
    expect(vm.degradedReason).toBe("catalog_mismatch");
    expect(vm.plans).toEqual([]);
    expect(vm.policy).toBeNull();
    expect(vm.focus).toBeNull();
  });

  it("a served trial term that disagrees with PLAN_CATALOG → degraded (trial is a cross-system contract)", async () => {
    const plans = servedPlans().map((p) => (p.id === "premium" ? { ...p, trialDays: 30, requiresPaymentMethodForTrial: true } : p));
    const vm = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(servedCatalog({ plans })), noCache: true } });
    expect(vm.degraded).toBe(true);
    expect(vm.degradedReason).toBe("catalog_mismatch");
  });
});

describe("getFamilyPricingViewModel — annual availability", () => {
  it("is false by default even when billing serves annual amounts", async () => {
    const vm = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(servedCatalog()), noCache: true } });
    expect(vm.annualAvailable).toBe(false);
    expect(vm.plans.every((p) => p.annualAmountCents === null && p.annualDisplayPrice === null)).toBe(true);
  });

  it("stays false with the flag on and served annual amounts while signup checkout charges monthly only (UX pack M-2)", async () => {
    process.env.MARKETING_FLAGS = JSON.stringify({ "pricing.annual.enabled": true });
    const vm = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(servedCatalog()), noCache: true } });
    // The handoff cannot charge an annual interval, so no card may show one.
    expect(vm.annualAvailable).toBe(false);
    expect(vm.plans.every((p) => p.annualAmountCents === null && p.decision.charge.annualAmountCents === null)).toBe(true);
  });

  it("is true only with the flag on AND served canonical annual amounts for every paid plan AND annual checkout", async () => {
    process.env.MARKETING_FLAGS = JSON.stringify({ "pricing.annual.enabled": true });
    const vm = await getFamilyPricingViewModel({
      read: { fetchImpl: stubFetch(servedCatalog()), noCache: true },
      checkoutIntervals: ["monthly", "annual"],
    });
    expect(vm.annualAvailable).toBe(true);
    expect(vm.plans.find((p) => p.id === "pro")!.decision.charge.annualAmountCents).toBe(listAmountCentsForPlan("pro", "annual"));
    const pro = vm.plans.find((p) => p.id === "pro")!;
    expect(pro.annualAmountCents).toBe(listAmountCentsForPlan("pro", "annual"));
    expect(pro.annualDisplayPrice).toBe(`$${(listAmountCentsForPlan("pro", "annual") / 100).toFixed(2)}`);
    expect(vm.plans.find((p) => p.id === "free")!.annualAmountCents).toBeNull();
  });

  it("stays false when the flag is on but billing is unreachable or serves no annual amount", async () => {
    process.env.MARKETING_FLAGS = JSON.stringify({ "pricing.annual.enabled": true });
    const down = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch({}, 503), noCache: true }, checkoutIntervals: ["monthly", "annual"] });
    expect(down.annualAvailable).toBe(false);
    const plans = servedPlans().map((p) => (p.id === "premium" ? { ...p, annualAmountCents: null } : p));
    const partial = await getFamilyPricingViewModel({
      read: { fetchImpl: stubFetch(servedCatalog({ plans })), noCache: true },
      checkoutIntervals: ["monthly", "annual"],
    });
    expect(partial.annualAvailable).toBe(false);
  });
});

describe("getFamilyPricingViewModel — Aivo Focus add-on", () => {
  it("is absent unless the readiness flag is on", async () => {
    const vm = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(servedCatalog()), noCache: true } });
    expect(vm.focus).toBeNull();
  });

  it("hides an approved offer while Focus is off or globally suspended", async () => {
    process.env.MARKETING_FLAGS = JSON.stringify({ "focus.readiness": true });
    const read = { fetchImpl: stubFetch(servedCatalog()), noCache: true };
    expect((await getFamilyPricingViewModel({ read })).focus).toBeNull();
    process.env.AIVO_FEATURE_FOCUS_SESSIONS = "true";
    process.env.AIVO_KILL_FOCUS = "true";
    expect((await getFamilyPricingViewModel({ read })).focus).toBeNull();
  });

  it("requires checkout-ready billing evidence even when Focus is enabled", async () => {
    process.env.MARKETING_FLAGS = JSON.stringify({ "focus.readiness": true });
    process.env.AIVO_FEATURE_FOCUS_SESSIONS = "true";
    const unavailable = { fetchImpl: stubFetch({}, 503), noCache: true };
    expect((await getFamilyPricingViewModel({ read: unavailable })).focus).toBeNull();
    const addons = [{ id: "focus", active: true, selfServeCheckout: false, amountCents: ADDON_CATALOG.focus.amountCents }];
    const closed = { fetchImpl: stubFetch(servedCatalog({ addons })), noCache: true };
    expect((await getFamilyPricingViewModel({ read: closed })).focus).toBeNull();
  });

  it("renders from ADDON_CATALOG when approved and served with the same price; never as a plan", async () => {
    process.env.MARKETING_FLAGS = JSON.stringify({ "focus.readiness": true });
    process.env.AIVO_FEATURE_FOCUS_SESSIONS = "true";
    const vm = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(servedCatalog()), noCache: true } });
    expect(vm.focus).toMatchObject({
      id: "focus",
      name: ADDON_CATALOG.focus.displayName,
      amountCents: ADDON_CATALOG.focus.amountCents,
      displayPrice: `$${(ADDON_CATALOG.focus.amountCents / 100).toFixed(2)}`,
      learnMoreHref: "/focus",
    });
    expect(vm.plans.map((p) => p.id as string)).not.toContain("focus");
  });

  it("is absent when billing is reachable but does not serve the add-on at the catalog price", async () => {
    process.env.MARKETING_FLAGS = JSON.stringify({ "focus.readiness": true });
    process.env.AIVO_FEATURE_FOCUS_SESSIONS = "true";
    const noFocus = await getFamilyPricingViewModel({ read: { fetchImpl: stubFetch(servedCatalog({ addons: [] })), noCache: true } });
    expect(noFocus.focus).toBeNull();
    const wrongPrice = await getFamilyPricingViewModel({
      read: { fetchImpl: stubFetch(servedCatalog({ addons: [{ id: "focus", amountCents: 1299, active: true }] })), noCache: true },
    });
    expect(wrongPrice.focus).toBeNull();
  });
});
