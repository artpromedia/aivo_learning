/**
 * Role task-feed producers (GL-F08).
 *
 * The teacher, therapist and caregiver homes each have a working
 * priority-card resolver that was fed FIXED FALSE/ZERO inputs, because
 * nothing produced the tasks behind them:
 *
 *   teacher    reviewQueueCount / classStartingSoon — undefined/false (web),
 *              0/false (mobile);
 *   therapist  accessException, sessionWithinHour, goalAtReviewThreshold,
 *              iepInputRequested — all hardcoded `false`;
 *   caregiver  observationRequested — hardcoded `false`.
 *
 * So those rungs were unreachable, and a home that could not READ its tasks
 * looked identical to a home with no tasks: a failed read rendered "all
 * caught up".
 *
 * Every producer below derives from a REAL fact the platform already stores,
 * and each records its own coverage verdict. A producer that throws yields
 * `unavailable` for its kind — never an empty list that reads as "no work".
 * Class-start times still have no canonical producer; the feed declares
 * `no_producer` rather than inventing a schedule.
 */
import { asc, and, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, notInArray, or, sql } from "drizzle-orm";
import {
  homeworkAssignments,
  homeworkStatusEnum,
  learnerAdultAlerts,
  learnerAdultAlertRecipients,
  learnerTeachers,
  learnerTherapists,
  learners,
  quizSubmissions,
  roleTaskRequests,
  teacherQuizzes,
  therapyGoals,
  therapySessionNoteEntries,
  therapySessions,
} from "@aivo/db";
import {
  createRoleTaskAction,
  KINDS_BY_ROLE,
  NO_PRODUCER,
  type RoleTask,
  type RoleTaskCoverage,
  type RoleTaskFeed,
  type RoleTaskKind,
  type RoleTaskRole,
} from "@aivo/role-tasks";
import { dayRangeInZone, measureGoal, deriveGoalStatus, type DayRange } from "./therapy.js";
import {
  authorizeLearnerRead,
  LEARNER_DETAIL_READ,
  GRADEBOOK_READ,
  OBSERVATION_REQUEST_RECEIVE,
  IEP_INPUT_REQUEST_RECEIVE,
  CAREGIVER_ASSIGNMENTS_READ,
  THERAPY_SESSIONS_READ,
  THERAPY_GOALS_READ,
  SESSIONS_READ,
  listCareTeamLearnerIds,
} from "./learner-read-access.js";

import { taskAfter, taskSortTime, taskPage, taskCursorScope, encodeTaskCursor, decodeTaskCursor, RoleTaskInputError, type TaskPosition } from "./role-task-page.js";

import { runScoped } from "../auth.js";

type HomeworkStatus = (typeof homeworkStatusEnum.enumValues)[number];

/** A session counts as "within the hour" inside this window. */
export const SESSION_SOON_MS = 60 * 60_000;

/**
 * Homework statuses that close an assignment out.
 *
 * These are the `homework_status` enum's own spellings (PROCESSING, READY,
 * IN_PROGRESS, COMPLETED, FAILED) — an earlier lowercase comparison here
 * matched none of them, so a COMPLETED assignment was still reported to the
 * caregiver as something needing their support.
 */
export const CLOSED_ASSIGNMENT_STATUSES: HomeworkStatus[] = ["COMPLETED", "FAILED"];

interface ProducerContext {
  db: any;
  /** The feed's role, as VERIFIED by the route from the caller's claims. */
  role: RoleTaskRole;
  viewerUserId: string;
  tenantId: string;
  now: Date;
  /**
   * The VIEWER's civil day, half-open, resolved in their IANA timezone (see
   * `dayRangeInZone`). "Shared today" has to mean today where the caregiver
   * is: a UTC day boundary tells a caregiver in Los Angeles that an
   * assignment shared at 5pm yesterday was shared today, and hides one
   * shared at 6pm today until tomorrow.
   */
  day: DayRange;
  /** learnerId -> display name, for tasks that name a learner. */
  learnerNames: Map<string, string>;
  learnerId?: string;
  pageSize: number;
  after?: TaskPosition;
}

interface ProducerResult {
  tasks: RoleTask[];
  next?: TaskPosition;
}

type Producer = (ctx: ProducerContext) => Promise<ProducerResult>;

function nameOf(ctx: ProducerContext, learnerId: string | null): string | null {
  if (!learnerId) return null;
  return ctx.learnerNames.get(learnerId) ?? null;
}

// ---------------------------------------------------------------------------
// Producers
// ---------------------------------------------------------------------------

