/**
 * IDEA secondary-transition compliance service. Measurable post-secondary goals, coordinated
 * activities across the 7 IDEA categories, age-of-majority transfer, and Indicator 13/14 reporting.
 * The compliance math is pure + unit-tested; reads/writes are tenant- + learner-scoped and audited.
 * Ported from the legacy agentic-platform transition system.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";

/** The 7 IDEA coordinated-activity categories (§300.43). */
export const CATEGORIES = [
  "instruction",
  "related_services",
  "community",
  "employment",
  "adult_living",
  "daily_living",
  "vocational_eval",
] as const;
export type TransitionCategory = (typeof CATEGORIES)[number];

export const TRANSITION_AGE = 16; // IDEA: in effect by the first IEP when the student turns 16
export const MAJORITY_AGE = 18;

export interface Indicator13Item {
  key: string;
  label: string;
  met: boolean;
}
export interface Indicator13 {
  eligible: boolean; // age >= 16
  compliant: boolean;
  pct: number; // 0..100 of checklist items met
  items: Indicator13Item[];
}

/** Indicator 13 — the 8-point compliant-IEP checklist (§300.320(b)). Pure. */
export function computeIndicator13(plan: s.TransitionPlanRow, activities: s.TransitionActivityRow[]): Indicator13 {
  const distinctCategories = new Set(activities.map((a) => a.category));
  const items: Indicator13Item[] = [
    { key: "edu_goal", label: "Measurable postsecondary education/training goal", met: plan.eduGoal.trim().length > 0 },
    { key: "employment_goal", label: "Measurable postsecondary employment goal", met: plan.employmentGoal.trim().length > 0 },
    { key: "independent_goal", label: "Independent-living goal (where appropriate)", met: plan.independentNotApplicable || plan.independentGoal.trim().length > 0 },
    { key: "assessment", label: "Age-appropriate transition assessment on file", met: plan.transitionAssessmentOn },
    { key: "activities", label: "Transition services / coordinated activities present", met: activities.length > 0 },
    { key: "coordinated", label: "Activities span ≥2 IDEA categories (coordinated)", met: distinctCategories.size >= 2 },
    { key: "student_invited", label: "Student invited to the IEP meeting", met: plan.studentInvited },
    { key: "agency", label: "Outside agency invited only with prior consent", met: !plan.agencyInvited || plan.agencyConsent },
  ];
  const eligible = plan.studentAge >= TRANSITION_AGE;
  const metCount = items.filter((i) => i.met).length;
  const pct = Math.round((metCount / items.length) * 100);
  return { eligible, compliant: eligible && metCount === items.length, pct, items };
}

export interface Indicator14 {
  surveyed: number;
  engaged: number; // higher-ed OR competitively employed
  engagementPct: number;
  higherEdPct: number;
  employedPct: number;
}

/** Indicator 14 — post-school engagement of surveyed leavers. Pure. */
export function computeIndicator14(outcomes: s.TransitionExitOutcomeRow[]): Indicator14 {
  const surveyed = outcomes.length;
  if (!surveyed) return { surveyed: 0, engaged: 0, engagementPct: 0, higherEdPct: 0, employedPct: 0 };
  const higherEd = outcomes.filter((o) => o.inHigherEd).length;
  const employed = outcomes.filter((o) => o.competitivelyEmployed).length;
  const engaged = outcomes.filter((o) => o.inHigherEd || o.competitivelyEmployed || o.otherEngagement).length;
  const pct = (n: number) => Math.round((n / surveyed) * 100);
  return { surveyed, engaged, engagementPct: pct(engaged), higherEdPct: pct(higherEd), employedPct: pct(employed) };
}

/** Whether the student is at/over age 17 and the transfer-of-rights notice hasn't been given yet. */
export function ageOfMajorityDue(plan: s.TransitionPlanRow): boolean {
  return plan.studentAge >= MAJORITY_AGE - 1 && !plan.ageOfMajorityNotifiedAt;
}

export interface TransitionPlanView {
  plan: s.TransitionPlanRow;
  activities: s.TransitionActivityRow[];
  indicator13: Indicator13;
  ageOfMajorityDue: boolean;
}

export async function getTransitionPlan(db: Db, actor: Actor, learnerId: string): Promise<TransitionPlanView | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
  const [plan] = await db.select().from(s.transitionPlans).where(and(eq(s.transitionPlans.tenantId, actor.tenantId), eq(s.transitionPlans.learnerId, learnerId)));
  if (!plan) return null;
  const activities = await db.select().from(s.transitionActivities).where(and(eq(s.transitionActivities.tenantId, actor.tenantId), eq(s.transitionActivities.planId, plan.id)));
  return { plan, activities, indicator13: computeIndicator13(plan, activities), ageOfMajorityDue: ageOfMajorityDue(plan) };
}

