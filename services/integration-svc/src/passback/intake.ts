/**
 * IX04 — passback intake (contract §E): one validated LMS activity event →
 * zero or more `lms_passback_attempts` rows.
 *
 * Everything is scoped by the event's tenant (already proven equal to the
 * service call's x-tenant-id by the route):
 *   - the learner must belong to the tenant, else nothing happens;
 *   - candidate assignments are the tenant's ACTIVE `lms_assignments` in a
 *     classroom the learner is actively enrolled in, created no later than
 *     the activity, whose activity matches the event (below);
 *   - `activity.lmsAssignmentId`, when present, narrows to that one id (it
 *     never widens: every rule above still applies).
 *
 * No match → nothing is recorded: AIVO work done outside an assignment is
 * visible to the teacher in AIVO and posts nothing to the LMS.
 *
 * Each match inserts one ledger row keyed by
 * lmsPassbackIdempotencyKey(assignment, eventType, sourceEventId) with
 * ON CONFLICT DO NOTHING — a re-delivered event records nothing new.
 */
import { and, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import {
  classroomEnrollments,
  classrooms,
  learners,
  lmsAssignments,
  lmsPassbackAttempts,
  lmsPassbackIdempotencyKey,
  type LmsActivityType,
} from "@aivo/db";
import type { LmsActivityEvent } from "./event.js";
import { computeAttemptScore } from "./score-rule.js";
import { findLearnerExternalUserId } from "./links.js";

/** The (activity_type, activity_id) pairs an event can satisfy. */
export function candidateActivities(event: Pick<LmsActivityEvent, "eventType" | "activity">): Array<{
  activityType: LmsActivityType;
  activityId: string;
}> {
  const a = event.activity;
  const out: Array<{ activityType: LmsActivityType; activityId: string }> = [];
  switch (event.eventType) {
    case "learning.lesson_completed":
      if (a.tutorSlug) {
        out.push({ activityType: "tutor_unit", activityId: a.tutorSlug });
        if (a.unitId) out.push({ activityType: "tutor_unit", activityId: `${a.tutorSlug}:${a.unitId}` });
      }
      for (const skill of a.skillIds ?? []) out.push({ activityType: "skill_practice", activityId: skill });
      break;
    case "assessment.completed":
      if (a.assessmentId) out.push({ activityType: "assessment", activityId: a.assessmentId });
      break;
    case "homework.session.completed":
      if (a.homeworkAssignmentId) out.push({ activityType: "homework", activityId: a.homeworkAssignmentId });
      if (a.tutorSlug) out.push({ activityType: "homework", activityId: `tutor:${a.tutorSlug}` });
      break;
  }
  return out;
}

/** Pure predicate mirror of the SQL match (used by tests and as a re-check). */
export function activityMatches(
  assignment: { activityType: LmsActivityType; activityId: string },
  event: Pick<LmsActivityEvent, "eventType" | "activity">,
): boolean {
  return candidateActivities(event).some(
    (c) => c.activityType === assignment.activityType && c.activityId === assignment.activityId,
  );
}

export interface IntakeResult {
  matched: number;
  recorded: number;
}

export async function recordLmsActivityEvent(db: any, event: LmsActivityEvent): Promise<IntakeResult> {
  const { tenantId, learnerId } = event;

  const [learner] = await db
    .select({ id: learners.id })
    .from(learners)
    // Round 2 / R: the district's LMS no longer writes into the record of a
    // learner released from the district (left / graduated).
    .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId), isNull(learners.districtReleasedAt)))
    .limit(1);
  if (!learner) return { matched: 0, recorded: 0 };

  const candidates = candidateActivities(event);
  if (candidates.length === 0) return { matched: 0, recorded: 0 };

  const enrollments = await db
    .select({ classroomId: classroomEnrollments.classroomId })
    .from(classroomEnrollments)
    .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
    .where(
      and(
        eq(classroomEnrollments.learnerId, learnerId),
        isNull(classroomEnrollments.removedAt),
        eq(classrooms.tenantId, tenantId),
      ),
    );
  const classroomIds = [...new Set<string>(enrollments.map((e: any) => String(e.classroomId)))];
  if (classroomIds.length === 0) return { matched: 0, recorded: 0 };

  const activityClauses: SQL[] = candidates.map(
    (c) => and(eq(lmsAssignments.activityType, c.activityType), eq(lmsAssignments.activityId, c.activityId))!,
  );
  const filters: SQL[] = [
    eq(lmsAssignments.tenantId, tenantId),
    eq(lmsAssignments.status, "active"),
    inArray(lmsAssignments.classroomId, classroomIds),
    // created_at carries microseconds, occurredAt milliseconds: compare at
    // millisecond precision so an activity in the assignment's own
    // millisecond is not lost to sub-ms rounding.
    sql`date_trunc('milliseconds', ${lmsAssignments.createdAt}) <= ${event.occurredAt.toISOString()}::timestamptz`,
    or(...activityClauses)!,
  ];
  if (event.activity.lmsAssignmentId) filters.push(eq(lmsAssignments.id, event.activity.lmsAssignmentId));

  const rows = await db.select().from(lmsAssignments).where(and(...filters));
  const matches = (rows as any[]).filter((r) => activityMatches(r, event));

  let recorded = 0;
  for (const assignment of matches) {
    const score = computeAttemptScore(
      {
        activityType: assignment.activityType,
        activityId: assignment.activityId,
        gradingMode: assignment.gradingMode,
        scoreMaximum: Number(assignment.scoreMaximum),
      },
      event,
    );
    const externalUserId = await findLearnerExternalUserId(db, {
      tenantId,
      provider: assignment.provider,
      issuer: assignment.issuer ?? "",
      learnerId,
      connectionId: assignment.connectionId,
    });
    const inserted = await db
      .insert(lmsPassbackAttempts)
      .values({
        tenantId,
        assignmentId: assignment.id,
        learnerId,
        sourceEventType: event.eventType,
        sourceEventId: event.sourceEventId,
        idempotencyKey: lmsPassbackIdempotencyKey(assignment.id, event.eventType, event.sourceEventId),
        status: externalUserId ? "pending" : "skipped",
        lastError: externalUserId ? null : "learner_not_linked",
        scoreBasis: score.scoreBasis,
        basisReason: score.basisReason,
        scoreGiven: score.scoreGiven,
        scoreMaximum: Number(assignment.scoreMaximum),
        activityProgress: "Completed",
        gradingProgress: score.gradingProgress,
        occurredAt: event.occurredAt,
        nextAttemptAt: new Date(),
      })
      .onConflictDoNothing()
      .returning({ id: lmsPassbackAttempts.id });
    recorded += inserted.length;
  }
  return { matched: matches.length, recorded };
}