/**
 * Submissions waiting to be graded, on the teacher's OWN quizzes.
 *
 * `submitted_at IS NOT NULL AND graded_at IS NULL` is the obligation as the
 * database already records it — not a threshold this code invents. The
 * teacher's authorship of the quiz is the scope, so one teacher's queue can
 * never include another's.
 *
 * The tenant term is on the QUIZ (the viewer's own), not on the submission:
 * a submission is stored under the LEARNER's tenant, and a learner the
 * teacher is linked to may live in another one (owner decision 2026-11-15).
 * Which learners count is `ids`, the care-team read decision made now, so a
 * learner whose link was revoked drops out whatever tenant they are in.
 */
const gradingDue: Producer = async (ctx) => {
  const ids = await accessibleLearners(ctx, GRADEBOOK_READ);
  if (!ids.length) return { tasks: [] };
  const rows = await ctx.db
    .select({
      submissionId: quizSubmissions.id,
      learnerId: quizSubmissions.learnerId,
      quizId: quizSubmissions.quizId,
      quizTitle: teacherQuizzes.title,
      submittedAt: quizSubmissions.submittedAt,
    })
    .from(quizSubmissions)
    .innerJoin(teacherQuizzes, eq(teacherQuizzes.id, quizSubmissions.quizId))
    .where(
      and(
        eq(teacherQuizzes.teacherUserId, ctx.viewerUserId),
        eq(teacherQuizzes.tenantId, ctx.tenantId),
        inArray(quizSubmissions.learnerId, ids),
        taskAfter(ctx, quizSubmissions.id, quizSubmissions.submittedAt),
        isNotNull(quizSubmissions.submittedAt),
        isNull(quizSubmissions.gradedAt),
      ),
    )
    .orderBy(asc(taskSortTime(quizSubmissions.submittedAt)), asc(quizSubmissions.id))
    .limit(ctx.pageSize + 1);

  return taskPage(ctx, rows, (row: any) => ({
      id: `grading_due:${row.submissionId}`,
      kind: "grading_due" as const,
      learnerId: row.learnerId,
      learnerName: nameOf(ctx, row.learnerId),
      subjectId: row.submissionId,
      subjectType: "quiz_submission",
      // The submission time is a fact; a grading DEADLINE is not recorded
      // anywhere, so dueAt stays null rather than being invented.
      dueAt: null,
      observedAt: ctx.now.toISOString(),
      source: "quiz_submissions.submitted_at & graded_at IS NULL",
      labelKey: "tasks.gradingDue",
      labelParams: {
        quiz: row.quizTitle ?? "",
        submittedAt: row.submittedAt ? new Date(row.submittedAt).toISOString() : "",
      },
      actions: [createRoleTaskAction({ id: "open_submission", quizId: row.quizId, submissionId: row.submissionId, learnerId: row.learnerId })],
    }), (row: any) => ({ id: row.submissionId, at: new Date(row.submittedAt).toISOString() }));
};

/**
 * The viewer's OWN care-team grants that are suspended or revoked.
 *
 * This is an exception the practitioner must act on — they have lost access
 * to a learner they are assigned to — and it is a stored fact
 * (`suspended_at` / `revoked_at`), not an inference.
 */
function accessException(role: "teacher" | "therapist"): Producer {
  return async (ctx) => {
    const table = role === "teacher" ? learnerTeachers : learnerTherapists;
    const userCol = role === "teacher" ? learnerTeachers.teacherUserId : learnerTherapists.therapistUserId;
    const rows = await ctx.db
      .select({
        id: (table as any).id,
        learnerId: (table as any).learnerId,
        status: (table as any).status,
        suspendedAt: (table as any).suspendedAt,
        revokedAt: (table as any).revokedAt,
      })
      .from(table as any)
      .where(
        and(
          eq(userCol, ctx.viewerUserId),
          eq((table as any).tenantId, ctx.tenantId),
          ctx.learnerId ? eq((table as any).learnerId, ctx.learnerId) : undefined,
          taskAfter(ctx, (table as any).id),
          or(isNotNull((table as any).suspendedAt), isNotNull((table as any).revokedAt)),
        ),
      )
      .orderBy(asc((table as any).id))
      .limit(ctx.pageSize + 1);

    return taskPage(ctx, rows, (row: any) => {
        const revoked = Boolean(row.revokedAt);
        return {
          id: `access_exception:${row.id}`,
          kind: "access_exception" as const,
          learnerId: row.learnerId,
          learnerName: null,
          subjectId: row.id,
          subjectType: role === "teacher" ? "learner_teacher" : "learner_therapist",
          dueAt: null,
          observedAt: ctx.now.toISOString(),
          source: revoked ? `${role}_link.revoked_at` : `${role}_link.suspended_at`,
          labelKey: revoked ? "tasks.accessRevoked" : "tasks.accessSuspended",
          labelParams: {
            at: new Date(row.revokedAt ?? row.suspendedAt).toISOString(),
          },
          actions: [createRoleTaskAction({ id: "open_access", role, grantId: row.id, learnerId: row.learnerId })],
        };
      }, (row: any) => ({ id: row.id }));
  };
}

