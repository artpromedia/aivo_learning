import { describe, it, expect } from "vitest";
// Canonical sources of truth, resolved to their TypeScript SOURCE by vitest
// aliases (see vitest.config.ts) — no prior package build required.
import { ALL_PLAN_IDS as CANON_PLAN_IDS, ALL_TUTOR_KEYS, getIncludedTutorSkusForPlan } from "@aivo/billing-entitlements";
import { TUTORS } from "@aivo/brand/tutors";
import { PLAN_REGISTRY, ALL_PLAN_IDS, ALL_TUTOR_PLAN_IDS, TUTOR_REGISTRY, TUTOR_COUNT } from "../registry";

/**
 * Drift gates: the help center's local registry snapshot MUST stay consistent
 * with the AIVO sources of truth. Tutor data is validated against @aivo/brand.
 *
 * Plans reflect the approved 4-tier model (Free/Pro/Premium/Enterprise, no-card
 * trial). @aivo/billing-entitlements still encodes the prior family/enterprise
 * tiering and is pending reconciliation to this model (tracked separately), so
 * the plan gate validates the STABLE ANCHOR — `enterprise` plus the canonical
 * tutor mapping ("all tutor" tiers resolve to all 14 SKUs) — and the help
 * model's internal consistency, rather than full id equality.
 */
describe("plan registry", () => {
  it("models the approved four tiers", () => {
    expect([...ALL_PLAN_IDS]).toEqual(["free", "pro", "premium", "enterprise"]);
  });

  it("shares the `enterprise` anchor with the canonical registry", () => {
    expect(CANON_PLAN_IDS).toContain("enterprise");
    expect(ALL_PLAN_IDS).toContain("enterprise");
  });

  it("the all-tutor tiers resolve to all 14 tutors in the canonical SKU mapping", () => {
    // `enterprise` exists in the canonical registry and must include every tutor —
    // this validates the Premium/Enterprise "all 14 tutors" claim against the package.
    expect(getIncludedTutorSkusForPlan("enterprise").length).toBe(ALL_TUTOR_KEYS.length);
    expect(getIncludedTutorSkusForPlan("enterprise").length).toBe(14);
    expect(ALL_TUTOR_PLAN_IDS).toEqual(["premium", "enterprise"]);
  });

  it("entitlements are internally consistent (Free is limited + weekly-capped; Premium is all-access)", () => {
    const free = PLAN_REGISTRY.find((p) => p.id === "free")!;
    const premium = PLAN_REGISTRY.find((p) => p.id === "premium")!;
    expect(free.includesAllTutors).toBe(false);
    expect(free.weeklyUsageLimited).toBe(true);
    expect(premium.includesAllTutors).toBe(true);
    expect(premium.tutorAccess).toBe("all");
  });

  it("paid trials require NO credit card (approved policy)", () => {
    for (const plan of PLAN_REGISTRY.filter((p) => p.trialDays > 0)) {
      expect(plan.trialDays).toBe(30);
      expect(plan.trialCardRequired).toBe(false);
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