export interface TransitionPlanInput {
  studentAge?: number;
  eduGoal?: string;
  employmentGoal?: string;
  independentGoal?: string;
  independentNotApplicable?: boolean;
  transitionAssessmentOn?: boolean;
  studentInvited?: boolean;
  agencyInvited?: boolean;
  agencyConsent?: boolean;
  notifyAgeOfMajority?: boolean;
}

export async function upsertTransitionPlan(db: Db, actor: Actor, learnerId: string, input: TransitionPlanInput): Promise<s.TransitionPlanRow | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
  const set = {
    studentAge: input.studentAge ?? 0,
    eduGoal: input.eduGoal ?? "",
    employmentGoal: input.employmentGoal ?? "",
    independentGoal: input.independentGoal ?? "",
    independentNotApplicable: input.independentNotApplicable ?? false,
    transitionAssessmentOn: input.transitionAssessmentOn ?? false,
    studentInvited: input.studentInvited ?? false,
    agencyInvited: input.agencyInvited ?? false,
    agencyConsent: input.agencyConsent ?? false,
    ...(input.notifyAgeOfMajority ? { ageOfMajorityNotifiedAt: new Date() } : {}),
    updatedAt: new Date(),
  };
  const [row] = await db
    .insert(s.transitionPlans)
    .values({ tenantId: actor.tenantId, learnerId, ...set })
    .onConflictDoUpdate({ target: [s.transitionPlans.tenantId, s.transitionPlans.learnerId], set })
    .returning();
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "upsert_transition_plan", resource: "transition/plan", subjectId: learnerId, details: { studentAge: set.studentAge } });
  return row;
}

export async function addActivity(
  db: Db,
  actor: Actor,
  learnerId: string,
  input: { category: TransitionCategory; description: string; responsibleParty?: string; dueDate?: string; status?: string },
): Promise<s.TransitionActivityRow | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
  const [plan] = await db.select().from(s.transitionPlans).where(and(eq(s.transitionPlans.tenantId, actor.tenantId), eq(s.transitionPlans.learnerId, learnerId)));
  if (!plan) return null;
  const [row] = await db
    .insert(s.transitionActivities)
    .values({ tenantId: actor.tenantId, planId: plan.id, learnerId, category: input.category, description: input.description, responsibleParty: input.responsibleParty ?? "", dueDate: input.dueDate ?? "", status: input.status ?? "planned" })
    .returning();
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "add_transition_activity", resource: "transition/activity", subjectId: learnerId, details: { category: input.category } });
  return row;
}

export async function recordExitOutcome(
  db: Db,
  actor: Actor,
  learnerId: string,
  input: { exitReason?: string; inHigherEd?: boolean; competitivelyEmployed?: boolean; otherEngagement?: boolean },
): Promise<s.TransitionExitOutcomeRow | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
  const [row] = await db
    .insert(s.transitionExitOutcomes)
    .values({ tenantId: actor.tenantId, learnerId, exitReason: input.exitReason ?? "graduated", inHigherEd: input.inHigherEd ?? false, competitivelyEmployed: input.competitivelyEmployed ?? false, otherEngagement: input.otherEngagement ?? false })
    .returning();
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "record_exit_outcome", resource: "transition/exit", subjectId: learnerId });
  return row;
}

export interface TransitionCompliance {
  indicator13: { eligible: number; compliant: number; pct: number };
  indicator14: Indicator14;
}

/** District/tenant rollup for SPP/APR reporting. Indicator 13 = % of eligible (16+) plans fully
 *  compliant; Indicator 14 = post-school engagement of surveyed leavers. Audited. */
export async function getTransitionCompliance(db: Db, actor: Actor): Promise<TransitionCompliance> {
  const plans = await db.select().from(s.transitionPlans).where(eq(s.transitionPlans.tenantId, actor.tenantId));
  const acts = await db.select().from(s.transitionActivities).where(eq(s.transitionActivities.tenantId, actor.tenantId));
  const byPlan = new Map<string, s.TransitionActivityRow[]>();
  for (const a of acts) {
    const list = byPlan.get(a.planId) ?? [];
    list.push(a);
    byPlan.set(a.planId, list);
  }
  let eligible = 0;
  let compliant = 0;
  for (const plan of plans) {
    const i13 = computeIndicator13(plan, byPlan.get(plan.id) ?? []);
    if (i13.eligible) {
      eligible += 1;
      if (i13.compliant) compliant += 1;
    }
  }
  const outcomes = await db.select().from(s.transitionExitOutcomes).where(eq(s.transitionExitOutcomes.tenantId, actor.tenantId));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_transition_compliance", resource: "transition/compliance", details: { eligible, compliant } });
  return {
    indicator13: { eligible, compliant, pct: eligible ? Math.round((compliant / eligible) * 100) : 0 },
    indicator14: computeIndicator14(outcomes),
  };
}