/**
 * The learners whose sessions / goals the viewer may read under `policy`
 * (audit A01 / C01 fix round 2): the CANONICAL care-team decision
 * (`listCareTeamLearnerIds` — canonical grants with their permissions, legacy
 * links at the catalogue defaults, caseload assignments, minus B11
 * tombstones), so a relationship the parent revoked / suspended or a grant
 * that expired feeds no task. A lookup failure throws, which the feed builder
 * reports as `unavailable` for the kind — never as "no work".
 */
async function accessibleLearners(ctx: ProducerContext, policy: typeof THERAPY_SESSIONS_READ): Promise<string[]> {
  const role = ctx.role === "teacher" ? "TEACHER" : ctx.role === "therapist" ? "THERAPIST" : "CAREGIVER";
  const access = await listCareTeamLearnerIds(
    ctx.db,
    { sub: ctx.viewerUserId, tenantId: ctx.tenantId, role },
    policy,
  );
  if (!access.ok) throw new Error(access.reason);
  return ctx.learnerId ? access.learnerIds.filter((id) => id === ctx.learnerId) : access.learnerIds;
}

/** Caseload learner ids for a therapist: the canonical sessions/progress decision, deduped per learner. */
async function therapistCaseload(ctx: ProducerContext): Promise<string[]> {
  return accessibleLearners(ctx, THERAPY_SESSIONS_READ);
}

/**
 * A therapy session starting within the next hour.
 *
 * Half-open and upper-bounded — `>= now AND < now + 1h`. The therapist home
 * used to pass `sessionWithinHour: false` unconditionally.
 */
const sessionWithinHour: Producer = async (ctx) => {
  const ids = await therapistCaseload(ctx);
  if (ids.length === 0) return { tasks: [] };
  const soon = new Date(ctx.now.getTime() + SESSION_SOON_MS);
  const rows = await ctx.db
    .select({
      id: therapySessions.id,
      learnerId: therapySessions.learnerId,
      sessionDate: therapySessions.sessionDate,
    })
    .from(therapySessions)
    .where(
      and(
        inArray(therapySessions.learnerId, ids),
        eq(therapySessions.tenantId, ctx.tenantId),
        taskAfter(ctx, therapySessions.id, therapySessions.sessionDate, false),
        gte(therapySessions.sessionDate, ctx.now),
        lt(therapySessions.sessionDate, soon),
      ),
    )
    .orderBy(asc(taskSortTime(therapySessions.sessionDate)), asc(therapySessions.id))
    .limit(ctx.pageSize + 1);

  return taskPage(ctx, rows, (row: any) => ({
      id: `session_within_hour:${row.id}`,
      kind: "session_within_hour" as const,
      learnerId: row.learnerId,
      learnerName: nameOf(ctx, row.learnerId),
      subjectId: row.id,
      subjectType: "therapy_session",
      // The session's own start IS the due time — a real fact.
      dueAt: new Date(row.sessionDate).toISOString(),
      observedAt: ctx.now.toISOString(),
      source: "therapy_sessions.session_date within 60m",
      labelKey: "tasks.sessionWithinHour",
      labelParams: { startsAt: new Date(row.sessionDate).toISOString() },
      actions: [createRoleTaskAction({ id: "open_session", sessionId: row.id, learnerId: row.learnerId })],
    }), (row: any) => ({ id: row.id, at: new Date(row.sessionDate).toISOString() }));
};

/**
 * A held session whose note of record has not been filed.
 *
 * Reads the canonical note domain (GL-F06): a session is outstanding when no
 * `final`/`amended` entry exists for it. A DRAFT does not discharge the
 * obligation, which is the same rule the notes-due badge applies.
 */
