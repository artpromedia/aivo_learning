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
 * Three kinds have NO producer anywhere in the platform; they are declared
 * `no_producer` (see NO_PRODUCER in @aivo/role-tasks) rather than sent as
 * `false`.
 */
import { and, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, notInArray, or, sql } from "drizzle-orm";
import {
  homeworkAssignments,
  homeworkStatusEnum,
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
  CAREGIVER_ASSIGNMENTS_READ,
  THERAPY_SESSIONS_READ,
  listCareTeamLearnerIds,
} from "./learner-read-access.js";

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
}

interface ProducerResult {
  tasks: RoleTask[];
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
 */
const gradingDue: Producer = async (ctx) => {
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
        eq(quizSubmissions.tenantId, ctx.tenantId),
        isNotNull(quizSubmissions.submittedAt),
        isNull(quizSubmissions.gradedAt),
      ),
    )
    .orderBy(quizSubmissions.submittedAt)
    .limit(200);

  return {
    tasks: rows.map((row: any) => ({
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
      actions: [
        {
          id: "open_submission",
          // The EXACT submission, not the grading landing page.
          href: `/teacher/quizzes/${encodeURIComponent(row.quizId)}/submissions/${encodeURIComponent(row.submissionId)}`,
          native: {
            screen: "TeacherQuizSubmission",
            params: { quizId: row.quizId, submissionId: row.submissionId },
          },
          primary: true,
        },
      ],
    })),
  };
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
          or(isNotNull((table as any).suspendedAt), isNotNull((table as any).revokedAt)),
        ),
      )
      .limit(100);

    return {
      tasks: rows.map((row: any) => {
        const revoked = Boolean(row.revokedAt);
        return {
          id: `access_exception:${row.id}`,
          kind: "access_exception" as const,
          learnerId: row.learnerId,
          learnerName: nameOf(ctx, row.learnerId),
          subjectId: row.id,
          subjectType: role === "teacher" ? "learner_teacher" : "learner_therapist",
          dueAt: null,
          observedAt: ctx.now.toISOString(),
          source: revoked ? `${role}_link.revoked_at` : `${role}_link.suspended_at`,
          labelKey: revoked ? "tasks.accessRevoked" : "tasks.accessSuspended",
          labelParams: {
            at: new Date(row.revokedAt ?? row.suspendedAt).toISOString(),
          },
          actions: [
            {
              id: "open_access",
              href: `/${role}/access`,
              native: { screen: role === "teacher" ? "TeacherAccess" : "TherapistAccess" },
              primary: true,
            },
          ],
        };
      }),
    };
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
  return access.learnerIds;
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
        gte(therapySessions.sessionDate, ctx.now),
        lt(therapySessions.sessionDate, soon),
      ),
    )
    .orderBy(therapySessions.sessionDate)
    .limit(50);

  return {
    tasks: rows.map((row: any) => ({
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
      actions: [
        {
          id: "open_session",
          href: `/therapist/sessions?session=${encodeURIComponent(row.id)}`,
          native: { screen: "TherapistSessions", params: { sessionId: row.id } },
          primary: true,
        },
      ],
    })),
  };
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
    .orderBy(desc(therapySessions.sessionDate))
    .limit(100);

  return {
    tasks: rows.map((row: any) => ({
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
      actions: [
        {
          id: "write_note",
          // Opens the composer ON that session.
          href: `/therapist/notes?session=${encodeURIComponent(row.id)}`,
          native: { screen: "TherapistNotes", params: { sessionId: row.id } },
          primary: true,
        },
      ],
    })),
  };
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
  const ids = await therapistCaseload(ctx);
  if (ids.length === 0) return { tasks: [] };
  const rows = await ctx.db
    .select()
    .from(therapyGoals)
    .where(
      and(
        inArray(therapyGoals.learnerId, ids),
        sql`coalesce(${therapyGoals.status}, '') <> 'completed'`,
      ),
    )
    .limit(300);

  const tasks: RoleTask[] = [];
  for (const goal of rows) {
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
    if (status !== "review_due") continue;
    tasks.push({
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
      actions: [
        {
          id: "open_goal",
          href: `/therapist/goals?learner=${encodeURIComponent(goal.learnerId)}&goal=${encodeURIComponent(goal.id)}`,
          native: {
            screen: "TherapistGoals",
            params: { learnerId: goal.learnerId, goalId: goal.id },
          },
          primary: true,
        },
      ],
    });
  }
  return { tasks };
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
    .orderBy(desc(homeworkAssignments.createdAt))
    .limit(50);

  return {
    tasks: rows
      .map((row: any) => ({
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
        actions: [
          {
            id: "open_assignment",
            href: `/caregiver/assignments/${encodeURIComponent(row.id)}`,
            native: { screen: "CaregiverAssignments", params: { assignmentId: row.id } },
            primary: true,
          },
        ],
      })),
  };
};

