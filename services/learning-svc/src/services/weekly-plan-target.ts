/**
 * Direct weekly-plan overlay for the instructional target (CC-14 / D07).
 *
 * A READY weekly plan whose window contains the effective date is the
 * teacher's explicit intent for THIS week — by default it outranks the LMS
 * classwork overlay (LMS is not inherently more authoritative than a
 * direct plan; AIVO_WEEKLY_PLAN_PRIORITY=below_external flips the
 * configured precedence). No weekly plan means the syllabus sequence
 * simply continues — callers surface "weekly plan absent", never a blocked
 * state, and a provider outage can never invalidate a valid direct plan
 * because this reads the tenant's own rows.
 *
 * Precedence between plans: LEARNER scope (the closer authority) over
 * CLASSROOM, then the latest week start, then the latest revision. Only
 * READY plans qualify — SUPERSEDED/WITHDRAWN revisions can never resurface
 * here regardless of job timing, and expired windows fail the date bound.
 */
import { and, eq, isNull, lte, gte, sql } from "drizzle-orm";
import { classroomEnrollments, lessonSessions, resolveTeacherLink, weeklyPlans } from "@aivo/db";
import type { CanonicalCurriculumTargetLike } from "@aivo/pedagogy";
import { TEACHER_OBJECTIVE_UNBOUND } from "@aivo/pedagogy";
import { flattenSkillRefs, mappingSteers, normalizeMappingStatus, type MappingStatus } from "./objective-skill-mapping.js";

export interface ActiveWeeklyPlan {
  id: string;
  revision: number;
  scopeType: "LEARNER" | "CLASSROOM";
  subject: string;
  curriculumVersionId: string | null;
  weekStart: string;
  weekEnd: string;
  timezone: string;
  /** BX06: the plan's author and tenant (the LEARNER-scope relationship recheck). */
  createdBy?: string | null;
  tenantId?: string | null;
  objectives: Array<WeeklyPlanObjective>;
}

/**
 * One weekly-plan objective (contract A). BX06 adds the skill mapping the
 * family-svc mapping pass writes onto the plan's jsonb objective: bare
 * flattened graph skill ids, the catalogue-validated standard codes and the
 * mapping status (absent on pre-BX06 plans → treated as unmapped unless the
 * object already carries refs, mirroring migration 0346's backfill).
 */
export interface WeeklyPlanObjective {
  orderIndex: number;
  text: string;
  syllabusUnitId?: string | null;
  syllabusObjectiveId?: string | null;
  skillRefs?: string[];
  standardCodes?: string[];
  mappingSource?: string | null;
  mappingStatus?: MappingStatus;
  mappingConfidence?: number | null;
}

function normalize(row: Record<string, any>): ActiveWeeklyPlan {
  return {
    id: String(row.id),
    revision: Number(row.revision ?? 1),
    scopeType: row.scopeType === "LEARNER" ? "LEARNER" : "CLASSROOM",
    subject: String(row.subject),
    curriculumVersionId: row.curriculumVersionId ? String(row.curriculumVersionId) : null,
    weekStart: String(row.weekStart),
    weekEnd: String(row.weekEnd),
    timezone: String(row.timezone ?? "UTC"),
    createdBy: row.createdBy ? String(row.createdBy) : null,
    tenantId: row.tenantId ? String(row.tenantId) : null,
    objectives: Array.isArray(row.objectives)
      ? row.objectives
          .filter((o: any) => o && typeof o.text === "string" && o.text)
          .map((o: any, i: number) => {
            const skillRefs = flattenSkillRefs(o.skillRefs);
            return {
              orderIndex: Number(o.orderIndex ?? i),
              text: String(o.text),
              syllabusUnitId: o.syllabusUnitId ? String(o.syllabusUnitId) : null,
              syllabusObjectiveId: o.syllabusObjectiveId ? String(o.syllabusObjectiveId) : null,
              skillRefs,
              standardCodes: Array.isArray(o.standardCodes)
                ? (o.standardCodes as unknown[]).filter((c): c is string => typeof c === "string" && c.length > 0)
                : [],
              mappingSource: typeof o.mappingSource === "string" ? o.mappingSource : null,
              mappingStatus: normalizeMappingStatus(o.mappingStatus, skillRefs),
              mappingConfidence: typeof o.mappingConfidence === "number" ? o.mappingConfidence : null,
            };
          })
      : [],
  };
}

/** IX03 (B.12): the teacher coverage read folds plan rows exactly as delivery does. */
export const normalizeWeeklyPlan = normalize;

