import { describe, it, expect } from "vitest";
// Canonical sources of truth, resolved to their TypeScript SOURCE by vitest
// aliases (see vitest.config.ts) — no prior package build required.
import {
  FAMILY_TRIAL,
  FAMILY_TRIAL_OFFER_VERSION,
  PLAN_CATALOG,
  ALL_PLAN_IDS as CANON_PLAN_IDS,
  ADDON_CATALOG,
  ALL_ADDON_IDS as CANON_ADDON_IDS,
  ALL_TUTOR_KEYS,
  displayPriceForOffer,
  getAddOnDisplayPrice,
  getIncludedTutorSkusForPlan,
  planCatalogForOffer,
} from "@aivo/billing-entitlements";
import { TUTORS } from "@aivo/brand/tutors";
import {
  PLAN_REGISTRY,
  ALL_PLAN_IDS,
  ALL_TUTOR_PLAN_IDS,
  ADDON_REGISTRY,
  ALL_ADDON_IDS,
  TUTOR_REGISTRY,
  TUTOR_COUNT,
} from "../registry";

/**
 * Drift gates: the help center's local registry snapshot MUST stay consistent
 * with the AIVO sources of truth. Tutor data is validated against @aivo/brand;
 * plan facts are validated field-by-field against the canonical 2026-11-22.1
 * family offer catalog in @aivo/billing-entitlements — ids, prices, trial
 * length, card-required trial policy, weekly minutes, and tutor counts. Any
 * help article claim derived from PLAN_REGISTRY is therefore pinned to the
 * same catalog checkout charges from.
 */
const ACTIVE_OFFER_CATALOG = planCatalogForOffer(FAMILY_TRIAL_OFFER_VERSION);

describe("plan registry drift (vs @aivo/billing-entitlements 2026-11-22.1 offer)", () => {
  it("models exactly the canonical plan ids, in catalog order", () => {
    expect([...ALL_PLAN_IDS]).toEqual([...CANON_PLAN_IDS]);
    expect([...ALL_PLAN_IDS]).toEqual(["free", "pro", "premium", "enterprise"]);
  });

  for (const plan of PLAN_REGISTRY) {
    const canon = ACTIVE_OFFER_CATALOG[plan.id];

    describe(plan.id, () => {
      it("matches the catalog price", () => {
        expect(plan.priceCents).toBe(canon.amountCents);
        // Paid per-learner tiers must show the catalog's display price verbatim.
        if (canon.pricingModel === "per_learner" && (canon.amountCents ?? 0) > 0) {
          expect(plan.priceLabel).toBe(displayPriceForOffer(plan.id, FAMILY_TRIAL_OFFER_VERSION));
        }
        // Contract tiers must not display a number at all.
        if (canon.pricingModel === "contract") {
          expect(plan.priceCents).toBeNull();
          expect(plan.priceLabel).not.toMatch(/\d/);
        }
      });

      it("matches the catalog trial policy (length + card-required)", () => {
        expect(plan.trialDays).toBe(canon.trialDays);
        expect(plan.trialCardRequired).toBe(canon.requiresPaymentMethodForTrial);
      });

      it("matches the catalog weekly-minutes allowance", () => {
        expect(plan.weeklyInstructionMinutes).toBe(canon.weeklyInstructionMinutes);
        expect(plan.weeklyUsageLimited).toBe(canon.weeklyInstructionMinutes != null);
      });

      it("matches the catalog tutor counts", () => {
        expect(plan.includedTutorCount).toBe(canon.includedTutors.length);
        expect(plan.includesAllTutors).toBe(canon.includedTutors.length === ALL_TUTOR_KEYS.length);
      });

      it("matches the catalog audience (self-serve vs contact-sales)", () => {
        expect(plan.selfServe).toBe(canon.audience === "consumer");
      });
    });
  }

  it("opt-in family trials are 30 days with NO card required and do not auto-renew (catalog v2026-11-22.1)", () => {
    const trialEligible = PLAN_REGISTRY.filter((p) => p.familyTrialDays > 0);
    expect(trialEligible.map((p) => p.id)).toEqual(["pro", "premium"]);
    for (const plan of trialEligible) {
      expect(plan.trialDays).toBe(0);
      expect(plan.familyTrialDays).toBe(FAMILY_TRIAL.durationDays);
      expect(plan.familyTrialDays).toBe(30);
      expect(plan.trialCardRequired).toBe(FAMILY_TRIAL.requiresPaymentMethod);
      expect(plan.trialCardRequired).toBe(false);
    }
    expect(FAMILY_TRIAL.autoRenews).toBe(false);
    expect(FAMILY_TRIAL.nextPlan).toBe("free");
    // Free never needs a card, in both the registry and the catalog.
    const free = PLAN_REGISTRY.find((p) => p.id === "free")!;
    expect(free.trialCardRequired).toBe(false);
    expect(PLAN_CATALOG.free.requiresPaymentMethodForTrial).toBe(false);
  });

  it("the all-tutor tiers resolve to all 14 tutors in the canonical SKU mapping", () => {
    expect(ALL_TUTOR_PLAN_IDS).toEqual(["premium", "enterprise"]);
    for (const id of ALL_TUTOR_PLAN_IDS) {
      expect(getIncludedTutorSkusForPlan(id).length).toBe(ALL_TUTOR_KEYS.length);
      expect(getIncludedTutorSkusForPlan(id).length).toBe(14);
    }
  });
});

