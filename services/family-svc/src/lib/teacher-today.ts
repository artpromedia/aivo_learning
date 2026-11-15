/**
 * Redesign B3 — the teacher/therapist "today" queue
 * (GET /api/family/teacher/today).
 *
 * The teacher home shows ONE primary action. This module chooses it on the
 * server, from stored facts only, ranked most-urgent first:
 *
 *   tier 0  iep_task        overdue: sped_tasks assigned to the viewer, open
 *                           or in progress, due_at < now
 *   tier 1  review          waiting longer than REVIEW_SLA_HOURS
 *   tier 2  session         a therapy session starting within 60 minutes
 *   tier 3  everything else open IEP tasks not yet due (or undated), reviews
 *                           inside the SLA, lesson assignments due within
 *                           the next 24 hours
 *
 * Inside a tier: overdue IEP tasks most-overdue first; reviews oldest first;
 * sessions soonest first; tier 3 by its time (due time, else wait start),
 * earliest first. Ties break on kind then id, so the order is stable.
 *
 * Honesty rules (the same as the role-task feed, lib/role-tasks.ts):
 *   - No review deadline is stored anywhere, so a review's `dueAt` is null.
 *     REVIEW_SLA_HOURS is a RANKING threshold this route declares in its
 *     response (`ranking`), not a deadline it invents.
 *   - Scope is the CANONICAL care-team decision (listCareTeamLearnerIds),
 *     tombstone-aware, so revoked/suspended/expired access feeds nothing.
 *   - A producer that fails makes the WHOLE read fail (the route answers
 *     503): a queue missing its most urgent source would choose the wrong
 *     primary action and present it as the right one.
 *   - Kinds with no source for a role are listed in `coverage` as
 *     `no_producer`, never silently treated as "nothing to do".
 */
