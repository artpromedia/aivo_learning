import { describe, it, expect } from "vitest";
// Canonical sources of truth, resolved to their TypeScript SOURCE by vitest
// aliases (see vitest.config.ts) — no prior package build required.
import {
  PLAN_CATALOG,
  ALL_PLAN_IDS as CANON_PLAN_IDS,
  ALL_TUTOR_KEYS,
  getDisplayPrice,
  getIncludedTutorSkusForPlan,
} from "@aivo/billing-entitlements";
import { TUTORS } from "@aivo/brand/tutors";
import { PLAN_REGISTRY, ALL_PLAN_IDS, ALL_TUTOR_PLAN_IDS, TUTOR_REGISTRY, TUTOR_COUNT } from "../registry";

/**
 * Drift gates: the help center's local registry snapshot MUST stay consistent
 * with the AIVO sources of truth. Tutor data is validated against @aivo/brand;
 * plan facts are validated field-by-field against the canonical 4-tier catalog
 * in @aivo/billing-entitlements (PLAN_CATALOG) — ids, prices, trial length,
 * card-required trial policy, weekly minutes, and tutor counts. Any help
 * article claim derived from PLAN_REGISTRY is therefore pinned to the same
 * catalog checkout charges from.
 */
describe("plan registry drift (vs @aivo/billing-entitlements PLAN_CATALOG)", () => {
  it("models exactly the canonical plan ids, in catalog order", () => {
    expect([...ALL_PLAN_IDS]).toEqual([...CANON_PLAN_IDS]);
    expect([...ALL_PLAN_IDS]).toEqual(["free", "pro", "premium", "enterprise"]);
  });

  for (const plan of PLAN_REGISTRY) {
    const canon = PLAN_CATALOG[plan.id];

    describe(plan.id, () => {
      it("matches the catalog price", () => {
        expect(plan.priceCents).toBe(canon.amountCents);
        // Paid per-learner tiers must show the catalog's display price verbatim.
        if (canon.pricingModel === "per_learner" && (canon.amountCents ?? 0) > 0) {
          expect(plan.priceLabel).toBe(getDisplayPrice(plan.id));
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

  it("paid trials are 30 days and REQUIRE a card (canonical policy: collected up front, not charged until trial end)", () => {
    const paid = PLAN_REGISTRY.filter((p) => p.trialDays > 0);
    expect(paid.map((p) => p.id)).toEqual(["pro", "premium"]);
    for (const plan of paid) {
      expect(plan.trialDays).toBe(30);
      expect(plan.trialCardRequired).toBe(true);
    }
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