/**
 * Add-on drift gates: the help center's AIVO Focus facts MUST stay pinned to
 * the canonical add-on catalog (@aivo/billing-entitlements ADDON_CATALOG) —
 * the same source self-serve checkout charges from. Add-ons are never plans:
 * they must not appear in the plan registry and never change learning content.
 */
describe("add-on registry drift (vs @aivo/billing-entitlements ADDON_CATALOG)", () => {
  it("models exactly the canonical add-on ids", () => {
    expect([...ALL_ADDON_IDS]).toEqual([...CANON_ADDON_IDS]);
    expect([...ALL_ADDON_IDS]).toEqual(["focus"]);
  });

  it("add-ons never leak into the plan registry (never a tier)", () => {
    for (const addOn of ADDON_REGISTRY) {
      expect(ALL_PLAN_IDS as readonly string[]).not.toContain(addOn.id);
    }
  });

  for (const addOn of ADDON_REGISTRY) {
    const canon = ADDON_CATALOG[addOn.id];

    describe(addOn.id, () => {
      it("matches the catalog price (cents + display label)", () => {
        expect(addOn.priceCents).toBe(canon.amountCents);
        expect(addOn.priceLabel).toBe(getAddOnDisplayPrice(addOn.id)); // "$9.99/learner/month"
        expect(addOn.name).toBe(canon.displayName.replace(/\bAIVO\b/g, "Aivo"));
        // Per-learner monthly is what every "per learner/month" claim rests on.
        expect(canon.pricingModel).toBe("per_learner");
        expect(canon.billingInterval).toBe("month");
      });

      it("matches the catalog trial policy (no trial)", () => {
        expect(addOn.trialDays).toBe(canon.trialDays);
        expect(canon.trialDays).toBe(0);
        expect(canon.requiresPaymentMethodForTrial).toBe(false);
      });

      it("matches the catalog eligibility (Free/Pro/Premium + enterprise contract)", () => {
        expect([...addOn.eligibleBasePlans]).toEqual([...canon.eligibleBasePlans]);
        expect([...addOn.eligibleBasePlans]).toEqual(["free", "pro", "premium"]);
        expect(addOn.enterpriseContractEligible).toBe(canon.enterpriseContractEligible);
      });

      it("matches the catalog audience (self-serve) and content neutrality", () => {
        expect(addOn.selfServe).toBe(canon.selfServeCheckout && canon.active);
        // Structural guarantee on BOTH sides: an add-on never changes content.
        expect(addOn.changesLearningContent).toBe(false);
        expect(canon.doesNotModifyContentEntitlements).toBe(true);
      });
    });
  }
});

describe("tutor registry drift", () => {
  it("has exactly 14 tutors matching the canonical keys", () => {
    expect(TUTOR_COUNT).toBe(14);
    expect(TUTOR_REGISTRY.map((t) => t.key).sort()).toEqual([...ALL_TUTOR_KEYS].sort());
    expect(TUTOR_REGISTRY.map((t) => t.key).sort()).toEqual(Object.keys(TUTORS).sort());
  });

  it("each tutor's name, domain, and emoji match @aivo/brand", () => {
    for (const t of TUTOR_REGISTRY) {
      const canon = (TUTORS as Record<string, { name: string; domain: string; icon: string }>)[t.key];
      expect(canon, `tutor ${t.key} exists in brand`).toBeTruthy();
      expect(t.name).toBe(canon.name);
      expect(t.domain).toBe(canon.domain);
      expect(t.emoji).toBe(canon.icon);
    }
  });
});
