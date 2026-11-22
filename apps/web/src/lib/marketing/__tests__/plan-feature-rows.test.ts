import { describe, it, expect } from "vitest";
import enMessages from "../../../../messages/en.json";
import { catalogFactsFromPlans, planFeatureRows } from "../plan-feature-rows";
import type { CatalogFacts, FamilyPlanVM } from "../family-pricing-types";
import { extractIcuTokens } from "../../../../scripts/i18n/icu";
import { planDecision } from "@/lib/marketing/plan-decision";

/**
 * The plan-card inclusion rows are derived, never typed: each fixture below
 * mirrors a PLAN_CATALOG shape and the rows must carry exactly the figures
 * the view model holds — and only as ICU params the catalog copy binds.
 */

const plan = (over: Partial<FamilyPlanVM> & Pick<FamilyPlanVM, "id" | "name" | "amountCents">): FamilyPlanVM => ({
  annualAmountCents: null,
  displayPrice: over.amountCents === 0 ? "$0" : `$${(over.amountCents / 100).toFixed(2)}`,
  annualDisplayPrice: null,
  trialDays: over.amountCents === 0 ? 0 : 14,
  requiresCardForTrial: false,
  weeklyMinutes: null,
  coreSubjectCount: 2,
  includedTutorCount: 2,
  selectableSubjectLimit: 0,
  seats: { parent: 1, caregiver: 0, therapist: 0, teacher: 0 },
  selfServeCheckout: over.amountCents > 0,
  featured: over.id === "pro",
  signupHref: `https://app.aivolearning.com/signup?plan=${over.id}`,
  decision: planDecision(over.id, { annualAmountCents: null, offerVersion: "2026-11-21.1" }),
  ...over,
});

const free = plan({ id: "free", name: "Aivo Free", amountCents: 0, weeklyMinutes: 60, seats: { parent: 2, caregiver: 0, therapist: 0, teacher: 0 } });
const pro = plan({ id: "pro", name: "Aivo Pro", amountCents: 11900, selectableSubjectLimit: 2, seats: { parent: 2, caregiver: 1, therapist: 0, teacher: 0 } });
const premium = plan({
  id: "premium",
  name: "Aivo Premium",
  amountCents: 14999,
  coreSubjectCount: 16,
  includedTutorCount: 14,
  seats: { parent: 2, caregiver: 3, therapist: 1, teacher: 1 },
});
const facts: CatalogFacts = { totalTutors: 14, freeTutors: 2, freeWeeklyMinutes: 60, proSelectableSubjects: 2, trialDays: 14, trialNeedsCard: false };