const sessionNoteDue: Producer = async (ctx) => {
  const ids = await therapistCaseload(ctx);
  if (ids.length === 0) return { tasks: [] };
  const rows = await ctx.db
    .select({
      id: therapySessions.id,
      learnerId: therapySessions.learnerId,
      sessionDate: therapySessions.sessionDate,
    })
    .from(therapySessions)
    .where(
      and(
        inArray(therapySessions.learnerId, ids),
        eq(therapySessions.tenantId, ctx.tenantId),
        taskAfter(ctx, therapySessions.id, therapySessions.sessionDate, true),
        // Only sessions that have actually been HELD can owe a note.
        lt(therapySessions.sessionDate, ctx.now),
        sql`not exists (
          select 1 from ${therapySessionNoteEntries}
          where ${therapySessionNoteEntries.sessionId} = ${therapySessions.id}
            and ${therapySessionNoteEntries.state} <> 'draft'
        )`,
        // The pre-canonical mirror still counts: a session whose note text
        // predates the note table is not outstanding.
        or(isNull(therapySessions.notes), eq(sql`btrim(${therapySessions.notes})`, "")),
      ),
    )
    .orderBy(desc(taskSortTime(therapySessions.sessionDate)), desc(therapySessions.id))
    .limit(ctx.pageSize + 1);

  return taskPage(ctx, rows, (row: any) => ({
      id: `session_note_due:${row.id}`,
      kind: "session_note_due" as const,
      learnerId: row.learnerId,
      learnerName: nameOf(ctx, row.learnerId),
      subjectId: row.id,
      subjectType: "therapy_session",
      dueAt: null,
      observedAt: ctx.now.toISOString(),
      source: "therapy_sessions held with no final note entry",
      labelKey: "tasks.sessionNoteDue",
      labelParams: { sessionDate: new Date(row.sessionDate).toISOString() },
      actions: [createRoleTaskAction({ id: "write_note", sessionId: row.id, learnerId: row.learnerId })],
    }), (row: any) => ({ id: row.id, at: new Date(row.sessionDate).toISOString() }));
};

/**
 * A therapy goal whose measurement is stale or below its on-track floor.
 *
 * Uses the SAME `measureGoal` / `deriveGoalStatus` rules the goals endpoint
 * reports (GL-F05), so the card and the list can never disagree — and an
 * UNMEASURED goal does not become a review task, because "unknown" is not
 * "off track".
 */
const goalReviewDue: Producer = async (ctx) => {
  const ids = await accessibleLearners(ctx, THERAPY_GOALS_READ);
  if (ids.length === 0) return { tasks: [] };
  const rows = await ctx.db
    .select()
    .from(therapyGoals)
    .where(
      and(
        inArray(therapyGoals.learnerId, ids),
        eq(therapyGoals.tenantId, ctx.tenantId),
        taskAfter(ctx, therapyGoals.id),
        sql`coalesce(${therapyGoals.status}, '') <> 'completed'`,
      ),
    )
    .orderBy(asc(therapyGoals.id))
    .limit(ctx.pageSize + 1);

  return taskPage(ctx, rows, (goal: any) => {
    const measurement = measureGoal(
      {
        currentProgress: goal.currentProgress,
        baseline: goal.baseline,
        targetCriteria: goal.targetCriteria,
        updatedAt: goal.updatedAt ?? goal.createdAt ?? null,
      },
      ctx.now,
    );
    const status = deriveGoalStatus(goal.status, measurement, null, ctx.now);
    if (status !== "review_due") return null;
    return {
      id: `goal_review_due:${goal.id}`,
      kind: "goal_review_due",
      learnerId: goal.learnerId,
      learnerName: nameOf(ctx, goal.learnerId),
      subjectId: goal.id,
      subjectType: "therapy_goal",
      dueAt: null,
      observedAt: ctx.now.toISOString(),
      source:
        measurement.kind === "stale"
          ? "therapy_goals measurement older than the stale window"
          : "therapy_goals measurement below the on-track floor",
      labelKey:
        measurement.kind === "stale" ? "tasks.goalMeasurementStale" : "tasks.goalBelowFloor",
      labelParams: {
        goal: goal.goalText ?? "",
        ...(measurement.kind !== "insufficient_evidence" ? { pct: measurement.pct } : {}),
      },
      actions: [createRoleTaskAction({ id: "open_goal", goalId: goal.id, learnerId: goal.learnerId })],
    };
  }, (goal: any) => ({ id: goal.id }));
};

/**
 * Learner ids the caregiver may read shared assignments for. This used to
 * read `learner_teachers` for a CAREGIVER viewer (a mislabel: a caregiver's
 * relationship lives in learner_caregivers / learner_access_grants); the
 * canonical decision covers every care-team relationship the viewer holds,
 * under the assignments/dashboard policy.
 */
