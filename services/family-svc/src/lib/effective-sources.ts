/**
 * Parent effective curriculum sources (contract §4, SG09) — the pure
 * composition. Nothing here decides curriculum authority: it NAMES the
 * decision the existing resolvers already make for a (learner, subject,
 * date), in the order delivery applies them:
 *
 *   1. the direct weekly-plan overlay (learning-svc `fetchActiveWeeklyPlan`):
 *      a READY plan whose window contains the date and that has worded
 *      objectives — LEARNER-scope first (only while its author still teaches
 *      the learner), then CLASSROOM-scope, then latest week start, then
 *      latest revision;
 *   2. otherwise the brain-svc curriculum resolver's published assignment
 *      (class / school / district / learner scope — it arbitrates those).
 *
 * The inputs are that resolver's own answer plus canonical rows; when the
 * resolver could not answer, the subject is reported `unknown`, never
 * "no source".
 *
 * Scope: this names the week's CURRICULUM SOURCE. Per-lesson overlays that
 * learning-svc applies on top of it (an LMS classwork item, a holiday/break
 * target, a learner's teacherAlignment "off" switch, supplemental practice)
 * choose the lesson's objective, not the source, and are not modelled here.
 */

export type EffectiveSourceKind = "class_source" | "parent_weekly_plan" | "none" | "unknown";

export type EffectiveSourceReason =
  | "class_assignment_active"
  | "parent_plan_this_week"
  | "class_overrides_parent_plan"
  | "no_published_source"
  | "plan_needs_correction"
  | "plan_in_conflict"
  | "outside_effective_window"
  /** Additive: the resolver could not answer for this subject (`degraded`). */
  | "resolver_unavailable";

export interface EffectiveSourceUpcoming {
  kind: "class_source" | "parent_weekly_plan";
  versionId: string | null;
  weeklyPlanId: string | null;
  title: string | null;
  effectiveFrom: string;
}

/** Additive: a source that exists for this week but is not the one in use. */
export interface EffectiveSourceNotInUse {
  kind: "class_source" | "parent_weekly_plan";
  versionId: string | null;
  weeklyPlanId: string | null;
  title: string | null;
  /** weekly_plan_in_use | needs_correction | in_conflict | processing | author_not_teaching | no_objectives | lower_precedence */
  why: string;
}

export interface EffectiveSource {
  subject: string;
  kind: EffectiveSourceKind;
  reason: EffectiveSourceReason;
  versionId: string | null;
  weeklyPlanId: string | null;
  title: string | null;
  classroomName: string | null;
  unit: { id: string | null; title: string } | null;
  objectives: Array<{ id: string; text: string }>;
  comingNext: EffectiveSourceUpcoming[];
  notInUse: EffectiveSourceNotInUse[];
}

/** One weekly_plans row, with the facts the route looked up for it. */
export interface EffectivePlanInput {
  id: string;
  scopeType: "LEARNER" | "CLASSROOM";
  state: string;
  weekStart: string | null;
  weekEnd: string | null;
  revision: number;
  curriculumVersionId: string | null;
  objectives: unknown;
  /** LEARNER scope: the author still holds a live teacher link (fail closed). */
  authorLive: boolean;
  title: string | null;
  classroomName: string | null;
  unit: { id: string | null; title: string } | null;
}

/** The brain resolver's published pick for the date, or null when it has none. */
export interface ResolvedClassSource {
  versionId: string | null;
  title: string | null;
  classroomName: string | null;
  unit: { id: string | null; title: string } | null;
  objectives: Array<{ id: string; text: string }>;
}

