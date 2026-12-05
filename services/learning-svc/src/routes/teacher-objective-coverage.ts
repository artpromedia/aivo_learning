/**
 * IX03 item 3 (contract B.12, FX06 item 3) — the teacher's "taught vs
 * labelled" view for this week's class objective.
 *
 * GET /api/learning/teacher/classes/:classroomId/objective-coverage
 *       ?subject=&week=YYYY-MM-DD&include=students
 *   → { classroomId, subject, week, objectiveSource, reason, objectives[],
 *       studentRowsVisible, students }
 *
 * Per class (counts) and, with `include=students`, per student: taught
 * (bound), building toward it (bridge, with the child's own delivery band),
 * practice only (unbound), not started — decided from the persisted lesson
 * provenance by services/objective-coverage.ts.
 *
 * Authority is re-derived on every request (requireClassTeacherAccess): the
 * classroom's teacher of record or an ACTIVE co-teacher, same tenant —
 * 404 classroom_not_found / 403 not_class_teacher otherwise. No admin,
 * parent or learner access in v1. Student rows only ever cover learners
 * with a LIVE enrollment in this classroom (classroomRoster), so a removed
 * child drops out on the next read. Without `include=students` the body
 * carries `students: null`, so a class display can never render rows.
 *
 * "This week's objective" resolves from the classroom's READY weekly plan
 * covering the week (the same pick fetchActiveWeeklyPlan makes for the class
 * leg), else the unit of the classroom's active syllabus assignment whose
 * pacing window overlaps the ISO week, else none (typed reason).
 */
import type { FastifyInstance } from "fastify";
import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { callInternalService } from "@aivo/security";
import {
  adaptiveMasteryEvidence,
  classrooms,
  curriculumAssignments,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  lessonSessions,
  schoolCalendars,
  tenants,
  weeklyPlans,
} from "@aivo/db";
import { canonicalSubjectKey } from "@aivo/scoring";
import { refuse } from "../lib/learning-experience.js";
import { classroomRoster } from "../services/classroom/authority.js";
import { DEFAULT_LEARNER_TIMEZONE, todayInTimezone } from "../services/holiday-target.js";
import {
  buildObjectiveCoverage,
  buildClassObjectiveStatusSignalBatches,
  classObjectiveStatusSignalIdempotencyKey,
  isIsoDate,
  isoWeekContaining,
  syllabusUnitObjectives,
  weeklyPlanObjectives,
  type ClassObjectiveWeek,
  type CoverageSessionRow,
} from "../services/objective-coverage.js";
import { PROPOSED_MAPPINGS_STEER_KEY } from "../services/objective-skill-mapping.js";
import {
  currentObjectiveIndexForEvidence,
  normalizeWeeklyPlan,
  type ActiveWeeklyPlan,
} from "../services/weekly-plan-target.js";
import { requireClassTeacherAccess } from "./classroom-live.js";
import { learningRouteLog } from "../lib/route-log.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

type Classroom = {
  id: string;
  tenantId: string;
  schoolId: string;
  name: string;
  gradeLevel: string | null;
  subject: string | null;
  teacherId: string | null;
};

/** Newest CLASSROOM calendar's zone, else the school's, else America/Chicago (contract B.12). */
async function classroomTimezone(db: any, classroom: Classroom): Promise<string> {
  for (const [scopeType, scopeId] of [
    ["CLASSROOM", classroom.id],
    ["SCHOOL", classroom.schoolId],
  ] as const) {
    if (!scopeId) continue;
    const [row] = await db
      .select({ timezone: schoolCalendars.timezone })
      .from(schoolCalendars)
      .where(
        and(
          eq(schoolCalendars.tenantId, classroom.tenantId),
          eq(schoolCalendars.scopeType, scopeType),
          eq(schoolCalendars.scopeId, scopeId),
        ),
      )
      .orderBy(desc(schoolCalendars.createdAt))
      .limit(1);
    if (typeof row?.timezone === "string" && row.timezone) return row.timezone;
  }
  return DEFAULT_LEARNER_TIMEZONE;
}

