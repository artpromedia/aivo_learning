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
 *
 * SG07 (syllabus → classroom alignment): completion evidence is bound to the
 * plan objective's stable `id` and the plan revision it was earned under —
 * never to an array position. A correction can reorder, insert or replace
 * objectives under the same plan id; evidence follows an unchanged objective
 * to its new position and stays behind (historical) when the objective was
 * reworded or removed, so finishing the old objective at position 0 can never
 * skip a new objective at position 0.
 */
import { and, eq, isNull, lte, gte, sql } from "drizzle-orm";
import {
  classroomEnrollments,
  compareWeeklyPlanPrecedence,
  lessonSessions,
  normalizeWeeklyObjectiveText,
  resolveTeacherLink,
  weeklyObjectiveContentHash,
  weeklyPlans,
} from "@aivo/db";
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
  /**
   * SG07: the objective's stable id — it follows the wording across plan
   * revisions (family-svc `assignWeeklyObjectiveIds`). Null only on a row
   * written before migration 0398 that was never backfilled.
   */
  id?: string | null;
  /** The plan revision in which this wording first appeared. */
  sinceRevision?: number | null;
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
              id: typeof o.id === "string" && o.id ? o.id : null,
              sinceRevision: Number.isInteger(o.sinceRevision) ? Number(o.sinceRevision) : null,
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
  // The one ordering family-svc also uses to report `inUse` to the teacher.
  candidates.sort(compareWeeklyPlanPrecedence);
  return candidates[0];
}

export interface SelectedWeeklyObjective {
  /** Position in the CURRENT revision — for display only, never an evidence key. */
  index: number;
  /** SG07: the stable plan-objective id this session's evidence binds to. */
  planObjectiveId: string | null;
  /** SG07: digest of the wording served — the content half of the binding. */
  contentHash: string;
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
    planObjectiveId: chosen.id ?? null,
    contentHash: weeklyObjectiveContentHash(chosen.text),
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
 * What a completed session recorded about the weekly objective it served
 * (`lesson_sessions.curriculum_provenance.weeklyPlan` + `objectiveBinding`).
 */
export interface WeeklyEvidenceRow {
  /** The plan revision the session was launched under. */
  planRevision: number | null;
  /** SG07: the stable plan-objective id (absent on pre-0398 sessions). */
  planObjectiveId: string | null;
  /** The position at launch — diagnostic; only ever trusted within the SAME revision. */
  objectiveIndex: number | null;
  /** The wording served at launch. */
  objectiveText: string | null;
  /** Digest of that wording (absent on pre-0398 sessions). */
  objectiveContentHash: string | null;
  /** `bound` | `unbound` | `bridge` (absent on pre-BX06 rows → `bound`). */
  bindingState: string | null;
}

/**
 * SG07 — which objective of the plan's CURRENT revision a piece of evidence
 * belongs to, or null when it belongs to none (historical evidence: it stays
 * on the session it was earned in and credits nothing now).
 *
 * Equivalence policy, in order:
 *  1. Evidence that names a plan-objective id binds to the current objective
 *     with that id, provided the wording it recorded is still the wording of
 *     that objective. An id that is gone, or whose wording changed, is
 *     historical. (Ids are content-bound, so this is a double check.)
 *  2. Evidence from before ids existed binds by the wording it recorded: the
 *     current objective with the same normalized wording. Several objectives
 *     with identical wording are interchangeable; the one at the recorded
 *     position wins only when the revision is unchanged, else the first.
 *  3. Evidence with neither an id nor wording binds by position ONLY within
 *     the exact revision it was earned under — the one case where a position
 *     still means the same objective.
 *
 * Position alone never carries evidence across a revision.
 */
export function currentObjectiveForEvidence(
  plan: Pick<ActiveWeeklyPlan, "revision" | "objectives">,
  row: WeeklyEvidenceRow,
): WeeklyPlanObjective | null {
  const sameRevision = row.planRevision !== null && row.planRevision === plan.revision;
  if (row.planObjectiveId) {
    const hit = plan.objectives.find((o) => o.id === row.planObjectiveId);
    if (!hit) return null;
    if (row.objectiveContentHash) {
      return row.objectiveContentHash === weeklyObjectiveContentHash(hit.text) ? hit : null;
    }
    if (row.objectiveText) {
      return normalizeWeeklyObjectiveText(row.objectiveText) === normalizeWeeklyObjectiveText(hit.text) ? hit : null;
    }
    return hit;
  }
  if (row.objectiveText) {
    const wording = normalizeWeeklyObjectiveText(row.objectiveText);
    const same = plan.objectives.filter((o) => normalizeWeeklyObjectiveText(o.text) === wording);
    if (same.length === 0) return null;
    const atRecordedPosition = sameRevision ? same.find((o) => o.orderIndex === row.objectiveIndex) : undefined;
    return atRecordedPosition ?? same[0]!;
  }
  if (sameRevision && row.objectiveIndex !== null) {
    return plan.objectives.find((o) => o.orderIndex === row.objectiveIndex) ?? null;
  }
  return null;
}

/**
 * The current-revision position (as the string the coverage read compares)
 * of the objective a session's raw provenance belongs to; null when it
 * belongs to none.
 */
export function currentObjectiveIndexForEvidence(
  plan: Pick<ActiveWeeklyPlan, "revision" | "objectives">,
  raw: Parameters<typeof weeklyEvidenceRowFrom>[0],
): string | null {
  const objective = currentObjectiveForEvidence(plan, weeklyEvidenceRowFrom(raw));
  return objective ? String(objective.orderIndex) : null;
}

export interface WeeklyObjectiveEvidence {
  /** Current-revision positions of the objectives with completion evidence. */
  completed: Set<number>;
  /** Current-revision positions served only as unbound practice (BX06). */
  deferred: Set<number>;
  /** SG07: the stable ids behind `completed` (objectives that have one). */
  completedObjectiveIds: Set<string>;
  /** Evidence rows that belong to no objective of the current revision. */
  historical: number;
}

function emptyEvidence(): WeeklyObjectiveEvidence {
  return { completed: new Set(), deferred: new Set(), completedObjectiveIds: new Set(), historical: 0 };
}

/**
 * Pure: fold evidence rows onto the plan's CURRENT revision. The returned
 * positions are derived from identity (see `currentObjectiveForEvidence`);
 * they are a view for `selectWeeklyObjective`, not a stored key. Repeating a
 * session for the same objective adds nothing (sets), so a reload or retry
 * never double-credits.
 *
 * BX06: only a session that TAUGHT the objective completes it — its
 * `objectiveBinding.state` is `bound`, or the binding is absent (rows written
 * before BX06). A `bridge` session builds toward the objective and credits
 * nothing, so the objective stays selected until the learner reaches it. An
 * `unbound` session was practice that did not teach the objective: it only
 * DEFERS the objective (see selectWeeklyObjective), never completes it.
 */
export function reconcileWeeklyEvidence(
  plan: Pick<ActiveWeeklyPlan, "revision" | "objectives">,
  rows: ReadonlyArray<WeeklyEvidenceRow>,
): WeeklyObjectiveEvidence {
  const out = emptyEvidence();
  for (const row of rows) {
    const state = row.bindingState ?? "bound";
    // "bridge" (and any unknown state): no evidence either way.
    if (state !== "bound" && state !== "unbound") continue;
    const objective = currentObjectiveForEvidence(plan, row);
    if (!objective) {
      out.historical += 1;
      continue;
    }
    if (state === "bound") {
      out.completed.add(objective.orderIndex);
      if (objective.id) out.completedObjectiveIds.add(objective.id);
    } else {
      out.deferred.add(objective.orderIndex);
    }
  }
  for (const idx of out.completed) out.deferred.delete(idx);
  return out;
}

const intOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : null;
};