/** An upcoming therapy session for a learner the caregiver supports. */
const upcomingSession: Producer = async (ctx) => {
  const ids = await caregiverLearners(ctx);
  if (ids.length === 0) return { tasks: [] };
  const rows = await ctx.db
    .select({
      id: therapySessions.id,
      learnerId: therapySessions.learnerId,
      sessionDate: therapySessions.sessionDate,
    })
    .from(therapySessions)
    .where(and(inArray(therapySessions.learnerId, ids), gt(therapySessions.sessionDate, ctx.now)))
    .orderBy(therapySessions.sessionDate)
    .limit(20);

  return {
    tasks: rows.map((row: any) => ({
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
      actions: [
        {
          id: "open_schedule",
          href: `/caregiver/schedule?session=${encodeURIComponent(row.id)}`,
          native: { screen: "CaregiverSchedule", params: { sessionId: row.id } },
          primary: true,
        },
      ],
    })),
  };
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
    // Lazy expiry — best-effort: a failed sweep must not fail the read
    // (rows past due would simply still show until the next sweep).
    try {
      await ctx.db
        .update(roleTaskRequests)
        .set({ status: "EXPIRED", updatedAt: ctx.now })
        .where(
          and(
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
    const allRows = await ctx.db
      .select()
      .from(roleTaskRequests)
      .where(
        and(
          eq(roleTaskRequests.tenantId, ctx.tenantId),
          eq(roleTaskRequests.recipientUserId, ctx.viewerUserId),
          eq(roleTaskRequests.kind, kind),
          eq(roleTaskRequests.status, "REQUESTED"),
        ),
      )
      .orderBy(roleTaskRequests.createdAt)
      .limit(100);
    // B12: the card (and its private note) only surfaces while the viewer
    // CURRENTLY holds the receiving authority — a recipient id on the row is
    // routing, not authority. Decided canonically (C01 fix round 4, F3):
    // tombstones, expiry and permission rows apply, a canonical-grant-only or
    // caseload relationship keeps its card, and a lookup failure THROWS so the
    // feed reports the kind `unavailable` instead of "no work".
    const { decideTaskRequestRecipients } = await import("./task-request-eligibility.js");
    const eligibility = await decideTaskRequestRecipients(
      ctx.db,
      { sub: ctx.viewerUserId, tenantId: ctx.tenantId, role: ctx.role.toUpperCase() },
      allRows.map((r: any) => ({ kind: String(r.kind), learnerId: String(r.learnerId) })),
    );
    if (!eligibility.ok) throw new Error(`task request eligibility ${eligibility.reason}`);
    const rows = allRows.filter((row: any) => eligibility.eligible(kind, String(row.learnerId)));
    const tasks: RoleTask[] = rows.map((row: any) => ({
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
      actions: [
        kind === "observation_requested"
          ? {
              id: "respond_observation",
              // The EXACT request, not a role landing page.
              href: `/caregiver/observations/respond/${encodeURIComponent(String(row.id))}`,
              native: { screen: "CaregiverObservationRespond", params: { requestId: String(row.id) } },
              primary: true,
            }
          : {
              id: "provide_iep_input",
              href: `/therapist/iep-input/${encodeURIComponent(String(row.id))}`,
              native: { screen: "TherapistIepInput", params: { requestId: String(row.id) } },
              primary: true,
            },
      ],
    }));
    return { tasks };
  };
}

const PRODUCERS: Partial<Record<RoleTaskRole, Partial<Record<RoleTaskKind, Producer>>>> = {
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
  const now = input.now ?? new Date();
  const kinds = KINDS_BY_ROLE[input.role];
  const producers = PRODUCERS[input.role] ?? {};

  // Resolve learner names once, so a task can name the learner without each
  // producer re-querying.
  const learnerNames = new Map<string, string>();
  try {
    const rows = await input.db
      .select({ id: learners.id, name: learners.name })
      .from(learners)
      .where(eq(learners.tenantId, input.tenantId))
      .limit(2000);
    for (const row of rows) {
      learnerNames.set(row.id, (row.name ?? "").replace(/\s*\([^)]*\)\s*$/, "").trim());
    }
  } catch {
    // A name is presentation, not the obligation; a task still stands
    // without it, so this failure does not make a kind unavailable.
  }

  const ctx: ProducerContext = {
    db: input.db,
    role: input.role,
    viewerUserId: input.viewerUserId,
    tenantId: input.tenantId,
    now,
    day: input.day ?? dayRangeInZone(now, "UTC", "fallback_utc"),
    learnerNames,
  };

  const tasks: RoleTask[] = [];
  const coverage: RoleTaskCoverage[] = [];

  for (const kind of kinds) {
    // Declared gaps stay declared. This is the honest replacement for the
    // hardcoded `false` each home used to pass.
    if (NO_PRODUCER[kind]) {
      coverage.push({ kind, verdict: "no_producer", reason: NO_PRODUCER[kind] });
      continue;
    }
    const producer = producers[kind];
    if (!producer) {
      coverage.push({
        kind,
        verdict: "no_producer",
        reason: `no producer is wired for ${kind} in this role`,
      });
      continue;
    }
    try {
      const result = await producer(ctx);
      tasks.push(...result.tasks);
      coverage.push({ kind, verdict: "available" });
    } catch (err) {
      // NOT an empty list: a failed read must never render "all caught up".
      coverage.push({ kind, verdict: "unavailable", reason: failureReason(err) });
    }
  }

  return {
    role: input.role,
    viewerUserId: input.viewerUserId,
    generatedAt: now.toISOString(),
    tasks,
    coverage,
  };
}
