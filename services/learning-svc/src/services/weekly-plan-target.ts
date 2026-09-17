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
import { and, eq, inArray, isNull, lte, gte, sql } from "drizzle-orm";
import { classroomEnrollments, lessonSessions, weeklyPlans } from "@aivo/db";
import type { CanonicalCurriculumTargetLike } from "@aivo/pedagogy";

export interface ActiveWeeklyPlan {
  id: string;
  revision: number;
  scopeType: "LEARNER" | "CLASSROOM";
  subject: string;
  curriculumVersionId: string | null;
  weekStart: string;
  weekEnd: string;
  timezone: string;
  objectives: Array<{
    orderIndex: number;
    text: string;
    syllabusUnitId?: string | null;
    syllabusObjectiveId?: string | null;
  }>;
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
    objectives: Array.isArray(row.objectives)
      ? row.objectives
          .filter((o: any) => o && typeof o.text === "string" && o.text)
          .map((o: any, i: number) => ({
            orderIndex: Number(o.orderIndex ?? i),
            text: String(o.text),
            syllabusUnitId: o.syllabusUnitId ? String(o.syllabusUnitId) : null,
            syllabusObjectiveId: o.syllabusObjectiveId ? String(o.syllabusObjectiveId) : null,
          }))
      : [],
  };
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

  const candidates = [
    ...direct.map(normalize),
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
 */
export function selectWeeklyObjective(
  plan: ActiveWeeklyPlan,
  completedIndexes: ReadonlySet<number>,
): SelectedWeeklyObjective {
  const ordered = [...plan.objectives].sort((a, b) => a.orderIndex - b.orderIndex);
  const next = ordered.find((o) => !completedIndexes.has(o.orderIndex)) ?? null;
  const chosen = next ?? ordered[ordered.length - 1]!;
  return {
    index: chosen.orderIndex,
    text: chosen.text,
    syllabusUnitId: chosen.syllabusUnitId ?? null,
    syllabusObjectiveId: chosen.syllabusObjectiveId ?? null,
    allCompleted: next === null,
  };
}

/**
 * The learner's completion evidence for a plan: objective indexes taught by
 * COMPLETED sessions whose persisted provenance pins this exact plan.
 * Reads the same `curriculum_provenance.weeklyPlan` block the lesson shell
 * persists at launch — no evidence, no advancement.
 */
export async function fetchCompletedWeeklyObjectiveIndexes(
  db: any,
  learnerId: string,
  planId: string,
): Promise<Set<number>> {
  const out = new Set<number>();
  if (!db) return out;
  const rows = await db
    .select({
      objectiveIndex: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'objectiveIndex'`,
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
    if (Number.isInteger(idx) && idx >= 0) out.add(idx);
  }
  return out;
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
): CanonicalCurriculumTargetLike {
  const chosen = selected ?? selectWeeklyObjective(plan, new Set());
  const sameVersion =
    plan.curriculumVersionId != null && base?.curriculumVersionId === plan.curriculumVersionId;
  return {
    curriculumVersionId: plan.curriculumVersionId ?? base?.curriculumVersionId ?? null,
    unitId: chosen.syllabusUnitId ?? (sameVersion ? (base?.unitId ?? null) : null),
    unitTitle: sameVersion ? (base?.unitTitle ?? null) : null,
    objectiveId: chosen.syllabusObjectiveId ?? null,
    objectiveText: chosen.text,
    gradeTarget: base?.gradeTarget ?? null,
    sourceType: "teacher_uploaded_plan",
  };
}
