import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BASELINE_CONSUMER_OFFER_VERSION,
  FAMILY_OFFER_2026_11_VERSION,
} from "@aivo/billing-entitlements";
import {
  getFamilyPricingViewModel,
  servedMatchesCanonical,
} from "../family-pricing";
import {
  fetchSignupPlans,
  isStaleOfferError,
  startSignupCheckout,
  wirePlansMatchCanonical,
} from "@/lib/api/signupPlan";
import { toLearnerPlanInfo } from "@/server/services/billing/learnerPlanReads";
import { BFF_ALLOWLIST } from "@/lib/services/bff-allowlist";

const SERVED_2026_11_PLANS = [
  {
    id: "free",
    name: "Aivo Free",
    offerVersion: FAMILY_OFFER_2026_11_VERSION,
    amountCents: 0,
    trialDays: 0,
    requiresPaymentMethodForTrial: false,
    selfServeCheckout: false,
    trialPromotable: false,
  },
  {
    id: "pro",
    name: "Aivo Pro",
    offerVersion: FAMILY_OFFER_2026_11_VERSION,
    amountCents: 11900,
    annualAmountCents: 119000,
    trialDays: 14,
    requiresPaymentMethodForTrial: false,
    selfServeCheckout: true,
    trialPromotable: false,
  },
  {
    id: "premium",
    name: "Aivo Premium",
    offerVersion: FAMILY_OFFER_2026_11_VERSION,
    amountCents: 14999,
    annualAmountCents: 149990,
    trialDays: 14,
    requiresPaymentMethodForTrial: false,
    selfServeCheckout: true,
    trialPromotable: false,
  },
  {
    id: "enterprise",
    name: "Aivo Enterprise",
    offerVersion: FAMILY_OFFER_2026_11_VERSION,
    amountCents: null,
    pricingModel: "contract",
    trialDays: 0,
    requiresPaymentMethodForTrial: false,
    selfServeCheckout: false,
  },
];