/**
 * BX06: a LEARNER-scope plan steers only while its author STILL holds a live
 * teacher relationship to the learner — the same canonical, tombstone-aware
 * decision family-svc applied when the plan was written
 * (`resolveTeacherLink`). A revoked or suspended teacher's plan stops
 * steering on the next resolution, not at weekEnd. Unknown author or an
 * unreadable decision fails closed (the plan does not apply).
 */
async function authorStillTeachesLearner(db: any, plan: ActiveWeeklyPlan, learnerId: string): Promise<boolean> {
  if (!plan.createdBy || !plan.tenantId) return false;
  try {
    const decision = await resolveTeacherLink(db, { sub: plan.createdBy, tenantId: plan.tenantId }, learnerId);
    return decision.allow === true;
  } catch {
    return false;
  }
}

/**
 * The one applicable plan for (learner, subject, date): direct LEARNER
 * plans plus CLASSROOM plans through a live enrollment.
 */
export async function fetchActiveWeeklyPlan(
  db: any,
  learnerId: string,
  subject: string,
  onDate?: string | null,
): Promise<ActiveWeeklyPlan | null> {
  if (!db) return null;
  const date = onDate ?? new Date().toISOString().slice(0, 10);
  const subjectLc = subject.toLowerCase();

  const direct = await db
    .select()
    .from(weeklyPlans)
    .where(
      and(
        eq(weeklyPlans.scopeType, "LEARNER"),
        eq(weeklyPlans.scopeId, learnerId),
        eq(weeklyPlans.state, "READY"),
        lte(weeklyPlans.weekStart, date),
        gte(weeklyPlans.weekEnd, date),
      ),
    );

  const viaClass = await db
    .select({ plan: weeklyPlans })
    .from(weeklyPlans)
    .innerJoin(
      classroomEnrollments,
      and(
        eq(classroomEnrollments.classroomId, weeklyPlans.scopeId),
        eq(classroomEnrollments.learnerId, learnerId),
        isNull(classroomEnrollments.removedAt),
      ),
    )
    .where(
      and(
        eq(weeklyPlans.scopeType, "CLASSROOM"),
        eq(weeklyPlans.state, "READY"),
        lte(weeklyPlans.weekStart, date),
        gte(weeklyPlans.weekEnd, date),
      ),
    );

  const directLive: ActiveWeeklyPlan[] = [];
  for (const row of direct) {
    const p = normalize(row);
    if (p.subject.toLowerCase() !== subjectLc || p.objectives.length === 0) continue;
    if (await authorStillTeachesLearner(db, p, learnerId)) directLive.push(p);
  }
  const candidates = [
    ...directLive,
    ...viaClass.map((r: any) => normalize(r.plan)),
  ].filter((p) => p.subject.toLowerCase() === subjectLc && p.objectives.length > 0);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (a.scopeType !== b.scopeType) return a.scopeType === "LEARNER" ? -1 : 1;
    if (a.weekStart !== b.weekStart) return a.weekStart > b.weekStart ? -1 : 1;
    return b.revision - a.revision;
  });
  return candidates[0];
}

export interface SelectedWeeklyObjective {
  index: number;
  text: string;
  syllabusUnitId: string | null;
  syllabusObjectiveId: string | null;
  /** BX06: the objective's mapping as written on the plan (all refs, any status). */
  skillRefs: string[];
  standardCodes: string[];
  mappingStatus: MappingStatus;
  /** True when every objective on the plan already has completion evidence —
   *  the last objective continues as practice; a week never forces mastery. */
  allCompleted: boolean;
}

/**
 * B08: per-learner weekly progression. objectives[0] is never the permanent
 * target — the selected objective is the FIRST one without completion
 * evidence for this learner; when every objective carries evidence, the
 * final objective continues as practice (calendar change does not force
 * mastery, and the plan never runs past its own content).
 *
 * BX06: `deferredIndexes` are objectives the learner was served only as
 * UNBOUND practice (the objective could not steer for them: unmapped, or
 * neither it nor a prerequisite is on their path). They are NOT completed —
 * they stay selectable, so a mapping confirmed mid-week lets them steer —
 * but objectives without any evidence go first, so one objective that cannot
 * steer never pins the learner for the whole week.
 */
export function selectWeeklyObjective(
  plan: ActiveWeeklyPlan,
  completedIndexes: ReadonlySet<number>,
  deferredIndexes: ReadonlySet<number> = new Set(),
): SelectedWeeklyObjective {
  const ordered = [...plan.objectives].sort((a, b) => a.orderIndex - b.orderIndex);
  const open = ordered.filter((o) => !completedIndexes.has(o.orderIndex));
  const next = open.find((o) => !deferredIndexes.has(o.orderIndex)) ?? open[0] ?? null;
  const chosen = next ?? ordered[ordered.length - 1]!;
  return {
    index: chosen.orderIndex,
    text: chosen.text,
    syllabusUnitId: chosen.syllabusUnitId ?? null,
    syllabusObjectiveId: chosen.syllabusObjectiveId ?? null,
    skillRefs: [...(chosen.skillRefs ?? [])],
    standardCodes: [...(chosen.standardCodes ?? [])],
    mappingStatus: chosen.mappingStatus ?? normalizeMappingStatus(undefined, chosen.skillRefs ?? []),
    allCompleted: next === null,
  };
}

