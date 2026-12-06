/**
 * The shared role task-feed contract (GL-F08).
 *
 * THE DEFECT THIS EXISTS FOR
 *
 * The teacher, therapist and caregiver home screens each have a working
 * priority-card resolver, and each was fed FIXED FALSE/ZERO inputs because
 * no producer existed behind them:
 *
 *   teacher    reviewQueueCount / classStartingSoon — web passed
 *              undefined/false, mobile passed 0/false;
 *   therapist  accessException, sessionWithinHour, goalAtReviewThreshold and
 *              iepInputRequested were hardcoded `false`;
 *   caregiver  observationRequested was hardcoded `false`.
 *
 * So a rung could never be reached, and — worse — a home that could not READ
 * its tasks was indistinguishable from a home with no tasks: a network
 * failure rendered "all caught up".
 *
 * THE CONTRACT
 *
 * A task carries a stable id, its authorized scope, where it came from and
 * when that was true, a due time, and the EXACT destination to open. No
 * client derives an obligation from a list.
 *
 * `coverage` is the part that makes the feed honest. Every task kind the
 * role's resolver can consume appears in it with one of three verdicts:
 *
 *   available    the producer ran; `tasks` holds every task of that kind, and
 *                an empty list genuinely means no work.
 *   unavailable  the producer FAILED this read. The client must not render
 *                "all caught up" for that kind.
 *   no_producer  nothing in the platform produces this kind yet. Stated
 *                openly rather than sent as `false`, so a resolver receives
 *                `undefined` and a UI can stay silent instead of asserting
 *                there is nothing to do.
 */

/**
 * `intervener` (a deaf-blind learner's one-to-one intervener) and
 * `school_nurse` (DV17) carry only the kinds they act on: least privilege.
 */
export type RoleTaskRole = "teacher" | "therapist" | "caregiver" | "intervener" | "school_nurse";

/**
 * Task kinds. Each maps onto an input its role's priority resolver already
 * accepts (apps/web/src/components/home/contract.ts).
 */
export type RoleTaskKind =
  /** A learner submission that is waiting to be graded. */
  | "grading_due"
  /** A care-team grant of the viewer's own that is suspended or revoked. */
  | "access_exception"
  /** A therapy session starting within the next hour. */
  | "session_within_hour"
  /** A held therapy session whose note of record has not been filed. */
  | "session_note_due"
  /** A therapy goal whose measurement is stale or below its on-track floor. */
  | "goal_review_due"
  /** An open homework assignment shared today. */
  | "shared_assignment_today"
  /** A therapy session coming up (any time in the future). */
  | "upcoming_session"
  /** A class starting soon. NO PRODUCER: no schedule source carries times. */
  | "class_starting_soon"
  /** A durable caregiver observation request from a professional. */
  | "observation_requested"
  /** A durable IEP-input request addressed to this practitioner. */
  | "iep_input_requested"
  /** A learner's feel_sick or unresponsive alert sent to this school nurse (D7). */
  | "health_check_requested";

export type RoleTaskCoverageVerdict = "available" | "unavailable" | "no_producer";

export interface RoleTaskCoverage {
  kind: RoleTaskKind;
  verdict: RoleTaskCoverageVerdict;
  /**
   * Why, when the verdict is not `available`. For `no_producer` this names
   * what would have to exist; for `unavailable` it is a sanitized failure
   * reason — never a raw error or a stack.
   */
  reason?: string;
  /** True only when this page exhausted the current source candidates. */
  complete?: boolean;
  returnedCount?: number;
  /** Exact only for a complete first page; null means no exact total was counted. */
  totalCount?: number | null;
  /** Continue this kind with the same role, learner scope and limit. */
  nextCursor?: string | null;
}

/** What the viewer may do about a task, and where. */
export interface RoleTaskAction {
  /** Stable action id the client maps to a handler. */
  id: string;
  /** Web route to open. Exact record, never a role landing page. */
  href: string;
  /**
   * Native destination: the registered screen name plus its params, so
   * mobile opens the same record rather than a generic tab.
   */
  native?: { screen: string; params?: Record<string, string> };
  /** True for the action a card's primary button should perform. */
  primary?: boolean;
}

export interface RoleTask {
  /**
   * Stable across reads for the same underlying obligation, so a client can
   * diff feeds without duplicating or losing a card.
   */
  id: string;
  kind: RoleTaskKind;
  /** The learner this task is about, when it is about one. */
  learnerId: string | null;
  /** Display name for the learner, resolved server-side. */
  learnerName: string | null;
  /** The domain record the task points at (session id, submission id, …). */
  subjectId: string | null;
  subjectType: string | null;
  /** When the obligation falls due, when that is a fact. Never invented. */
  dueAt: string | null;
  /** When the source data this task was derived from was last true. */
  observedAt: string;
  /** Which producer derived it, for provenance. */
  source: string;
  /** Short, already-localized-by-key label parts the client renders. */
  labelKey: string;
  labelParams?: Record<string, string | number>;
  actions: RoleTaskAction[];
}