async function caregiverLearners(ctx: ProducerContext): Promise<string[]> {
  return accessibleLearners(ctx, CAREGIVER_ASSIGNMENTS_READ);
}

/**
 * An OPEN homework assignment shared today, for a learner the caregiver
 * supports. `status` and `created_at` are both stored facts.
 */
const sharedAssignmentToday: Producer = async (ctx) => {
  const ids = await caregiverLearners(ctx);
  if (ids.length === 0) return { tasks: [] };
  const rows = await ctx.db
    .select({
      id: homeworkAssignments.id,
      learnerId: homeworkAssignments.learnerId,
      subject: homeworkAssignments.subject,
      status: homeworkAssignments.status,
      createdAt: homeworkAssignments.createdAt,
    })
    .from(homeworkAssignments)
    .where(
      and(
        inArray(homeworkAssignments.learnerId, ids),
        taskAfter(ctx, homeworkAssignments.id, homeworkAssignments.createdAt, true),
        // Half-open in the VIEWER's zone: [start, endExclusive). `now` is not
        // the upper bound — an assignment can be created later today.
        gte(homeworkAssignments.createdAt, ctx.day.start),
        lt(homeworkAssignments.createdAt, ctx.day.endExclusive),
        // A finished assignment is not a support action. Filtered in SQL so
        // the row cap below cannot be consumed by completed work and hide
        // the open assignments this task is about.
        notInArray(homeworkAssignments.status, CLOSED_ASSIGNMENT_STATUSES),
      ),
    )
    .orderBy(desc(taskSortTime(homeworkAssignments.createdAt)), desc(homeworkAssignments.id))
    .limit(ctx.pageSize + 1);

  return taskPage(ctx, rows, (row: any) => ({
        id: `shared_assignment_today:${row.id}`,
        kind: "shared_assignment_today" as const,
        learnerId: row.learnerId,
        learnerName: nameOf(ctx, row.learnerId),
        subjectId: row.id,
        subjectType: "homework_assignment",
        dueAt: null,
        observedAt: ctx.now.toISOString(),
        source: "homework_assignments open and created today",
        labelKey: "tasks.sharedAssignmentToday",
        labelParams: { subject: row.subject ?? "" },
        actions: [createRoleTaskAction({ id: "open_assignment", assignmentId: row.id, learnerId: row.learnerId })],
      }), (row: any) => ({ id: row.id, at: new Date(row.createdAt).toISOString() }));
};

function intervenerScope(ctx: ProducerContext, learnerId: typeof learners.id | typeof therapySessions.learnerId | typeof roleTaskRequests.learnerId) {
  return and(
    ctx.learnerId ? eq(learnerId, ctx.learnerId) : undefined,
    sql`public.aivo_intervener_assignment_current(${ctx.viewerUserId}::uuid, ${learnerId})`,
  );
}

function withIntervenerScope<T>(ctx: ProducerContext, query: Parameters<typeof runScoped<T>>[2]): Promise<T> {
  return runScoped(ctx.db, { sub: ctx.viewerUserId, tenantId: ctx.tenantId, role: "INTERVENER" }, query);
}

/** An upcoming therapy session for a learner the viewer supports. */
const upcomingSession: Producer = async (ctx) => {
  const intervener = ctx.role === "intervener";
  const ids = intervener ? [] : await accessibleLearners(ctx, SESSIONS_READ);
  if (!intervener && ids.length === 0) return { tasks: [] };
  const query = (db: ProducerContext["db"]) => db
    .select({
      id: therapySessions.id,
      learnerId: therapySessions.learnerId,
      sessionDate: therapySessions.sessionDate,
    })
    .from(therapySessions)
    .where(and(intervener ? intervenerScope(ctx, therapySessions.learnerId) : inArray(therapySessions.learnerId, ids),
        eq(therapySessions.tenantId, ctx.tenantId),
        taskAfter(ctx, therapySessions.id, therapySessions.sessionDate, false), gt(therapySessions.sessionDate, ctx.now)))
    .orderBy(asc(taskSortTime(therapySessions.sessionDate)), asc(therapySessions.id))
    .limit(ctx.pageSize + 1);
  const rows = intervener ? await withIntervenerScope(ctx, query) : await query(ctx.db);

  return taskPage(ctx, rows, (row: any) => ({
      id: `upcoming_session:${row.id}`,
      kind: "upcoming_session" as const,
      learnerId: row.learnerId,
      learnerName: nameOf(ctx, row.learnerId),
      subjectId: row.id,
      subjectType: "therapy_session",
      dueAt: new Date(row.sessionDate).toISOString(),
      observedAt: ctx.now.toISOString(),
      source: "therapy_sessions.session_date in the future",
      labelKey: "tasks.upcomingSession",
      labelParams: { startsAt: new Date(row.sessionDate).toISOString() },
      actions: intervener ? [] : [createRoleTaskAction({ id: "open_schedule", sessionId: row.id, learnerId: row.learnerId })],
    }), (row: any) => ({ id: row.id, at: new Date(row.sessionDate).toISOString() }));
};