/** BX06 contract B: the tenant key that lets `proposed` mappings steer (strictly true). */
async function proposedMappingsSteer(db: any, tenantId: string): Promise<boolean> {
  const [row] = await db.select({ settings: tenants.settings }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  const settings = row?.settings;
  return Boolean(settings && typeof settings === "object" && (settings as Record<string, unknown>)[PROPOSED_MAPPINGS_STEER_KEY] === true);
}

/** The classroom's READY weekly plan covering `week` for the subject (newest week, then revision). */
async function classWeeklyPlan(db: any, classroom: Classroom, subjectKey: string, week: string): Promise<ActiveWeeklyPlan | null> {
  const rows = await db
    .select()
    .from(weeklyPlans)
    .where(
      and(
        eq(weeklyPlans.tenantId, classroom.tenantId),
        eq(weeklyPlans.scopeType, "CLASSROOM"),
        eq(weeklyPlans.scopeId, classroom.id),
        eq(weeklyPlans.state, "READY"),
        lte(weeklyPlans.weekStart, week),
        gte(weeklyPlans.weekEnd, week),
      ),
    );
  const plans = rows
    .map((r: Record<string, unknown>) => normalizeWeeklyPlan(r))
    .filter((p: ActiveWeeklyPlan) => canonicalSubjectKey(p.subject) === subjectKey && p.objectives.length > 0);
  plans.sort((a: ActiveWeeklyPlan, b: ActiveWeeklyPlan) =>
    a.weekStart !== b.weekStart ? (a.weekStart > b.weekStart ? -1 : 1) : b.revision - a.revision,
  );
  return plans[0] ?? null;
}

/**
 * The paced unit of the classroom's active syllabus assignment for the ISO
 * week: the version's first unit (term, order) whose pacing window overlaps
 * the week, with its objectives in order. Null when nothing is paced there.
 */
async function classSyllabusUnitObjectives(
  db: any,
  classroom: Classroom,
  subjectKey: string,
  week: string,
  window: { start: string; end: string },
): Promise<Array<{ id: string; objectiveText: string; mappingStatus: string | null }> | null> {
  const assignments = await db
    .select({
      versionId: curriculumAssignments.curriculumVersionId,
      subject: curriculumAssignments.subject,
      precedence: curriculumAssignments.precedence,
      effectiveFrom: curriculumAssignments.effectiveFrom,
    })
    .from(curriculumAssignments)
    .where(
      and(
        eq(curriculumAssignments.tenantId, classroom.tenantId),
        eq(curriculumAssignments.scopeType, "CLASSROOM"),
        eq(curriculumAssignments.scopeId, classroom.id),
        eq(curriculumAssignments.status, "active"),
        lte(curriculumAssignments.effectiveFrom, week),
        or(isNull(curriculumAssignments.effectiveTo), gte(curriculumAssignments.effectiveTo, week)),
      ),
    )
    .orderBy(desc(curriculumAssignments.precedence), desc(curriculumAssignments.effectiveFrom));
  const assignment = assignments.find((a: { subject: string }) => canonicalSubjectKey(a.subject) === subjectKey);
  if (!assignment) return null;
  const [unit] = await db
    .select({ id: curriculumVersionUnits.id })
    .from(curriculumVersionUnits)
    .where(
      and(
        eq(curriculumVersionUnits.versionId, assignment.versionId),
        lte(curriculumVersionUnits.pacingStart, window.end),
        gte(curriculumVersionUnits.pacingEnd, window.start),
      ),
    )
    .orderBy(asc(curriculumVersionUnits.termNumber), asc(curriculumVersionUnits.orderIndex))
    .limit(1);
  if (!unit) return null;
  return db
    .select({
      id: curriculumUnitObjectives.id,
      objectiveText: curriculumUnitObjectives.objectiveText,
      mappingStatus: curriculumUnitObjectives.mappingStatus,
    })
    .from(curriculumUnitObjectives)
    .where(eq(curriculumUnitObjectives.unitId, unit.id))
    .orderBy(asc(curriculumUnitObjectives.orderIndex));
}

async function resolveObjectiveCoverageForClass(
  db: any,
  classroom: Classroom,
  subjectKey: string,
  requestedWeek: string,
  includeStudents: boolean,
) {
  const timezone = await classroomTimezone(db, classroom);
  let objectiveWeek: ClassObjectiveWeek;
  const plan = await classWeeklyPlan(db, classroom, subjectKey, requestedWeek);
  if (plan) {
    objectiveWeek = {
      source: "weekly_plan",
      window: { start: plan.weekStart, end: plan.weekEnd },
      planId: plan.id,
      objectives: weeklyPlanObjectives(plan, await proposedMappingsSteer(db, classroom.tenantId)),
    };
  } else {
    const window = isoWeekContaining(requestedWeek);
    const unitObjectives = await classSyllabusUnitObjectives(db, classroom, subjectKey, requestedWeek, window);
    objectiveWeek = unitObjectives && unitObjectives.length
      ? {
          source: "syllabus_unit",
          window,
          planId: null,
          objectives: syllabusUnitObjectives(unitObjectives, await proposedMappingsSteer(db, classroom.tenantId)),
        }
      : { source: null, window, planId: null, objectives: [] };
  }

  const roster = await classroomRoster(db, classroom);
  let sessions: CoverageSessionRow[] = [];
  if (objectiveWeek.source && roster.length) {
    const sessionDay = sql`coalesce(${lessonSessions.effectiveDate}, ((${lessonSessions.startedAt} AT TIME ZONE 'UTC') AT TIME ZONE ${timezone})::date)`;
    const rows = await db
      .select({
        sessionId: lessonSessions.id,
        learnerId: lessonSessions.learnerId,
        subject: lessonSessions.subject,
        status: lessonSessions.status,
        deliveryLevel: sql<string | null>`coalesce(${lessonSessions.deliveryLevel}, (
          select alp.instruction_contract -> 'curriculum' ->> 'deliveryLevel'
          from adaptive_lesson_plans alp
          where alp.lesson_session_id = lesson_sessions.id and alp.tenant_id = lesson_sessions.tenant_id
          order by alp.created_at desc
          limit 1
        ))`,
        weeklyPlanId: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'id'`,
        weeklyPlanObjectiveIndex: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'objectiveIndex'`,
        weeklyPlanRevision: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'revision'`,
        weeklyPlanObjectiveId: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'planObjectiveId'`,
        weeklyPlanObjectiveText: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'objectiveText'`,
        weeklyPlanObjectiveHash: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'objectiveContentHash'`,
        bindingState: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'objectiveBinding' ->> 'state'`,
        bindingObjectiveId: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'objectiveBinding' ->> 'objectiveId'`,
        curriculumObjectiveIds: lessonSessions.curriculumObjectiveIds,
        completedAt: lessonSessions.completedAt,
        startedAt: lessonSessions.startedAt,
      })
      .from(lessonSessions)
      .where(
        and(
          eq(lessonSessions.tenantId, classroom.tenantId),
          inArray(
            lessonSessions.learnerId,
            roster.map((r) => r.learnerId),
          ),
          inArray(lessonSessions.status, ["COMPLETED", "STARTED", "IN_PROGRESS"]),
          sql`${sessionDay} BETWEEN ${objectiveWeek.window.start}::date AND ${objectiveWeek.window.end}::date`,
        ),
      );
    const evidenceRows = rows.length
      ? await db
          .select({
            lessonSessionId: adaptiveMasteryEvidence.lessonSessionId,
            attempted: adaptiveMasteryEvidence.attempted,
            correct: adaptiveMasteryEvidence.correct,
            hintsUsed: adaptiveMasteryEvidence.hintsUsed,
            outcome: adaptiveMasteryEvidence.outcome,
          })
          .from(adaptiveMasteryEvidence)
          .where(
            and(
              eq(adaptiveMasteryEvidence.tenantId, classroom.tenantId),
              inArray(adaptiveMasteryEvidence.learnerId, roster.map((r) => r.learnerId)),
              inArray(adaptiveMasteryEvidence.lessonSessionId, rows.map((row: any) => row.sessionId)),
            ),
          )
      : [];
    const learningBySession = new Map<string, { gradedAttempts: number; independentCorrect: number }>();
    for (const evidence of evidenceRows) {
      const current = learningBySession.get(evidence.lessonSessionId) ?? { gradedAttempts: 0, independentCorrect: 0 };
      const attempted = Math.max(0, Math.floor(Number(evidence.attempted) || 0));
      const correct = Math.min(attempted, Math.max(0, Math.floor(Number(evidence.correct) || 0)));
      current.gradedAttempts += attempted;
      if (evidence.outcome === "mastered_independent" && evidence.hintsUsed === 0) {
        current.independentCorrect += correct;
      }
      learningBySession.set(evidence.lessonSessionId, current);
    }
    sessions = rows.map(
      ({
        sessionId,
        completedAt,
        startedAt,
        weeklyPlanRevision,
        weeklyPlanObjectiveId,
        weeklyPlanObjectiveText,
        weeklyPlanObjectiveHash,
        ...row
      }: any) => {
        const learningEvidence = learningBySession.get(sessionId);
        return {
          ...row,
          weeklyPlanObjectiveIndex:
            plan && row.weeklyPlanId === plan.id
              ? (currentObjectiveIndexForEvidence(plan, {
                  planRevision: weeklyPlanRevision,
                  planObjectiveId: weeklyPlanObjectiveId,
                  objectiveIndex: row.weeklyPlanObjectiveIndex,
                  objectiveText: weeklyPlanObjectiveText,
                  objectiveContentHash: weeklyPlanObjectiveHash,
                }) ?? null)
              : row.weeklyPlanObjectiveIndex,
          at: completedAt ?? startedAt ?? null,
          ...(learningEvidence ? { learningEvidence } : {}),
        };
      },
    );
  }

  return buildObjectiveCoverage({
    classroomId: classroom.id,
    subject: subjectKey,
    timezone,
    week: objectiveWeek,
    roster: roster.map((r) => ({ learnerId: r.learnerId, displayName: r.displayName })),
    sessions,
    includeStudents,
  });
}

export async function produceClassObjectiveStatusSignals(
  db: any,
  input: { classroomId: string; weekOf: string; subject?: string },
): Promise<{ emittedSignals: number; failedLearners: string[] }> {
  if (!isIsoDate(input.weekOf)) throw new Error("weekOf must be a YYYY-MM-DD date");
  const [classroom] = (await db
    .select({
      id: classrooms.id,
      tenantId: classrooms.tenantId,
      schoolId: classrooms.schoolId,
      name: classrooms.name,
      gradeLevel: classrooms.gradeLevel,
      subject: classrooms.subject,
      teacherId: classrooms.teacherId,
    })
    .from(classrooms)
    .where(eq(classrooms.id, input.classroomId))
    .limit(1)) as Classroom[];
  if (!classroom) return { emittedSignals: 0, failedLearners: [] };

  const weekOf = isoWeekContaining(input.weekOf).start;
  let subjectValues: string[] = [];
  if (input.subject ?? classroom.subject) {
    subjectValues = [input.subject ?? classroom.subject!];
  } else {
    const [plans, assignments] = await Promise.all([
      db
        .select({ subject: weeklyPlans.subject })
        .from(weeklyPlans)
        .where(
          and(
            eq(weeklyPlans.tenantId, classroom.tenantId),
            eq(weeklyPlans.scopeType, "CLASSROOM"),
            eq(weeklyPlans.scopeId, classroom.id),
            eq(weeklyPlans.state, "READY"),
            lte(weeklyPlans.weekStart, weekOf),
            gte(weeklyPlans.weekEnd, weekOf),
          ),
        ),
      db
        .select({ subject: curriculumAssignments.subject })
        .from(curriculumAssignments)
        .where(
          and(
            eq(curriculumAssignments.tenantId, classroom.tenantId),
            eq(curriculumAssignments.scopeType, "CLASSROOM"),
            eq(curriculumAssignments.scopeId, classroom.id),
            eq(curriculumAssignments.status, "active"),
            lte(curriculumAssignments.effectiveFrom, weekOf),
            or(isNull(curriculumAssignments.effectiveTo), gte(curriculumAssignments.effectiveTo, weekOf)),
          ),
        ),
    ]);
    subjectValues = [...plans, ...assignments].map((row: { subject: string }) => row.subject);
  }
  const subjectKeys = [...new Set(subjectValues.map(canonicalSubjectKey).filter((key): key is string => Boolean(key)))];
  if (subjectKeys.length === 0) return { emittedSignals: 0, failedLearners: [] };

  const baseUrl = (process.env.RECOMMENDATION_SVC_URL || "http://localhost:3066").replace(/\/+$/, "");
  let emittedSignals = 0;
  const failedLearners = new Set<string>();

  for (const subjectKey of subjectKeys) {
    const coverage = await resolveObjectiveCoverageForClass(db, classroom, subjectKey, weekOf, true);
    const batches = buildClassObjectiveStatusSignalBatches(coverage);
    for (const batch of batches) {
      for (const signal of batch.signals) {
        const result = await callInternalService({
          serviceName: "learning-svc",
          audience: "recommendation-svc",
          tenantId: classroom.tenantId,
          idempotencyKey: classObjectiveStatusSignalIdempotencyKey(batch.learnerId, signal.metadata),
          method: "POST",
          url: `${baseUrl}/api/recommendations/candidates`,
          retries: 1,
          timeoutMs: 4000,
          body: {
            learnerId: batch.learnerId,
            tenantId: classroom.tenantId,
            signals: [signal],
          },
        });
        if (!result.ok) {
          failedLearners.add(batch.learnerId);
          learningRouteLog.logger.warn(
            { classroomId: classroom.id, learnerId: batch.learnerId, weekOf, status: result.status, error: result.error },
            "class objective recommendation signal delivery failed",
          );
          continue;
        }
        emittedSignals += 1;
      }
    }
  }
  return { emittedSignals, failedLearners: [...failedLearners] };
}

export function registerTeacherObjectiveCoverageRoutes(app: FastifyInstance, db: any) {
  app.get(
    "/api/learning/teacher/classes/:classroomId/objective-coverage",
    {
      schema: {
        tags: ["Teacher"],
        operationId: "teacherClassObjectiveCoverage",
        summary: "Taught vs labelled: this week's class objective per class and (opt-in) per student",
        params: { type: "object", required: ["classroomId"], properties: { classroomId: { type: "string" } } },
        querystring: {
          type: "object",
          properties: {
            subject: { type: "string" },
            week: { type: "string" },
            include: { type: "string" },
          },
        },
        response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
      },
    },
    async (request, reply) => {
      const { classroomId } = request.params as { classroomId: string };
      const scope = await requireClassTeacherAccess(db, request, reply, classroomId);
      if (!scope) return;
      const classroom = scope.classroom;
      const query = request.query as { subject?: string; week?: string; include?: string };

      const subjectKey = canonicalSubjectKey(query.subject ?? null) ?? canonicalSubjectKey(classroom.subject);
      if (!subjectKey) {
        return refuse(reply, 400, "subject_required", "name a subject (the class has none on record)", { retryable: false });
      }
      if (query.week !== undefined && !isIsoDate(query.week)) {
        return refuse(reply, 400, "invalid_week", "week must be a YYYY-MM-DD date", { retryable: false });
      }
      const timezone = await classroomTimezone(db, classroom);
      const week = query.week ?? todayInTimezone(timezone);
      const includeStudents = query.include === "students";
      const steerProposed = await proposedMappingsSteer(db, classroom.tenantId);

      let objectiveWeek: ClassObjectiveWeek;
      const plan = await classWeeklyPlan(db, classroom, subjectKey, week);
      if (plan) {
        objectiveWeek = {
          source: "weekly_plan",
          window: { start: plan.weekStart, end: plan.weekEnd },
          planId: plan.id,
          objectives: weeklyPlanObjectives(plan, steerProposed),
        };
      } else {
        const window = isoWeekContaining(week);
        const unitObjectives = await classSyllabusUnitObjectives(db, classroom, subjectKey, week, window);
        objectiveWeek = unitObjectives && unitObjectives.length
          ? { source: "syllabus_unit", window, planId: null, objectives: syllabusUnitObjectives(unitObjectives, steerProposed) }
          : { source: null, window, planId: null, objectives: [] };
      }

      // Live roster only (removed enrollments and other tenants drop out).
      const roster = await classroomRoster(db, classroom);
      let sessions: CoverageSessionRow[] = [];
      if (objectiveWeek.source && roster.length) {
        const sessionDay = sql`coalesce(${lessonSessions.effectiveDate}, ((${lessonSessions.startedAt} AT TIME ZONE 'UTC') AT TIME ZONE ${timezone})::date)`;
        const rows = await db
          .select({
            sessionId: lessonSessions.id,
            learnerId: lessonSessions.learnerId,
            subject: lessonSessions.subject,
            status: lessonSessions.status,
            // The Lesson Shell insert writes no delivery_level column; its
            // band is on the session's newest adaptive plan (the instruction
            // contract's curriculum.deliveryLevel). Teacher-only, and
            // buildObjectiveCoverage shows it only on that child's own
            // building_toward cell. The correlation is spelled out: drizzle
            // renders a column here unqualified, which the subquery would
            // read as its own.
            deliveryLevel: sql<string | null>`coalesce(${lessonSessions.deliveryLevel}, (
              select alp.instruction_contract -> 'curriculum' ->> 'deliveryLevel'
              from adaptive_lesson_plans alp
              where alp.lesson_session_id = lesson_sessions.id and alp.tenant_id = lesson_sessions.tenant_id
              order by alp.created_at desc
              limit 1
            ))`,
            weeklyPlanId: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'id'`,
            weeklyPlanObjectiveIndex: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'objectiveIndex'`,
            // SG07: what the session recorded about the objective it served,
            // so its cell is decided by objective identity, not position.
            weeklyPlanRevision: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'revision'`,
            weeklyPlanObjectiveId: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'planObjectiveId'`,
            weeklyPlanObjectiveText: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'objectiveText'`,
            weeklyPlanObjectiveHash: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'weeklyPlan' ->> 'objectiveContentHash'`,
            bindingState: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'objectiveBinding' ->> 'state'`,
            bindingObjectiveId: sql<string | null>`${lessonSessions.curriculumProvenance} -> 'objectiveBinding' ->> 'objectiveId'`,
            curriculumObjectiveIds: lessonSessions.curriculumObjectiveIds,
            completedAt: lessonSessions.completedAt,
            startedAt: lessonSessions.startedAt,
          })
          .from(lessonSessions)
          .where(
            and(
              eq(lessonSessions.tenantId, classroom.tenantId),
              inArray(
                lessonSessions.learnerId,
                roster.map((r) => r.learnerId),
              ),
              inArray(lessonSessions.status, ["COMPLETED", "STARTED", "IN_PROGRESS"]),
              sql`${sessionDay} BETWEEN ${objectiveWeek.window.start}::date AND ${objectiveWeek.window.end}::date`,
            ),
          );
        const evidenceRows = rows.length
          ? await db
              .select({
                lessonSessionId: adaptiveMasteryEvidence.lessonSessionId,
                attempted: adaptiveMasteryEvidence.attempted,
                correct: adaptiveMasteryEvidence.correct,
                hintsUsed: adaptiveMasteryEvidence.hintsUsed,
                outcome: adaptiveMasteryEvidence.outcome,
              })
              .from(adaptiveMasteryEvidence)
              .where(
                and(
                  eq(adaptiveMasteryEvidence.tenantId, classroom.tenantId),
                  inArray(adaptiveMasteryEvidence.learnerId, roster.map((r) => r.learnerId)),
                  inArray(adaptiveMasteryEvidence.lessonSessionId, rows.map((row: any) => row.sessionId)),
                ),
              )
          : [];
        const learningBySession = new Map<string, { gradedAttempts: number; independentCorrect: number }>();
        for (const evidence of evidenceRows) {
          const current = learningBySession.get(evidence.lessonSessionId) ?? { gradedAttempts: 0, independentCorrect: 0 };
          const attempted = Math.max(0, Math.floor(Number(evidence.attempted) || 0));
          const correct = Math.min(attempted, Math.max(0, Math.floor(Number(evidence.correct) || 0)));
          current.gradedAttempts += attempted;
          if (evidence.outcome === "mastered_independent" && evidence.hintsUsed === 0) {
            current.independentCorrect += correct;
          }
          learningBySession.set(evidence.lessonSessionId, current);
        }
        // Drizzle maps the zone-less timestamps as UTC instants.
        sessions = rows.map(
          ({
            sessionId,
            completedAt,
            startedAt,
            weeklyPlanRevision,
            weeklyPlanObjectiveId,
            weeklyPlanObjectiveText,
            weeklyPlanObjectiveHash,
            ...row
          }: any) => {
            const learningEvidence = learningBySession.get(sessionId);
            return {
              ...row,
              // SG07: a session of this plan answers to the objective it was
              // FOR in the plan's current revision (same rule delivery uses);
              // one earned for wording that was since replaced answers to none.
              weeklyPlanObjectiveIndex:
                plan && row.weeklyPlanId === plan.id
                  ? (currentObjectiveIndexForEvidence(plan, {
                      planRevision: weeklyPlanRevision,
                      planObjectiveId: weeklyPlanObjectiveId,
                      objectiveIndex: row.weeklyPlanObjectiveIndex,
                      objectiveText: weeklyPlanObjectiveText,
                      objectiveContentHash: weeklyPlanObjectiveHash,
                    }) ?? null)
                  : row.weeklyPlanObjectiveIndex,
              at: completedAt ?? startedAt ?? null,
              ...(learningEvidence ? { learningEvidence } : {}),
            };
          },
        );
      }

      return buildObjectiveCoverage({
        classroomId: classroom.id,
        subject: subjectKey,
        timezone,
        week: objectiveWeek,
        roster: roster.map((r) => ({ learnerId: r.learnerId, displayName: r.displayName })),
        sessions,
        includeStudents,
      });
    },
  );
}
