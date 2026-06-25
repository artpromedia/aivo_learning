import { describe, it, expect } from "vitest";
// Canonical sources of truth, resolved to their TypeScript SOURCE by vitest
// aliases (see vitest.config.ts) — no prior package build required.
import { ALL_PLAN_IDS as CANON_PLAN_IDS, ALL_TUTOR_KEYS, getIncludedTutorSkusForPlan } from "@aivo/billing-entitlements";
import { TUTORS } from "@aivo/brand/tutors";
import { PLAN_REGISTRY, ALL_PLAN_IDS, TUTOR_REGISTRY, TUTOR_COUNT } from "../registry";

/**
 * Drift gates: the help center's local registry snapshot MUST match the AIVO
 * sources of truth. If billing or tutor data changes upstream, these fail and the
 * snapshot must be updated — help content never silently drifts from the product.
 */
describe("plan registry drift", () => {
  it("matches the canonical plan ids exactly (family, enterprise — no Free/Pro/Premium)", () => {
    expect([...ALL_PLAN_IDS].sort()).toEqual([...CANON_PLAN_IDS].sort());
    expect(ALL_PLAN_IDS).toContain("family");
    expect(ALL_PLAN_IDS).toContain("enterprise");
    expect(ALL_PLAN_IDS).not.toContain("free");
    expect(ALL_PLAN_IDS).not.toContain("pro");
    expect(ALL_PLAN_IDS).not.toContain("premium");
  });

  it("each plan that claims all tutors actually includes all 14", () => {
    for (const plan of PLAN_REGISTRY) {
      if (plan.includesAllTutors) {
        expect(getIncludedTutorSkusForPlan(plan.id).length).toBe(ALL_TUTOR_KEYS.length);
        expect(getIncludedTutorSkusForPlan(plan.id).length).toBe(14);
      }
    }
  });

  it("the family trial is card-required (guards against the old 'no credit card' claim)", () => {
    const family = PLAN_REGISTRY.find((p) => p.id === "family")!;
    expect(family.trialDays).toBe(30);
    expect(family.trialCardRequired).toBe(true);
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