/** Normalize one raw provenance projection into an evidence row. */
export function weeklyEvidenceRowFrom(raw: {
  planRevision?: unknown;
  planObjectiveId?: unknown;
  objectiveIndex?: unknown;
  objectiveText?: unknown;
  objectiveContentHash?: unknown;
  bindingState?: unknown;
}): WeeklyEvidenceRow {
  const str = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : null);
  return {
    planRevision: intOrNull(raw.planRevision),
    planObjectiveId: str(raw.planObjectiveId),
    objectiveIndex: intOrNull(raw.objectiveIndex),
    objectiveText: str(raw.objectiveText),
    objectiveContentHash: str(raw.objectiveContentHash),
    bindingState: str(raw.bindingState),
  };
}

/**
 * The learner's evidence for a plan, from COMPLETED sessions whose persisted
 * provenance pins this exact plan (the `curriculum_provenance.weeklyPlan`
 * block the lesson shell persists at launch — no evidence, no advancement),
 * reconciled onto the plan's current revision by objective identity (SG07).
 *
 * `plan` is the plan being served. A bare plan id is still accepted: the
 * current row is then read here so the same reconciliation applies.
 */
export async function fetchWeeklyObjectiveEvidence(
  db: any,
  learnerId: string,
  plan: Pick<ActiveWeeklyPlan, "id" | "revision" | "objectives"> | string,
): Promise<WeeklyObjectiveEvidence> {
  if (!db) return emptyEvidence();
  let current: Pick<ActiveWeeklyPlan, "id" | "revision" | "objectives">;
  if (typeof plan === "string") {
    const [row] = await db.select().from(weeklyPlans).where(eq(weeklyPlans.id, plan)).limit(1);
    if (!row) return emptyEvidence();
    current = normalize(row);
  } else {
    current = plan;
  }
  const wp = sql`${lessonSessions.curriculumProvenance} -> 'weeklyPlan'`;
  const rows = await db
    .select({
      planRevision: sql<string | null>`${wp} ->> 'revision'`,
      planObjectiveId: sql<string | null>`${wp} ->> 'planObjectiveId'`,
      objectiveIndex: sql<string | null>`${wp} ->> 'objectiveIndex'`,
      objectiveText: sql<string | null>`${wp} ->> 'objectiveText'`,
      objectiveContentHash: sql<string | null>`${wp} ->> 'objectiveContentHash'`,
      bindingState: sql<string>`coalesce(${lessonSessions.curriculumProvenance} -> 'objectiveBinding' ->> 'state', 'bound')`,
    })
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.status, "COMPLETED"),
        sql`${wp} ->> 'id' = ${current.id}`,
      ),
    );
  return reconcileWeeklyEvidence(current, rows.map(weeklyEvidenceRowFrom));
}

/** Current-revision positions this learner COMPLETED (bound or legacy sessions). */
export async function fetchCompletedWeeklyObjectiveIndexes(
  db: any,
  learnerId: string,
  plan: Pick<ActiveWeeklyPlan, "id" | "revision" | "objectives"> | string,
): Promise<Set<number>> {
  return (await fetchWeeklyObjectiveEvidence(db, learnerId, plan)).completed;
}

/**
 * The `weeklyPlan` provenance block a session persists at launch: the plan,
 * the exact revision, and the objective's stable id + wording digest. The
 * position rides along for display and for pre-0398 readers only.
 */
export function weeklyPlanEvidenceBinding(selected: Pick<SelectedWeeklyObjective, "planObjectiveId" | "contentHash">): {
  planObjectiveId: string | null;
  objectiveContentHash: string;
} {
  return { planObjectiveId: selected.planObjectiveId, objectiveContentHash: selected.contentHash };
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