/**
 * R19: the durable request records (role_task_requests) are the producer the
 * contract previously declared missing for observation_requested and
 * iep_input_requested. The feed carries the recipient's REQUESTED rows;
 * dueAt in the past is persisted EXPIRED lazily here so an overdue ask
 * leaves the feed instead of nagging forever, and authoritative completion
 * (routes/task-requests.ts) clears the card.
 */
function taskRequestProducer(kind: "observation_requested" | "iep_input_requested"): Producer {
  return async (ctx) => {
    const intervener = ctx.role === "intervener";
    // Lazy expiry is best-effort; the SELECT also excludes past-due rows,
    // so a failed cleanup does not resurrect an expired request.
    if (!intervener) try {
      await ctx.db
        .update(roleTaskRequests)
        .set({ status: "EXPIRED", updatedAt: ctx.now })
        .where(
          and(
            eq(roleTaskRequests.tenantId, ctx.tenantId),
            ctx.learnerId ? eq(roleTaskRequests.learnerId, ctx.learnerId) : undefined,
            eq(roleTaskRequests.recipientUserId, ctx.viewerUserId),
            eq(roleTaskRequests.kind, kind),
            eq(roleTaskRequests.status, "REQUESTED"),
            isNotNull(roleTaskRequests.dueAt),
            lt(roleTaskRequests.dueAt, ctx.now),
          ),
        );
    } catch {
      // Expiry is hygiene, not the obligation.
    }
    const query = (db: ProducerContext["db"]) => db
      .select()
      .from(roleTaskRequests)
      .where(
        and(
          eq(roleTaskRequests.tenantId, ctx.tenantId),
          intervener ? intervenerScope(ctx, roleTaskRequests.learnerId)
            : ctx.learnerId ? eq(roleTaskRequests.learnerId, ctx.learnerId) : undefined,
          taskAfter(ctx, roleTaskRequests.id, roleTaskRequests.createdAt),
          or(isNull(roleTaskRequests.dueAt), gte(roleTaskRequests.dueAt, ctx.now)),
          eq(roleTaskRequests.recipientUserId, ctx.viewerUserId),
          eq(roleTaskRequests.kind, kind),
          eq(roleTaskRequests.status, "REQUESTED"),
        ),
      )
      .orderBy(asc(taskSortTime(roleTaskRequests.createdAt)), asc(roleTaskRequests.id))
      .limit(ctx.pageSize + 1);
    const allRows = intervener ? await withIntervenerScope(ctx, query) : await query(ctx.db);
    // B12: the card (and its private note) only surfaces while the viewer
    // CURRENTLY holds the receiving authority — a recipient id on the row is
    // routing, not authority. Decided canonically (C01 fix round 4, F3):
    // tombstones, expiry and permission rows apply, a canonical-grant-only or
    // caseload relationship keeps its card, and a lookup failure THROWS so the
    // feed reports the kind `unavailable` instead of "no work".
    const { decideTaskRequestRecipients } = await import("./task-request-eligibility.js");
    const eligibility = intervener ? null : await decideTaskRequestRecipients(
      ctx.db,
      { sub: ctx.viewerUserId, tenantId: ctx.tenantId, role: ctx.role.toUpperCase() },
      allRows.map((r: any) => ({ kind: String(r.kind), learnerId: String(r.learnerId) })),
    );
    if (eligibility && !eligibility.ok) throw new Error(`task request eligibility ${eligibility.reason}`);
    return taskPage(ctx, allRows, (row: any) => (!eligibility || eligibility.eligible(kind, String(row.learnerId))) ? ({
      id: `task-request:${row.id}`,
      kind,
      learnerId: String(row.learnerId),
      learnerName: ctx.learnerNames.get(String(row.learnerId)) ?? null,
      subjectId: String(row.id),
      subjectType: "role_task_request",
      dueAt: row.dueAt ? new Date(row.dueAt).toISOString() : null,
      observedAt: new Date(row.updatedAt ?? row.createdAt).toISOString(),
      source: "role_task_requests",
      labelKey:
        kind === "observation_requested"
          ? "tasks.observationRequested"
          : "tasks.iepInputRequested",
      actions: intervener ? [] : [createRoleTaskAction({ id: kind === "observation_requested" ? "respond_observation" : "provide_iep_input", requestId: String(row.id), learnerId: String(row.learnerId) })],
    }) : null, (row: any) => ({ id: row.id, at: new Date(row.createdAt).toISOString() }));
  };
}