import { and, asc, eq, gte, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import {
  domainItemResponses,
  domainResponseReviews,
  learners,
  quizSubmissions,
  spedTasks,
  teacherLessonAssignments,
  teacherQuizzes,
  therapySessions,
} from "@aivo/db";
import { runScoped } from "../auth.js";
import {
  GRADEBOOK_READ,
  IEP_GOALS_READ,
  PROGRESS_READ,
  THERAPY_SESSIONS_READ,
  listCareTeamLearnerIds,
  type LearnerReadPolicy,
} from "./learner-read-access.js";

export const TODAY_KINDS = ["review", "session", "iep_task", "assignment_due"] as const;
export type TodayKind = (typeof TODAY_KINDS)[number];
export type TodayRole = "teacher" | "therapist";

/** Reviews waiting longer than this outrank sessions (ranking rule, not a deadline). */
export const REVIEW_SLA_HOURS = 48;
export const SESSION_SOON_MINUTES = 60;
export const ASSIGNMENT_DUE_WINDOW_HOURS = 24;
/** Rows read per source; each source is read most-urgent first. */
export const SOURCE_LIMIT = 50;
export const TODAY_DEFAULT_LIMIT = 20;
export const TODAY_MAX_LIMIT = 50;

export type TodayReasonKey =
  | "iep_task_overdue"
  | "review_past_sla"
  | "session_starting_soon"
  | "iep_task_open"
  | "review_waiting"
  | "assignment_due_soon";

export interface TodayItem {
  kind: TodayKind;
  id: string;
  learnerId?: string;
  title: { key: string; params: Record<string, string | number | null> };
  dueAt: string | null;
  reasonKey: TodayReasonKey;
  /** `route` is an apps/web route pattern; params not consumed by a [segment] are query parameters. */
  target: { route: string; params: Record<string, string> };
  /** 0 = most urgent tier (see module doc). */
  tier: 0 | 1 | 2 | 3;
}

export interface TodayCoverage {
  kind: TodayKind;
  verdict: "available" | "no_producer";
  reason?: string;
}

export interface TodayQueue {
  items: TodayItem[];
  readAt: string;
  role: TodayRole;
  coverage: TodayCoverage[];
  /** True when more ranked items existed than `limit` returned. */
  truncated: boolean;
  ranking: {
    /** Tiers most-urgent first; inside the last tier items order by time, not by reason. */
    tiers: TodayReasonKey[][];
    reviewSlaHours: number;
    sessionSoonMinutes: number;
    assignmentDueWindowHours: number;
  };
}

/** Thrown when a source cannot be read; the route answers 503. */
export class TodayUnavailableError extends Error {
  constructor(readonly source: TodayKind, cause: unknown) {
    super(`today source ${source} unavailable`);
    this.name = "TodayUnavailableError";
    (this as { cause?: unknown }).cause = cause;
  }
}

interface Ctx {
  db: any;
  role: TodayRole;
  viewerUserId: string;
  tenantId: string;
  now: Date;
}

interface Candidate extends TodayItem {
  /** Ordering key inside the tier (ms). */
  sortAt: number;
}

type Producer = (ctx: Ctx) => Promise<Candidate[]>;

const HOUR_MS = 3_600_000;
const iso = (v: Date | string) => (v instanceof Date ? v : new Date(v)).toISOString();

async function scopedLearners(ctx: Ctx, policy: LearnerReadPolicy): Promise<string[]> {
  const access = await listCareTeamLearnerIds(
    ctx.db,
    { sub: ctx.viewerUserId, tenantId: ctx.tenantId, role: ctx.role === "teacher" ? "TEACHER" : "THERAPIST" },
    policy,
  );
  if (!access.ok) throw new Error(access.reason);
  return access.learnerIds;
}

// ── Producers ─────────────────────────────────────────────────────────────

/** IEP process tasks assigned to the viewer (sped_tasks). */
const iepTasks: Producer = async (ctx) => {
  const ids = await scopedLearners(ctx, IEP_GOALS_READ);
  const rows = await ctx.db
    .select({
      id: spedTasks.id,
      learnerId: spedTasks.learnerId,
      title: spedTasks.title,
      kind: spedTasks.kind,
      dueAt: spedTasks.dueAt,
      createdAt: spedTasks.createdAt,
    })
    .from(spedTasks)
    .where(
      and(
        eq(spedTasks.tenantId, ctx.tenantId),
        eq(spedTasks.assigneeId, ctx.viewerUserId),
        inArray(spedTasks.state, ["open", "in_progress"]),
        // A task about a learner the viewer can no longer read never surfaces.
        ids.length ? or(isNull(spedTasks.learnerId), inArray(spedTasks.learnerId, ids)) : isNull(spedTasks.learnerId),
      ),
    )
    .orderBy(sql`${spedTasks.dueAt} ASC NULLS LAST`, asc(spedTasks.id))
    .limit(SOURCE_LIMIT);
  return rows.map((r: any): Candidate => {
    const due = r.dueAt ? new Date(r.dueAt) : null;
    const overdue = due !== null && due.getTime() < ctx.now.getTime();
    const target: TodayItem["target"] = r.learnerId
      ? { route: "/learners/[learnerId]/iep", params: { learnerId: String(r.learnerId) } }
      : ctx.role === "teacher"
        ? { route: "/teacher/iep", params: {} }
        : { route: "/therapist/caseload", params: {} };
    return {
      kind: "iep_task",
      id: String(r.id),
      ...(r.learnerId ? { learnerId: String(r.learnerId) } : {}),
      title: { key: "today.iepTask", params: { title: r.title ?? "", taskKind: r.kind ?? "", learnerName: null } },
      dueAt: due ? due.toISOString() : null,
      reasonKey: overdue ? "iep_task_overdue" : "iep_task_open",
      target,
      tier: overdue ? 0 : 3,
      // Undated open tasks rank after every dated one in tier 3.
      sortAt: due ? due.getTime() : Number.MAX_SAFE_INTEGER,
    };
  });
};

function reviewTier(ctx: Ctx, waitingSince: Date): { tier: 1 | 3; reasonKey: TodayReasonKey } {
  return ctx.now.getTime() - waitingSince.getTime() > REVIEW_SLA_HOURS * HOUR_MS
    ? { tier: 1, reasonKey: "review_past_sla" }
    : { tier: 3, reasonKey: "review_waiting" };
}

/**
 * Teacher reviews: ungraded submissions on the teacher's OWN quizzes
 * (the role-task feed's grading_due rule) plus pending adult reviews of
 * domain-item responses for learners in scope. As in that rule, the tenant
 * term is on the quiz: a submission is stored under the learner's tenant,
 * which is not the teacher's for a learner linked across tenants.
 */
const teacherReviews: Producer = async (ctx) => {
  const gradebookIds = await scopedLearners(ctx, GRADEBOOK_READ);
  const progressIds = await scopedLearners(ctx, PROGRESS_READ);
  const out: Candidate[] = [];
  if (gradebookIds.length) {
    const rows = await ctx.db
      .select({
        submissionId: quizSubmissions.id,
        quizId: quizSubmissions.quizId,
        learnerId: quizSubmissions.learnerId,
        quizTitle: teacherQuizzes.title,
        submittedAt: quizSubmissions.submittedAt,
      })
      .from(quizSubmissions)
      .innerJoin(teacherQuizzes, eq(teacherQuizzes.id, quizSubmissions.quizId))
      .where(
        and(
          eq(teacherQuizzes.teacherUserId, ctx.viewerUserId),
          eq(teacherQuizzes.tenantId, ctx.tenantId),
          inArray(quizSubmissions.learnerId, gradebookIds),
          isNotNull(quizSubmissions.submittedAt),
          isNull(quizSubmissions.gradedAt),
        ),
      )
      .orderBy(asc(quizSubmissions.submittedAt), asc(quizSubmissions.id))
      .limit(SOURCE_LIMIT);
    for (const r of rows) {
      const since = new Date(r.submittedAt);
      const { tier, reasonKey } = reviewTier(ctx, since);
      out.push({
        kind: "review",
        id: `quiz_submission:${r.submissionId}`,
        learnerId: String(r.learnerId),
        title: { key: "today.review.quizSubmission", params: { quiz: r.quizTitle ?? "", learnerName: null, waitingSince: since.toISOString() } },
        dueAt: null,
        reasonKey,
        target: {
          route: "/teacher/quizzes/[id]/submissions/[submissionId]",
          params: { id: String(r.quizId), submissionId: String(r.submissionId) },
        },
        tier,
        sortAt: since.getTime(),
      });
    }
  }
  if (progressIds.length) {
    const rows = await ctx.db
      .select({
        reviewId: domainResponseReviews.id,
        learnerId: domainItemResponses.learnerId,
        createdAt: domainResponseReviews.createdAt,
      })
      .from(domainResponseReviews)
      .innerJoin(domainItemResponses, eq(domainResponseReviews.responseId, domainItemResponses.id))
      .where(
        and(
          eq(domainItemResponses.tenantId, ctx.tenantId),
          inArray(domainItemResponses.learnerId, progressIds),
          eq(domainResponseReviews.status, "pending"),
        ),
      )
      .orderBy(asc(domainResponseReviews.createdAt), asc(domainResponseReviews.id))
      .limit(SOURCE_LIMIT);
    for (const r of rows) {
      const since = new Date(r.createdAt);
      const { tier, reasonKey } = reviewTier(ctx, since);
      out.push({
        kind: "review",
        id: `domain_review:${r.reviewId}`,
        learnerId: String(r.learnerId),
        title: { key: "today.review.domainResponse", params: { learnerName: null, waitingSince: since.toISOString() } },
        dueAt: null,
        reasonKey,
        target: { route: "/teacher/review-queue", params: { learner: String(r.learnerId) } },
        tier,
        sortAt: since.getTime(),
      });
    }
  }
  return out;
};

/** A therapy session on the caseload starting within the next 60 minutes. */
const sessionsSoon: Producer = async (ctx) => {
  const ids = await scopedLearners(ctx, THERAPY_SESSIONS_READ);
  if (!ids.length) return [];
  const soon = new Date(ctx.now.getTime() + SESSION_SOON_MINUTES * 60_000);
  const rows = await ctx.db
    .select({ id: therapySessions.id, learnerId: therapySessions.learnerId, sessionDate: therapySessions.sessionDate })
    .from(therapySessions)
    .where(
      and(
        eq(therapySessions.tenantId, ctx.tenantId),
        inArray(therapySessions.learnerId, ids),
        gte(therapySessions.sessionDate, ctx.now),
        lt(therapySessions.sessionDate, soon),
      ),
    )
    .orderBy(asc(therapySessions.sessionDate), asc(therapySessions.id))
    .limit(SOURCE_LIMIT);
  return rows.map((r: any): Candidate => {
    const at = new Date(r.sessionDate);
    return {
      kind: "session",
      id: String(r.id),
      learnerId: String(r.learnerId),
      title: { key: "today.session", params: { learnerName: null, startsAt: at.toISOString() } },
      dueAt: at.toISOString(),
      reasonKey: "session_starting_soon",
      target: { route: "/therapist/sessions", params: { learner: String(r.learnerId), session: String(r.id) } },
      tier: 2,
      sortAt: at.getTime(),
    };
  });
};

/** The teacher's own active lesson assignments due within the next 24 hours. */
const assignmentsDue: Producer = async (ctx) => {
  const until = new Date(ctx.now.getTime() + ASSIGNMENT_DUE_WINDOW_HOURS * HOUR_MS);
  const rows = await ctx.db
    .select({
      id: teacherLessonAssignments.id,
      title: teacherLessonAssignments.title,
      subject: teacherLessonAssignments.subject,
      dueAt: teacherLessonAssignments.dueAt,
    })
    .from(teacherLessonAssignments)
    .where(
      and(
        eq(teacherLessonAssignments.tenantId, ctx.tenantId),
        eq(teacherLessonAssignments.teacherId, ctx.viewerUserId),
        eq(teacherLessonAssignments.status, "active"),
        isNull(teacherLessonAssignments.withdrawnAt),
        gte(teacherLessonAssignments.dueAt, ctx.now),
        lt(teacherLessonAssignments.dueAt, until),
      ),
    )
    .orderBy(asc(teacherLessonAssignments.dueAt), asc(teacherLessonAssignments.id))
    .limit(SOURCE_LIMIT);
  return rows.map((r: any): Candidate => {
    const due = new Date(r.dueAt);
    return {
      kind: "assignment_due",
      id: String(r.id),
      title: { key: "today.assignmentDue", params: { title: r.title ?? "", subject: r.subject ?? "" } },
      dueAt: due.toISOString(),
      reasonKey: "assignment_due_soon",
      target: { route: "/teacher/assignments", params: { assignment: String(r.id) } },
      tier: 3,
      sortAt: due.getTime(),
    };
  });
};

const PRODUCERS: Record<TodayRole, Partial<Record<TodayKind, Producer>>> = {
  teacher: { iep_task: iepTasks, review: teacherReviews, assignment_due: assignmentsDue },
  therapist: { iep_task: iepTasks, session: sessionsSoon },
};

const NO_PRODUCER_REASON: Record<TodayRole, Partial<Record<TodayKind, string>>> = {
  teacher: {
    session: "no class-schedule source carries start times, so 'starting soon' cannot be derived for a teacher",
  },
  therapist: {
    review: "no therapist review queue exists on web; adult domain reviews route to /teacher/review-queue",
    assignment_due: "lesson assignments are authored by teachers; therapists own none",
  },
};

const TIERS: TodayReasonKey[][] = [
  ["iep_task_overdue"],
  ["review_past_sla"],
  ["session_starting_soon"],
  ["iep_task_open", "review_waiting", "assignment_due_soon"],
];

const KIND_ORDER: Record<TodayKind, number> = { iep_task: 0, review: 1, session: 2, assignment_due: 3 };

/** Rank: tier, then in-tier time (overdue IEP: most overdue = earliest due), then kind, then id. */
export function rankTodayItems<T extends Candidate>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      a.tier - b.tier ||
      a.sortAt - b.sortAt ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export async function buildTodayQueue(input: {
  db: any;
  role: TodayRole;
  viewerUserId: string;
  tenantId: string;
  now?: Date;
  limit?: number;
}): Promise<TodayQueue> {
  const now = input.now ?? new Date();
  const limit = input.limit ?? TODAY_DEFAULT_LIMIT;
  const ctx: Ctx = { db: input.db, role: input.role, viewerUserId: input.viewerUserId, tenantId: input.tenantId, now };

  const coverage: TodayCoverage[] = [];
  const candidates: Candidate[] = [];
  for (const kind of TODAY_KINDS) {
    const producer = PRODUCERS[input.role][kind];
    if (!producer) {
      coverage.push({ kind, verdict: "no_producer", reason: NO_PRODUCER_REASON[input.role][kind] });
      continue;
    }
    try {
      candidates.push(...(await producer(ctx)));
    } catch (err) {
      throw new TodayUnavailableError(kind, err);
    }
    coverage.push({ kind, verdict: "available" });
  }

  const ranked = rankTodayItems(candidates);
  const page = ranked.slice(0, limit);

  // Learner display names for the returned page only — never an id. A name
  // lookup failure leaves names null; it never empties the queue.
  const ids = [...new Set(page.map((i) => i.learnerId).filter((v): v is string => Boolean(v)))];
  if (ids.length) {
    try {
      const rows = await runScoped(
        input.db,
        { sub: input.viewerUserId, tenantId: input.tenantId, role: input.role.toUpperCase() },
        (tx: any) =>
          tx
            .select({ id: learners.id, name: learners.name })
            .from(learners)
            .where(and(eq(learners.tenantId, input.tenantId), inArray(learners.id, ids))),
      );
      const names = new Map<string, string>(
        (rows as Array<{ id: string; name: string | null }>).map((r) => [
          r.id,
          (r.name ?? "").replace(/\s*\([^)]*\)\s*$/, "").trim(),
        ]),
      );
      for (const item of page) {
        if (item.learnerId && "learnerName" in item.title.params) {
          item.title.params.learnerName = names.get(item.learnerId) || null;
        }
      }
    } catch {
      /* names stay null */
    }
  }

  return {
    items: page.map(({ sortAt: _sortAt, ...item }) => item),
    readAt: now.toISOString(),
    role: input.role,
    coverage,
    truncated: ranked.length > page.length,
    ranking: {
      tiers: TIERS,
      reviewSlaHours: REVIEW_SLA_HOURS,
      sessionSoonMinutes: SESSION_SOON_MINUTES,
      assignmentDueWindowHours: ASSIGNMENT_DUE_WINDOW_HOURS,
    },
  };
}