export interface RoleTaskFeed {
  role: RoleTaskRole;
  /** The viewer's own id, echoed so a client can detect a stale read. */
  viewerUserId: string;
  generatedAt: string;
  tasks: RoleTask[];
  coverage: RoleTaskCoverage[];
  contractVersion?: "role-tasks/2";
  scope?: { learnerId: string | null };
  pagination?: { consistency: "live-keyset"; pageSize: number };
}

/** Every kind a role's resolver can consume. */
export const KINDS_BY_ROLE: Record<RoleTaskRole, readonly RoleTaskKind[]> = {
  teacher: ["grading_due", "access_exception", "class_starting_soon"],
  therapist: [
    "access_exception",
    "session_within_hour",
    "session_note_due",
    "goal_review_due",
    "iep_input_requested",
  ],
  caregiver: ["observation_requested", "shared_assignment_today", "upcoming_session"],
  intervener: ["observation_requested", "upcoming_session"],
  school_nurse: ["health_check_requested"],
};

/**
 * Kinds nothing in the platform produces yet, and what would be needed.
 *
 * Declared here so the gap is one reviewable list rather than a `false`
 * scattered through three home screens.
 */
export const NO_PRODUCER: Partial<Record<RoleTaskKind, string>> = {
  class_starting_soon:
    "no class-schedule source carries start times (enterprise_classes has none), " +
    "so 'starting soon' cannot be derived from a fact",
  health_check_requested:
    "learner_adult_alert_recipients (DB-07) records each school_nurse alert, " +
    "but no task feed reads it yet, so an open health check cannot be listed",
  // observation_requested and iep_input_requested left this list on
  // 2026-09-17 (R19): role_task_requests is their durable producer — a real
  // request record with requester/recipient authority, lifecycle and
  // idempotency (family-svc routes/task-requests.ts).
};

/** Tasks of one kind, or undefined when the kind was not readable. */
export function tasksOfKind(feed: RoleTaskFeed, kind: RoleTaskKind): RoleTask[] | undefined {
  const verdict = feed.coverage.find((c) => c.kind === kind)?.verdict;
  // undefined — NOT an empty array. An empty array says "no work"; a kind we
  // could not read must not say that.
  if (verdict !== "available") return undefined;
  return feed.tasks.filter((t) => t.kind === kind);
}

/**
 * Count of a kind, or undefined when it was not readable.
 *
 * This is what a resolver input should be fed: `undefined` leaves the rung
 * unreached without asserting there is nothing to do, which is exactly the
 * distinction the hardcoded `false`/`0` destroyed.
 */
export function countOfKind(feed: RoleTaskFeed, kind: RoleTaskKind): number | undefined {
  const coverage = feed.coverage.find((c) => c.kind === kind);
  if (!coverage || coverage.verdict !== "available") return undefined;
  if (coverage.totalCount === null || coverage.complete === false) return undefined;
  return coverage.totalCount ?? tasksOfKind(feed, kind)?.length;
}

/** True / false / undefined (unknown) for a kind's presence. */
export function hasKind(feed: RoleTaskFeed, kind: RoleTaskKind): boolean | undefined {
  const tasks = tasksOfKind(feed, kind);
  if (tasks === undefined) return undefined;
  if (tasks.length > 0) return true;
  const coverage = feed.coverage.find((c) => c.kind === kind);
  return coverage?.complete === false || coverage?.totalCount === null ? undefined : false;
}

/**
 * True when at least one kind the role cares about could not be read.
 *
 * A home uses this to avoid rendering a reassuring "all caught up" over a
 * failed read — the specific failure the audit called out.
 */
export function hasUnreadableKinds(feed: RoleTaskFeed): boolean {
  return feed.coverage.some((c) => c.verdict === "unavailable" || c.complete === false || c.totalCount === null);
}

/**
 * An empty feed whose every kind is unreadable — the fail-closed shape a
 * client falls back to when the feed itself cannot be fetched.
 *
 * `viewerUserId` defaults to empty because a feed that was never read has no
 * viewer to echo; the field exists for stale-read detection on a REAL feed.
 */
export function unreadableFeed(
  role: RoleTaskRole,
  reason: string,
  viewerUserId = "",
): RoleTaskFeed {
  return {
    role,
    viewerUserId,
    generatedAt: new Date().toISOString(),
    tasks: [],
    coverage: KINDS_BY_ROLE[role].map((kind) => ({
      kind,
      verdict: NO_PRODUCER[kind] ? ("no_producer" as const) : ("unavailable" as const),
      reason: NO_PRODUCER[kind] ?? reason,
    })),
  };
}

export { createRoleTaskAction, taskActionDestination, ROLE_TASK_ACTION_DESTINATIONS } from "./actions.js";
export type { RoleTaskActionInput, RoleTaskNativeScreen, TaskActionDestinationContract, TaskDestinationReadiness } from "./actions.js";
