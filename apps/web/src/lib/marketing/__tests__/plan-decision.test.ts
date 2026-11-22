import { describe, expect, it } from "vitest";
import { ALL_SUBJECT_IDS, ALL_TUTOR_KEYS, PLAN_CATALOG } from "@aivo/billing-entitlements";
import { planDecision, type PlanDecisionVM } from "../plan-decision";

/**
 * UX pack 2026-10-19 (M-2): every family plan carries the SAME decision
 * fields, derived from PLAN_CATALOG, with open values as explicit states.
 * Assertions read the catalog rather than restating figures, so a catalog
 * change moves the fields and the tests together.
 */

const free = planDecision("free", { annualAmountCents: null });
const pro = planDecision("pro", { annualAmountCents: null });
const premium = planDecision("premium", { annualAmountCents: null });

describe("planDecision — one comparable field set", () => {
  it("every plan answers every decision field", () => {
    const keys = (d: PlanDecisionVM) => Object.keys(d).sort();
    expect(keys(free)).toEqual(keys(pro));
    expect(keys(pro)).toEqual(keys(premium));
  });

  it("charge: free is free (no interval, no trial); paid plans are recurring monthly per learner with the catalog trial", () => {
    expect(free.charge).toMatchObject({ kind: "free", amountCents: 0, interval: null, trial: null, annualAmountCents: null, perLearner: true });
    expect(pro.charge).toMatchObject({
      kind: "recurring",
      amountCents: PLAN_CATALOG.pro.amountCents,
      interval: PLAN_CATALOG.pro.billingInterval,
      trial:
        PLAN_CATALOG.pro.trialDays > 0
          ? { days: PLAN_CATALOG.pro.trialDays, cardRequired: PLAN_CATALOG.pro.requiresPaymentMethodForTrial }
          : null,
    });
    expect(premium.charge.amountCents).toBe(PLAN_CATALOG.premium.amountCents);
  });

  it("annual is carried only when the caller says it is offered and completable", () => {
    expect(planDecision("pro", { annualAmountCents: 39990 }).charge.annualAmountCents).toBe(39990);
    // A free plan never carries an annual price.
    expect(planDecision("free", { annualAmountCents: 39990 }).charge.annualAmountCents).toBeNull();
  });

  it("start: Free activates without checkout; paid plans start at checkout", () => {
    expect(free.start).toBe("free_activation");
    expect(pro.start).toBe("checkout");
    expect(premium.start).toBe("checkout");
  });

  it("instruction: a stated pooled cap or an explicit unlimited — never an ambiguous null", () => {
    expect(free.instruction).toEqual({
      kind: "weekly_cap",
      minutesPerWeek: PLAN_CATALOG.free.weeklyInstructionMinutes,
      pooledAcrossSubjects: true,
    });
    expect(pro.instruction).toEqual({ kind: "unlimited" });
    expect(premium.instruction).toEqual({ kind: "unlimited" });
  });

  it("subjects and tutors: included, choosable and unreachable add up to the catalog", () => {
    for (const d of [free, pro, premium]) {
      expect(d.subjects.catalogTotal).toBe(ALL_SUBJECT_IDS.length);
      expect(d.tutors.catalogTotal).toBe(ALL_TUTOR_KEYS.length);
      expect(d.subjects.included + d.subjects.chooseFrom + d.subjects.excluded).toBe(d.subjects.catalogTotal);
      expect(d.tutors.upToWithChoices).toBeGreaterThanOrEqual(d.tutors.included);
    }
    expect(pro.subjects.chooseUpTo).toBe(PLAN_CATALOG.pro.selectableSubjectLimit);
    expect(pro.subjects.excluded).toBe(PLAN_CATALOG.pro.premiumOnlySubjects.length);
    expect(pro.tutors.upToWithChoices).toBeGreaterThan(pro.tutors.included);
    expect(premium.subjects.excluded).toBe(0);
    expect(premium.tutors.included).toBe(ALL_TUTOR_KEYS.length);
  });

  it("restrictions name what a plan cannot do, from catalog facts", () => {
    expect(free.restrictions).toEqual(
      expect.arrayContaining(["weekly_time_cap", "core_subjects_only", "premium_subjects_excluded", "no_care_team_seats"]),
    );
    expect(pro.restrictions).toEqual(["subject_choice_limited", "premium_subjects_excluded"]);
    expect(premium.restrictions).toEqual([]);
  });

  it("collaboration mirrors the catalog per role", () => {
    expect(free.collaboration).toEqual(PLAN_CATALOG.free.collaborationLimits);
    expect(premium.collaboration).toEqual(PLAN_CATALOG.premium.collaborationLimits);
  });
});