export interface FutureAssignmentInput {
  versionId: string;
  title: string | null;
  effectiveFrom: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const COMING_NEXT_LIMIT = 5;
/** Plan states that still mean "there is a plan here" (not withdrawn/superseded). */
const LIVE_PLAN_STATES = new Set(["READY", "CONFLICT", "NEEDS_CORRECTION", "PROCESSING"]);

export function isIsoCalendarDate(iso: unknown): iso is string {
  if (typeof iso !== "string" || !ISO_DATE.test(iso)) return false;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

/** Monday–Sunday around `date` — the same window weekly plans are stored on. */
export function weekWindowOf(date: string): { weekStart: string; weekEnd: string } {
  const d = new Date(`${date}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  const start = new Date(d.getTime() - dow * 86_400_000);
  const end = new Date(start.getTime() + 6 * 86_400_000);
  return { weekStart: start.toISOString().slice(0, 10), weekEnd: end.toISOString().slice(0, 10) };
}

/**
 * The date inside the requested week the sources are resolved for: today
 * when the week is the current one, its first day for a future week, its
 * last day for a past week.
 */
export function referenceDateFor(week: { weekStart: string; weekEnd: string }, today: string): string {
  if (today < week.weekStart) return week.weekStart;
  if (today > week.weekEnd) return week.weekEnd;
  return today;
}

export function planObjectives(plan: Pick<EffectivePlanInput, "id" | "objectives">): Array<{ id: string; text: string }> {
  if (!Array.isArray(plan.objectives)) return [];
  return plan.objectives
    .map((o: any, i: number) => ({ o, order: Number(o?.orderIndex ?? i) }))
    .filter(({ o }) => o && typeof o.text === "string" && o.text.length > 0)
    .sort((a, b) => a.order - b.order)
    .map(({ o, order }) => ({
      // The stable objective id when the plan carries one; otherwise a
      // position key scoped to the plan (never reused across plans).
      id: typeof o.id === "string" && o.id ? o.id : `${plan.id}:${order}`,
      text: String(o.text),
    }));
}

/**
 * Delivery's plan precedence (learning-svc weekly-plan-target): the closer
 * authority first, then the latest week start, then the latest revision.
 */
export function comparePlanPrecedence(
  a: Pick<EffectivePlanInput, "scopeType" | "weekStart" | "revision">,
  b: Pick<EffectivePlanInput, "scopeType" | "weekStart" | "revision">,
): number {
  if (a.scopeType !== b.scopeType) return a.scopeType === "LEARNER" ? -1 : 1;
  if (a.weekStart !== b.weekStart) return String(a.weekStart) > String(b.weekStart) ? -1 : 1;
  return b.revision - a.revision;
}

const coversDate = (p: EffectivePlanInput, on: string) =>
  p.weekStart !== null && p.weekEnd !== null && p.weekStart <= on && p.weekEnd >= on;

const planKind = (p: EffectivePlanInput) => (p.scopeType === "LEARNER" ? "parent_weekly_plan" : "class_source");

function whyNotServing(p: EffectivePlanInput): string {
  if (p.state === "NEEDS_CORRECTION") return "needs_correction";
  if (p.state === "CONFLICT") return "in_conflict";
  if (p.state === "PROCESSING") return "processing";
  if (planObjectives(p).length === 0) return "no_objectives";
  if (p.scopeType === "LEARNER" && !p.authorLive) return "author_not_teaching";
  return "lower_precedence";
}

export function composeEffectiveSource(input: {
  subject: string;
  /** The date being resolved (inside the requested week). */
  on: string;
  /** False when the resolver could not answer for this subject. */
  resolverAnswered: boolean;
  resolved: ResolvedClassSource | null;
  plans: EffectivePlanInput[];
  futureAssignments: FutureAssignmentInput[];
  /** A published source for this subject existed but its window has closed. */
  hasExpiredSource: boolean;
}): EffectiveSource {
  const { subject, on } = input;
  const live = input.plans.filter((p) => LIVE_PLAN_STATES.has(p.state));

  // Future-dated content only ever appears here.
  const comingNext: EffectiveSourceUpcoming[] = [
    ...input.futureAssignments
      .filter((a) => a.effectiveFrom > on)
      .map((a) => ({
        kind: "class_source" as const,
        versionId: a.versionId,
        weeklyPlanId: null,
        title: a.title,
        effectiveFrom: a.effectiveFrom,
      })),
    ...live
      .filter((p) => p.state === "READY" && p.weekStart !== null && p.weekStart > on && planObjectives(p).length > 0)
      .map((p) => ({
        kind: planKind(p) as "class_source" | "parent_weekly_plan",
        versionId: p.curriculumVersionId,
        weeklyPlanId: p.id,
        title: p.title,
        effectiveFrom: String(p.weekStart),
      })),
  ]
    .sort((a, b) => (a.effectiveFrom === b.effectiveFrom ? 0 : a.effectiveFrom < b.effectiveFrom ? -1 : 1))
    .slice(0, COMING_NEXT_LIMIT);

  const base = {
    subject,
    versionId: null,
    weeklyPlanId: null,
    title: null,
    classroomName: null,
    unit: null,
    objectives: [],
    comingNext,
    notInUse: [] as EffectiveSourceNotInUse[],
  };

  if (!input.resolverAnswered) {
    // Without the resolver's answer the class side of the picture is
    // missing: "no source" would be fabricated and naming only the plan
    // would be half an answer. The subject is reported as not checked.
    return { ...base, kind: "unknown", reason: "resolver_unavailable" };
  }

  // Plans that say something about THIS week: in-window, or still waiting
  // for a week (a missing-week correction has no window yet).
  const thisWeek = live.filter((p) => coversDate(p, on) || (p.weekStart === null && p.state !== "READY"));
  const servable = thisWeek
    .filter(
      (p) =>
        p.state === "READY" &&
        coversDate(p, on) &&
        planObjectives(p).length > 0 &&
        (p.scopeType === "CLASSROOM" || p.authorLive),
    )
    .sort(comparePlanPrecedence);
  const winner = servable[0] ?? null;
  const others = thisWeek.filter((p) => p !== winner);
  const notInUse: EffectiveSourceNotInUse[] = others.map((p) => ({
    kind: planKind(p),
    versionId: p.curriculumVersionId,
    weeklyPlanId: p.id,
    title: p.title,
    why: whyNotServing(p),
  }));
  const parentPlanWaiting = others.some((p) => p.scopeType === "LEARNER");

  if (winner) {
    if (input.resolved) {
      notInUse.unshift({
        kind: "class_source",
        versionId: input.resolved.versionId,
        weeklyPlanId: null,
        title: input.resolved.title,
        why: "weekly_plan_in_use",
      });
    }
    const fromPlan = {
      ...base,
      versionId: winner.curriculumVersionId,
      weeklyPlanId: winner.id,
      title: winner.title,
      unit: winner.unit,
      objectives: planObjectives(winner),
      notInUse,
    };
    if (winner.scopeType === "LEARNER") {
      return { ...fromPlan, kind: "parent_weekly_plan", reason: "parent_plan_this_week" };
    }
    return {
      ...fromPlan,
      kind: "class_source",
      reason: parentPlanWaiting ? "class_overrides_parent_plan" : "class_assignment_active",
      classroomName: winner.classroomName,
    };
  }

  if (input.resolved) {
    return {
      ...base,
      kind: "class_source",
      reason: parentPlanWaiting ? "class_overrides_parent_plan" : "class_assignment_active",
      versionId: input.resolved.versionId,
      title: input.resolved.title,
      classroomName: input.resolved.classroomName,
      unit: input.resolved.unit,
      objectives: input.resolved.objectives,
      notInUse,
    };
  }

  const reason: EffectiveSourceReason = others.some((p) => p.state === "CONFLICT")
    ? "plan_in_conflict"
    : others.some((p) => p.state === "NEEDS_CORRECTION")
      ? "plan_needs_correction"
      : comingNext.length > 0 || input.hasExpiredSource
        ? "outside_effective_window"
        : "no_published_source";
  return { ...base, kind: "none", reason, notInUse };
}