const healthCheckRequested: Producer = async (ctx) => {
  const alert = learnerAdultAlerts;
  const recipient = learnerAdultAlertRecipients;
  const rows = await runScoped(ctx.db, {
    sub: ctx.viewerUserId, tenantId: ctx.tenantId, role: "SCHOOL_NURSE",
  }, (tx) => tx.select({ id: alert.id, learnerId: alert.learnerId, raisedAt: alert.raisedAt })
    .from(recipient)
    .innerJoin(alert, and(eq(alert.id, recipient.alertId), eq(alert.tenantId, recipient.tenantId),
      eq(alert.learnerId, recipient.learnerId)))
    .where(and(
      eq(recipient.tenantId, ctx.tenantId), eq(recipient.userId, ctx.viewerUserId),
      eq(recipient.role, "school_nurse"), eq(alert.context, "school_session"),
      inArray(alert.reason, ["feel_sick", "unresponsive"]),
      ctx.learnerId ? eq(alert.learnerId, ctx.learnerId) : undefined,
      taskAfter(ctx, alert.id, alert.raisedAt, true),
    ))
    .orderBy(desc(taskSortTime(alert.raisedAt)), desc(alert.id)).limit(ctx.pageSize + 1));
  type Alert = { id: string; learnerId: string; raisedAt: Date };
  return taskPage(ctx, rows as Alert[], (row) => ({
    id: `health_check_requested:${row.id}`, kind: "health_check_requested",
    learnerId: row.learnerId, learnerName: null,
    subjectId: row.id, subjectType: "learner_adult_alert", dueAt: null,
    observedAt: row.raisedAt.toISOString(), source: "learner_adult_alert_recipients",
    labelKey: "health_check_requested", actions: [],
  }), (row) => ({ id: row.id, at: row.raisedAt.toISOString() }));
};

const PRODUCERS: Partial<Record<RoleTaskRole, Partial<Record<RoleTaskKind, Producer>>>> = {
  intervener: { upcoming_session: upcomingSession, observation_requested: taskRequestProducer("observation_requested") },
  school_nurse: { health_check_requested: healthCheckRequested },
  teacher: {
    grading_due: gradingDue,
    access_exception: accessException("teacher"),
  },
  therapist: {
    access_exception: accessException("therapist"),
    session_within_hour: sessionWithinHour,
    session_note_due: sessionNoteDue,
    goal_review_due: goalReviewDue,
    iep_input_requested: taskRequestProducer("iep_input_requested"),
  },
  caregiver: {
    shared_assignment_today: sharedAssignmentToday,
    upcoming_session: upcomingSession,
    observation_requested: taskRequestProducer("observation_requested"),
  },
};

/** Sanitize a producer failure for a coverage reason an operator will read. */
function failureReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[redacted]").slice(0, 200);
}

export interface BuildFeedInput {
  db: any;
  role: RoleTaskRole;
  viewerUserId: string;
  tenantId: string;
  now?: Date;
  learnerId?: string;
  kind?: RoleTaskKind;
  limit?: number;
  cursor?: string;
  /**
   * The viewer's civil day. The caller resolves it (from the viewer's stored
   * timezone, then a validated request hint), because only the route can see
   * the request. Omitted, it falls back to the UTC day — never the SERVER's
   * local zone, which is an accident of deployment.
   */
  day?: DayRange;
}

/**
 * Build the caller's task feed.
 *
 * Each producer runs independently: one failing yields `unavailable` for its
 * kind and leaves the others intact, so a partial outage degrades honestly
 * instead of rendering an empty, reassuring home.
 */