/**
 * The learner's evidence for a plan, from COMPLETED sessions whose persisted
 * provenance pins this exact plan (the `curriculum_provenance.weeklyPlan`
 * block the lesson shell persists at launch — no evidence, no advancement).
 *
 * BX06: only a session that TAUGHT the objective completes it — its
 * `objectiveBinding.state` is `bound`, or the binding is absent (rows written
 * before BX06). A `bridge` session builds toward the objective and credits
 * nothing, so the objective stays selected until the learner reaches it. An
 * `unbound` session was practice that did not teach the objective: it only
 * DEFERS the objective (see selectWeeklyObjective), never completes it.
 */
export async function fetchWeeklyObjectiveEvidence(
  db: any,
  learnerId: string,
  planId: string,
): Promise<{ completed: Set<number>; deferred: Set<number> }> {
  const completed = new Set<number>();
  const deferred = new Set<number>();
  if (!db) return { completed, deferred };
  const rows = await db
    .select({
      objectiveIndex: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'objectiveIndex'`,
      bindingState: sql<string>`coalesce(${lessonSessions.curriculumProvenance} -> 'objectiveBinding' ->> 'state', 'bound')`,
    })
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.status, "COMPLETED"),
        sql`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'id' = ${planId}`,
      ),
    );
  for (const row of rows) {
    const idx = Number(row.objectiveIndex);
    if (!Number.isInteger(idx) || idx < 0) continue;
    if (row.bindingState === "bound") completed.add(idx);
    else if (row.bindingState === "unbound") deferred.add(idx);
    // "bridge" (and any unknown state): no evidence either way.
  }
  for (const idx of completed) deferred.delete(idx);
  return { completed, deferred };
}

/** The objective indexes this learner COMPLETED (bound or legacy sessions). */
export async function fetchCompletedWeeklyObjectiveIndexes(
  db: any,
  learnerId: string,
  planId: string,
): Promise<Set<number>> {
  return (await fetchWeeklyObjectiveEvidence(db, learnerId, planId)).completed;
}

/**
 * Pure: fold the plan into the planner target. The plan's objective TEXT is
 * the teacher's authored instruction for the week — a legitimate objective,
 * not a task title. Syllabus ids ride along only when the plan itself pins
 * them (or shares the base target's version); nothing is re-labeled as the
 * resolver's objective. The SELECTED objective comes from per-learner
 * progression (B08) — callers without evidence pass none and get the
 * first objective, exactly as before.
 */
export function plannerTargetFromWeeklyPlan(
  plan: ActiveWeeklyPlan,
  base: CanonicalCurriculumTargetLike | null,
  selected?: SelectedWeeklyObjective,
  opts: { proposedMappingsSteer?: boolean } = {},
): CanonicalCurriculumTargetLike {
  const chosen = selected ?? selectWeeklyObjective(plan, new Set());
  const sameVersion =
    plan.curriculumVersionId != null && base?.curriculumVersionId === plan.curriculumVersionId;
  // BX06 (contract A/B): the chosen objective's OWN mapping — never the
  // resolver's objective's — and only when it steers (confirmed; proposed
  // under the tenant policy). Standard codes ride along for adults and the
  // contract; with no steering skill the target is teacher_objective_unbound.
  const steers = mappingSteers(chosen.mappingStatus, opts.proposedMappingsSteer === true);
  const skillRefs = steers ? [...chosen.skillRefs] : [];
  return {
    curriculumVersionId: plan.curriculumVersionId ?? base?.curriculumVersionId ?? null,
    unitId: chosen.syllabusUnitId ?? (sameVersion ? (base?.unitId ?? null) : null),
    unitTitle: sameVersion ? (base?.unitTitle ?? null) : null,
    objectiveId: chosen.syllabusObjectiveId ?? null,
    objectiveText: chosen.text,
    standardCodes: [...chosen.standardCodes],
    framework: sameVersion ? (base?.framework ?? null) : null,
    gradeTarget: base?.gradeTarget ?? null,
    sourceType: "teacher_uploaded_plan",
    skillRefs,
    mappingStatus: chosen.mappingStatus,
    unboundReason: skillRefs.length === 0 ? TEACHER_OBJECTIVE_UNBOUND : null,
  };
}