describe("planFeatureRows", () => {
  it("free (2026-11-21.1): homework paid-only, IEP reports paid-only, core subjects, weekly minute allowance, 2 parents only", () => {
    expect(planFeatureRows(free, facts)).toEqual([
      { key: "homework", labelKey: "featureRows.homeworkNotIncluded", params: {} },
      { key: "iepReports", labelKey: "featureRows.iepReportsNone", params: {} },
      { key: "subjects", labelKey: "featureRows.subjectsCore", params: { count: 3 } },
      { key: "weeklyTime", labelKey: "featureRows.weeklyMinutes", params: { minutes: 60 } },
      { key: "careTeam", labelKey: "featureRows.seatsParentsOnly", params: { parent: 2 } },
    ]);
  });

  it("pro: 120 active min/mo homework, monthly IEP reports, core + 2 chosen subjects, unlimited regular time, 2 parents + 1 caregiver", () => {
    expect(planFeatureRows(pro, facts)).toEqual([
      { key: "homework", labelKey: "featureRows.homeworkMonthlyMinutes", params: { minutes: 120 } },
      { key: "iepReports", labelKey: "featureRows.iepReportsMonthly", params: {} },
      { key: "subjects", labelKey: "featureRows.subjectsPlus", params: { count: 3, selectable: 2 } },
      { key: "weeklyTime", labelKey: "featureRows.weeklyUnlimited", params: {} },
      { key: "careTeam", labelKey: "featureRows.seatsParentsAndCaregivers", params: { parent: 2, caregiver: 1 } },
    ]);
  });

  it("premium: unlimited homework, weekly IEP reports, all subjects/tutors, unlimited time, full care team with optional teacher", () => {
    expect(planFeatureRows(premium, facts)).toEqual([
      { key: "homework", labelKey: "featureRows.homeworkUnlimited", params: {} },
      { key: "iepReports", labelKey: "featureRows.iepReportsWeekly", params: {} },
      { key: "subjects", labelKey: "featureRows.subjectsAll", params: { tutors: 14 } },
      { key: "weeklyTime", labelKey: "featureRows.weeklyUnlimited", params: {} },
      { key: "careTeam", labelKey: "featureRows.seatsFullTeam", params: { parent: 2, caregiver: 3, therapist: 1, teacher: 1 } },
    ]);
  });

  it("uses the decision contract rather than duplicate legacy plan fields", () => {
    const rows = planFeatureRows({
      ...free,
      coreSubjectCount: 99,
      weeklyMinutes: 10,
      decision: {
        ...free.decision,
        subjects: { ...free.decision.subjects, included: 3 },
        instruction: { kind: "weekly_cap", minutesPerWeek: 45, pooledAcrossSubjects: true },
      },
    }, facts);
    expect(rows.find((r) => r.key === "subjects")?.params).toEqual({ count: 3 });
    expect(rows.find((r) => r.key === "weeklyTime")?.params).toEqual({ minutes: 45 });
    expect(
      planFeatureRows({
        ...pro,
        selectableSubjectLimit: 99,
        decision: { ...pro.decision, subjects: { ...pro.decision.subjects, chooseUpTo: 4 } },
      }, facts).find((r) => r.key === "subjects")?.params,
    ).toEqual({ count: 3, selectable: 4 });
    expect(planFeatureRows(premium, { ...facts, totalTutors: 16 }).find((r) => r.key === "subjects")?.params).toEqual({ tutors: 14 });
  });

  it("premium uses its decision's catalog-wide tutor count", () => {
    expect(planFeatureRows(premium, { ...facts, totalTutors: null }).find((r) => r.key === "subjects")).toEqual({
      key: "subjects",
      labelKey: "featureRows.subjectsAll",
      params: { tutors: 14 },
    });
  });

  it("a paid plan with no selectable subjects never renders '+ 0 you choose'", () => {
    expect(planFeatureRows({
      ...pro,
      selectableSubjectLimit: 0,
      decision: { ...pro.decision, subjects: { ...pro.decision.subjects, chooseUpTo: 0 } },
    }, facts).find((r) => r.key === "subjects")).toEqual({
      key: "subjects",
      labelKey: "featureRows.subjectsCore",
      params: { count: 3 },
    });
  });

  it("unlimited minutes → the unlimited label with no figure", () => {
    const row = planFeatureRows({
      ...free,
      weeklyMinutes: 60,
      decision: { ...free.decision, instruction: { kind: "unlimited" as const } },
    }, facts).find((r) => r.key === "weeklyTime");
    expect(row).toEqual({ key: "weeklyTime", labelKey: "featureRows.weeklyUnlimited", params: {} });
  });

  it("an unset invitable seat count is explicit rather than guessed", () => {
    for (const seats of [
      { parent: 1, caregiver: null, therapist: 1, teacher: 1 },
      { parent: 1, caregiver: 1, therapist: null, teacher: 1 },
      { parent: 1, caregiver: 1, therapist: 1, teacher: null },
      { parent: null, caregiver: null, therapist: null, teacher: null },
    ]) {
      const rows = planFeatureRows({ ...pro, decision: { ...pro.decision, collaboration: seats } }, facts);
      expect(rows.at(-1)).toEqual({ key: "careTeam", labelKey: "featureRows.seatsUnspecified", params: {} });
    }
    // Every unspecified collaboration allowance is explicit, including parent.
    expect(planFeatureRows({
      ...pro,
      decision: {
        ...pro.decision,
        collaboration: { parent: null, caregiver: 1, therapist: 1, teacher: 1 },
      },
    }, facts).at(-1)).toEqual({
      key: "careTeam",
      labelKey: "featureRows.seatsUnspecified",
      params: {},
    });
  });

  it("unequal per-role caps list every role instead of pooling them into one number", () => {
    expect(planFeatureRows({
      ...pro,
      decision: {
        ...pro.decision,
        collaboration: { parent: 1, caregiver: 2, therapist: 1, teacher: 1 },
      },
    }, facts).at(-1)).toEqual({
      key: "careTeam",
      labelKey: "featureRows.seatsPerRole",
      params: { caregiver: 2, teacher: 1, therapist: 1 },
    });
  });

  it("every labelKey resolves to English copy whose ICU placeholders are exactly the row params", () => {
    const ns = (enMessages as { marketing: { familyPricing: { featureRows: Record<string, string> } } }).marketing.familyPricing.featureRows;
    const variants = [
      free,
      pro,
      premium,
      { ...pro, selectableSubjectLimit: 0 },
      { ...free, decision: { ...free.decision, instruction: { kind: "unlimited" as const } } },
      {
        ...free,
        decision: {
          ...free.decision,
          collaboration: { parent: 1, caregiver: 0, therapist: 0, teacher: 0 },
        },
      },
      {
        ...free,
        decision: {
          ...free.decision,
          collaboration: { parent: 1, caregiver: null, therapist: 0, teacher: 0 },
        },
      },
      {
        ...pro,
        decision: {
          ...pro.decision,
          collaboration: { parent: 1, caregiver: 1, therapist: 1, teacher: 1 },
        },
      },
      {
        ...pro,
        decision: {
          ...pro.decision,
          collaboration: { parent: 1, caregiver: 2, therapist: 1, teacher: 1 },
        },
      },
    ];
    const seen = new Set<string>();
    for (const p of variants) {
      for (const row of planFeatureRows(p, facts)) {
        const [prefix, name] = row.labelKey.split(".");
        expect(prefix).toBe("featureRows");
        const copy = ns[name];
        expect(typeof copy, `missing en copy for ${row.labelKey}`).toBe("string");
        // Parsed with the ICU parser next-intl uses, so plural arguments count too.
        const placeholders = [...extractIcuTokens(copy)].sort();
        expect(placeholders, row.labelKey).toEqual(Object.keys(row.params).sort());
        expect(copy, `${row.labelKey} carries a typed figure`).not.toMatch(/\d/);
        seen.add(name);
      }
    }
    expect([...seen].sort()).toEqual([
      "homeworkMonthlyMinutes",
      "homeworkNotIncluded",
      "homeworkUnlimited",
      "iepReportsMonthly",
      "iepReportsNone",
      "iepReportsWeekly",
      "seatsEach",
      "seatsFullTeam",
      "seatsNone",
      "seatsParentsAndCaregivers",
      "seatsParentsOnly",
      "seatsPerRole",
      "seatsUnspecified",
      "subjectsAll",
      "subjectsCore",
      "subjectsPlus",
      "weeklyMinutes",
      "weeklyUnlimited",
    ]);
  });
});

describe("catalogFactsFromPlans", () => {
  it("rebuilds the adapter's cross-plan facts from the plan list", () => {
    expect(catalogFactsFromPlans([free, pro, premium])).toEqual(facts);
  });

  it("leaves every fact unset when the plan it comes from is absent", () => {
    expect(catalogFactsFromPlans([])).toEqual({
      totalTutors: null,
      freeTutors: null,
      freeWeeklyMinutes: null,
      proSelectableSubjects: null,
      trialDays: null,
      trialNeedsCard: null,
    });
    expect(catalogFactsFromPlans([free]).totalTutors).toBeNull();
  });
});