export async function buildRoleTaskFeed(input: BuildFeedInput): Promise<RoleTaskFeed> {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(input.tenantId) || !uuid.test(input.viewerUserId)) throw new RoleTaskInputError("task_principal_forbidden", 403);
  const now = input.now ?? new Date();
  const supported = KINDS_BY_ROLE[input.role];
  if (input.kind && !supported.includes(input.kind)) throw new RoleTaskInputError("task_kind_not_supported");
  if (input.cursor && !input.kind) throw new RoleTaskInputError("task_cursor_requires_kind");
  const pageSize = input.limit ?? 50;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 200) throw new RoleTaskInputError("invalid_task_limit");
  const day = input.day ?? dayRangeInZone(now, "UTC", "fallback_utc");
  // A civil-day filter is part of the cursor identity, so midnight or a
  // timezone change restarts that kind rather than continuing a different set.
  const cursorScopeFor = (kind: RoleTaskKind) => taskCursorScope({ ...input,
    daySignature: kind === "shared_assignment_today" ? JSON.stringify([day.timeZone, day.start.toISOString(), day.endExclusive.toISOString()]) : undefined,
  });
  const after = input.cursor ? decodeTaskCursor(input.cursor, cursorScopeFor(input.kind!), input.kind).after : undefined;
  if (after && input.kind !== "access_exception" && input.kind !== "goal_review_due" && !after.at) throw new RoleTaskInputError("invalid_task_cursor");
  if (input.learnerId && input.role !== "school_nurse" && input.role !== "intervener") {
    const policies = input.role === "caregiver"
      ? [CAREGIVER_ASSIGNMENTS_READ, SESSIONS_READ, OBSERVATION_REQUEST_RECEIVE]
      : input.role === "therapist"
        ? [THERAPY_SESSIONS_READ, THERAPY_GOALS_READ, IEP_INPUT_REQUEST_RECEIVE]
        : [LEARNER_DETAIL_READ, GRADEBOOK_READ];
    let allowed = false;
    let unavailable = false;
    for (const policy of policies) {
      const decision = await authorizeLearnerRead(input.db, { sub: input.viewerUserId, tenantId: input.tenantId, role: input.role.toUpperCase() }, input.learnerId, policy);
      if (decision.allow) { allowed = true; break; }
      unavailable ||= decision.reason === "authorization_unavailable";
    }
    if (!allowed) throw new RoleTaskInputError(unavailable ? "authorization_unavailable" : "task_scope_forbidden", unavailable ? 503 : 403);
  }
  const kinds = input.kind ? [input.kind] : supported;
  const producers = PRODUCERS[input.role] ?? {};
  const ctx: ProducerContext = {
    db: input.db, role: input.role, viewerUserId: input.viewerUserId,
    tenantId: input.tenantId, now,
    day,
    learnerNames: new Map(), learnerId: input.learnerId, pageSize, after,
  };
  const tasks: RoleTask[] = [];
  const coverage: RoleTaskCoverage[] = [];
  for (const kind of kinds) {
    if (NO_PRODUCER[kind]) {
      coverage.push({ kind, verdict: "no_producer", reason: NO_PRODUCER[kind] });
      continue;
    }
    const producer = producers[kind];
    if (!producer) {
      coverage.push({ kind, verdict: "no_producer", reason: `no producer is wired for ${kind} in this role` });
      continue;
    }
    try {
      const result = await producer(ctx);
      tasks.push(...result.tasks);
      coverage.push({
        kind, verdict: "available", complete: !result.next,
        returnedCount: result.tasks.length,
        totalCount: !result.next && !after ? result.tasks.length : null,
        nextCursor: result.next ? encodeTaskCursor(cursorScopeFor(kind), kind, result.next) : null,
      });
    } catch (err) {
      coverage.push({ kind, verdict: "unavailable", reason: failureReason(err) });
    }
  }
  // Resolve only names belonging to currently authorized emitted tasks, never
  // a tenant-wide name cache. An ended grant is a minimal access notice only.
  const ids = [...new Set(tasks.filter((t) => t.kind !== "access_exception" && t.learnerId).map((t) => t.learnerId!))];
  if (ids.length) {
    try {
      const rows = await runScoped(input.db, { sub: input.viewerUserId, tenantId: input.tenantId, role: input.role.toUpperCase() }, (tx) => tx
        .select({ id: learners.id, name: learners.name }).from(learners)
        .where(and(eq(learners.tenantId, input.tenantId), inArray(learners.id, ids))));
      const names = new Map<string, string>(rows.map((r: any) => [r.id, (r.name ?? "").replace(/\s*\([^)]*\)\s*$/, "").trim()]));
      for (const task of tasks) if (task.kind !== "access_exception" && task.learnerId) task.learnerName = names.get(task.learnerId) || null;
    } catch { /* A name failure never turns an obligation into an empty feed. */ }
  }
  return {
    role: input.role, viewerUserId: input.viewerUserId,
    generatedAt: now.toISOString(), tasks, coverage,
    contractVersion: "role-tasks/2", scope: { learnerId: input.learnerId ?? null },
    pagination: { consistency: "live-keyset", pageSize },
  };
}
