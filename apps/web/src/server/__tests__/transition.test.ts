/**
 * IDEA secondary-transition compliance: the pure Indicator 13/14 math + age-of-majority, and the
 * service (plan upsert, coordinated activities, exit outcomes, district rollup). Tenant-scoped.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import {
  computeIndicator13,
  computeIndicator14,
  ageOfMajorityDue,
  upsertTransitionPlan,
  getTransitionPlan,
  addActivity,
  recordExitOutcome,
  getTransitionCompliance,
} from "../services/transition/service";

function makePlan(over: Partial<s.TransitionPlanRow> = {}): s.TransitionPlanRow {
  return {
    id: "tp1", tenantId: T, learnerId: "liam", studentAge: 16,
    eduGoal: "Enroll in a community-college culinary program",
    employmentGoal: "Part-time kitchen role with a job coach",
    independentGoal: "", independentNotApplicable: true,
    transitionAssessmentOn: true, studentInvited: true,
    agencyInvited: false, agencyConsent: false, ageOfMajorityNotifiedAt: null,
    createdAt: new Date(), updatedAt: new Date(), ...over,
  };
}
const act = (category: string): s.TransitionActivityRow => ({ id: category, tenantId: T, planId: "tp1", learnerId: "liam", category, description: "", responsibleParty: "", status: "planned", dueDate: "", createdAt: new Date() } as s.TransitionActivityRow);

describe("Indicator 13 (pure)", () => {
  it("a complete 16+ plan with coordinated activities is compliant", () => {
    const r = computeIndicator13(makePlan(), [act("employment"), act("instruction")]);
    expect(r.eligible).toBe(true);
    expect(r.compliant).toBe(true);
    expect(r.pct).toBe(100);
  });
  it("flags each missing element and is non-compliant", () => {
    const r = computeIndicator13(makePlan({ employmentGoal: "", transitionAssessmentOn: false }), [act("employment")]);
    expect(r.compliant).toBe(false);
    expect(r.items.find((i) => i.key === "employment_goal")!.met).toBe(false);
    expect(r.items.find((i) => i.key === "assessment")!.met).toBe(false);
    expect(r.items.find((i) => i.key === "coordinated")!.met).toBe(false); // only one category
  });
  it("an agency invited without consent fails the agency item", () => {
    const r = computeIndicator13(makePlan({ agencyInvited: true, agencyConsent: false }), [act("employment"), act("community")]);
    expect(r.items.find((i) => i.key === "agency")!.met).toBe(false);
  });
  it("under-16 is not yet eligible (never counts as compliant)", () => {
    const r = computeIndicator13(makePlan({ studentAge: 14 }), [act("employment"), act("instruction")]);
    expect(r.eligible).toBe(false);
    expect(r.compliant).toBe(false);
  });
});

describe("Indicator 14 + age of majority (pure)", () => {
  it("computes post-school engagement", () => {
    const o = (he: boolean, emp: boolean): s.TransitionExitOutcomeRow => ({ id: "x", tenantId: T, learnerId: "l", exitReason: "graduated", inHigherEd: he, competitivelyEmployed: emp, otherEngagement: false, surveyedAt: new Date(), createdAt: new Date() });
    const r = computeIndicator14([o(true, false), o(false, true), o(false, false), o(false, false)]);
    expect(r.surveyed).toBe(4);
    expect(r.engaged).toBe(2);
    expect(r.engagementPct).toBe(50);
  });
  it("flags transfer-of-rights due at 17 until notified", () => {
    expect(ageOfMajorityDue(makePlan({ studentAge: 17 }))).toBe(true);
    expect(ageOfMajorityDue(makePlan({ studentAge: 17, ageOfMajorityNotifiedAt: new Date() }))).toBe(false);
    expect(ageOfMajorityDue(makePlan({ studentAge: 16 }))).toBe(false);
  });
});

describe("transition service", () => {
  let db: Db;
  const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
  beforeEach(async () => {
    db = await createTestDb();
    await seed(db);
  });

  it("upserts a plan (idempotent per learner), reads it back with the live checklist, audited", async () => {
    await upsertTransitionPlan(db, admin, "liam", { studentAge: 16, eduGoal: "college", employmentGoal: "barista", independentNotApplicable: true, transitionAssessmentOn: true, studentInvited: true });
    await upsertTransitionPlan(db, admin, "liam", { studentAge: 17, eduGoal: "college", employmentGoal: "barista", independentNotApplicable: true, transitionAssessmentOn: true, studentInvited: true });
    const plans = await db.select().from(s.transitionPlans).where(and(eq(s.transitionPlans.tenantId, T), eq(s.transitionPlans.learnerId, "liam")));
    expect(plans.length).toBe(1); // upsert, not duplicate
    expect(plans[0].studentAge).toBe(17);

    await addActivity(db, admin, "liam", { category: "employment", description: "Job shadow at a café" });
    await addActivity(db, admin, "liam", { category: "instruction", description: "Self-advocacy unit" });
    const view = await getTransitionPlan(db, admin, "liam");
    expect(view!.indicator13.compliant).toBe(true);
    expect(view!.activities.length).toBe(2);

    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "upsert_transition_plan")));
    expect(audit.length).toBe(2);
  });

  it("rolls up Indicator 13/14 across the tenant", async () => {
    await upsertTransitionPlan(db, admin, "liam", { studentAge: 16, eduGoal: "college", employmentGoal: "barista", independentNotApplicable: true, transitionAssessmentOn: true, studentInvited: true });
    await addActivity(db, admin, "liam", { category: "employment", description: "a" });
    await addActivity(db, admin, "liam", { category: "community", description: "b" });
    await upsertTransitionPlan(db, admin, "maya", { studentAge: 16 }); // eligible but incomplete
    await recordExitOutcome(db, admin, "liam", { inHigherEd: true });
    await recordExitOutcome(db, admin, "maya", { competitivelyEmployed: false });

    const c = await getTransitionCompliance(db, admin);
    expect(c.indicator13.eligible).toBe(2);
    expect(c.indicator13.compliant).toBe(1); // only liam fully compliant
    expect(c.indicator13.pct).toBe(50);
    expect(c.indicator14.surveyed).toBe(2);
    expect(c.indicator14.engagementPct).toBe(50);
  });

  it("denies cross-tenant access", async () => {
    const other: Actor = { id: "x", role: "district_admin", tenantId: "tenant-other" };
    expect(await getTransitionPlan(db, other, "liam")).toBeNull();
    expect(await upsertTransitionPlan(db, other, "liam", { studentAge: 16 })).toBeNull();
  });
});