describe("2026-11-21.1 versioned consumer offer frontend integration", () => {
  const originalOfferEnv = process.env.AIVO_CONSUMER_OFFER_VERSION;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalOfferEnv === undefined) delete process.env.AIVO_CONSUMER_OFFER_VERSION;
    else process.env.AIVO_CONSUMER_OFFER_VERSION = originalOfferEnv;
  });

  it("family-pricing accepts a served 2026-11-21.1 catalog and projects its prices, seats, Homework Helper, and IEP cadence", async () => {
    const served = { offerVersion: FAMILY_OFFER_2026_11_VERSION, plans: SERVED_2026_11_PLANS };
    expect(servedMatchesCanonical(served)).toBe(true);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(served), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const vm = await getFamilyPricingViewModel({
      read: { baseUrl: "https://billing.internal", fetchImpl: fetchMock as typeof fetch, noCache: true },
    });

    expect(vm.degraded).toBe(false);
    expect(vm.catalogVersion).toBe(FAMILY_OFFER_2026_11_VERSION);
    expect(vm.offerVersion).toBe(FAMILY_OFFER_2026_11_VERSION);

    const free = vm.plans.find((p) => p.id === "free")!;
    const pro = vm.plans.find((p) => p.id === "pro")!;
    const premium = vm.plans.find((p) => p.id === "premium")!;

    expect(free.seats).toEqual({ parent: 2, caregiver: 0, therapist: 0, teacher: 0 });
    expect(free.decision.homeworkAllowance).toEqual({ kind: "not_included" });
    expect(free.decision.iepReportCadence).toBe("none");

    expect(pro.amountCents).toBe(11900);
    expect(pro.displayPrice).toBe("$119.00");
    expect(pro.seats).toEqual({ parent: 2, caregiver: 1, therapist: 0, teacher: 0 });
    expect(pro.decision.homeworkAllowance).toEqual({ kind: "monthly_cap", minutesPerMonth: 120 });
    expect(pro.decision.iepReportCadence).toBe("monthly");
    expect(pro.trialPromotable).toBe(false);

    expect(premium.amountCents).toBe(14999);
    expect(premium.displayPrice).toBe("$149.99");
    expect(premium.seats).toEqual({ parent: 2, caregiver: 3, therapist: 1, teacher: 1 });
    expect(premium.decision.homeworkAllowance).toEqual({ kind: "unlimited" });
    expect(premium.decision.iepReportCadence).toBe("weekly");
  });

  it("family-pricing degrades fail-closed when a served 2026-11-21.1 catalog has tampered amounts or unknown offerVersion", async () => {
    const tampered = {
      offerVersion: FAMILY_OFFER_2026_11_VERSION,
      plans: SERVED_2026_11_PLANS.map((p) => (p.id === "pro" ? { ...p, amountCents: 9900 } : p)),
    };
    expect(servedMatchesCanonical(tampered)).toBe(false);

    const unknownOffer = {
      offerVersion: "2099-01-01.1",
      plans: SERVED_2026_11_PLANS.map((p) => ({ ...p, offerVersion: "2099-01-01.1" })),
    };
    expect(servedMatchesCanonical(unknownOffer)).toBe(false);

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(tampered), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const vm = await getFamilyPricingViewModel({
      read: { baseUrl: "https://billing.internal", fetchImpl: fetchMock as typeof fetch, noCache: true },
    });
    expect(vm.degraded).toBe(true);
    expect(vm.degradedReason).toBe("catalog_mismatch");
  });

  it("signupPlan validates 2026-11-21.1 served plans, forwards offerVersion, and surfaces 409 offer.stale", async () => {
    expect(wirePlansMatchCanonical(SERVED_2026_11_PLANS)).toBe(true);
    expect(
      wirePlansMatchCanonical(
        SERVED_2026_11_PLANS.map((p) => (p.id === "pro" ? { ...p, amountCents: 3999 } : p)),
      ),
    ).toBe(false);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ plans: SERVED_2026_11_PLANS }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const fetched = await fetchSignupPlans();
    expect(fetched.live).toBe(true);
    expect(fetched.consistency).toBe("live");
    expect(fetched.offerVersion).toBe(FAMILY_OFFER_2026_11_VERSION);
    expect(fetched.plans.find((p) => p.id === "pro")?.amountCents).toBe(11900);

    const checkoutSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: "This plan's terms have changed. Review the current terms before continuing.",
          code: "offer.stale",
          requestedOfferVersion: BASELINE_CONSUMER_OFFER_VERSION,
          offerVersion: FAMILY_OFFER_2026_11_VERSION,
          plan: { id: "pro", amountCents: 11900 },
        }),
        { status: 409, headers: { "content-type": "application/json" } },
      ),
    );
    const res = await startSignupCheckout({
      tenantId: "tenant-1",
      planId: "pro",
      learnerId: "learner-1",
      offerVersion: BASELINE_CONSUMER_OFFER_VERSION,
      successUrl: "/onboarding?step=done",
      cancelUrl: "/onboarding?step=plan",
    });
    expect(checkoutSpy).toHaveBeenCalledTimes(1);
    const sentBody = JSON.parse(String(checkoutSpy.mock.calls[0]?.[1]?.body ?? "{}"));
    expect(sentBody.offerVersion).toBe(BASELINE_CONSUMER_OFFER_VERSION);
    expect(isStaleOfferError(res)).toBe(true);
    expect(res.status === "error" ? res.error?.details : undefined).toMatchObject({
      requestedOfferVersion: BASELINE_CONSUMER_OFFER_VERSION,
      offerVersion: FAMILY_OFFER_2026_11_VERSION,
    });
  });

  it("toLearnerPlanInfo resolves canonical 2026-11-21.1 paid stamps and Free acquisition terms", () => {
    const freeInfo = toLearnerPlanInfo("learner-free", null);
    expect(freeInfo.planId).toBe("free");
    expect(freeInfo.offerVersion).toBe(BASELINE_CONSUMER_OFFER_VERSION);
    expect(freeInfo.offerVersionBasis).toBe("acquisition");
    expect(freeInfo.collaborationLimits).toEqual({ parent: 2, caregiver: 0, therapist: 0, teacher: 0 });
    expect(freeInfo.homeworkHelper?.access).toBe("unavailable");
    expect(freeInfo.parentIepReport?.access).toBe("unavailable");

    const baseRow = {
      id: "row-1",
      tenantId: "tenant-1",
      learnerId: "learner-paid",
      planId: "pro",
      status: "active",
      subscriptionId: "sub-1",
      gatewayRef: "cs_1",
      selectedSubjects: ["science", "coding"],
      source: "stripe",
      effectiveAt: new Date("2026-09-01T00:00:00Z"),
      canceledAt: null,
      createdAt: new Date("2026-09-01T00:00:00Z"),
      updatedAt: new Date("2026-09-01T00:00:00Z"),
    };

    const stampedPro = toLearnerPlanInfo("learner-paid", {
      ...baseRow,
      planVersion: FAMILY_OFFER_2026_11_VERSION,
    });
    expect(stampedPro.offerVersion).toBe(FAMILY_OFFER_2026_11_VERSION);
    expect(stampedPro.offerVersionBasis).toBe("stamped");
    expect(stampedPro.amountCents).toBe(11900);
    expect(stampedPro.priceLabel).toBe("$119/learner/month");
    expect(stampedPro.homeworkHelper?.monthlyActiveSeconds).toBe(7200);
    expect(stampedPro.parentIepReport).toEqual({ access: "included", cadence: "monthly" });

    const stampedPremium = toLearnerPlanInfo("learner-paid-2", {
      ...baseRow,
      learnerId: "learner-paid-2",
      planId: "premium",
      planVersion: FAMILY_OFFER_2026_11_VERSION,
    });
    expect(stampedPremium.offerVersion).toBe(FAMILY_OFFER_2026_11_VERSION);
    expect(stampedPremium.amountCents).toBe(14999);
    expect(stampedPremium.priceLabel).toBe("$149.99/learner/month");
    expect(stampedPremium.homeworkHelper?.access).toBe("unlimited");
    expect(stampedPremium.parentIepReport).toEqual({ access: "included", cadence: "weekly" });
  });

  it("BFF_ALLOWLIST includes all four family-svc parent IEP report routes", () => {
    const patterns = new Set(BFF_ALLOWLIST.family.map((r) => `${r.method} ${r.pattern}`));
    expect(patterns.has("GET /api/family/learners/:param/iep-access")).toBe(true);
    expect(patterns.has("GET /api/family/learners/:param/iep-reports")).toBe(true);
    expect(patterns.has("GET /api/family/learners/:param/iep-reports/:param")).toBe(true);
    expect(patterns.has("GET /api/family/learners/:param/iep-reports/:param/export")).toBe(true);
  });
});
