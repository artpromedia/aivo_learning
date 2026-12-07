/**
 * Parent channel delivery for care-team recommendation tasks, and the
 * bounded retry of failed deliveries (D13b).
 *
 * The notifier records one durable `notification_tasks` row per recipient
 * and, for parents, calls comms-svc's
 * `POST /api/comms/internal/recommendation-pending` (in-app + email). A
 * failed call marks the task `failed` with `deliverAfter` = now + backoff.
 * `retryFailedNotificationDeliveriesOnce` (a fleet-safe cron in server.ts:
 * advisory lock + run ledger, so one replica sweeps at a time) retries those
 * tasks:
 *
 *   - only once `deliverAfter` has passed (exponential-ish backoff);
 *   - at most NOTIFY_RETRY_MAX_ATTEMPTS attempts in total (the in-line
 *     attempt counts as the first); an exhausted task stays `failed` — the
 *     task center keeps showing the honest "delivery failed" state;
 *   - only while the recommendation still awaits review (PENDING /
 *     READY_FOR_REVIEW, not past its expiry) — a decided, expired, withdrawn
 *     or superseded recommendation is never re-announced;
 *   - only within NOTIFY_RETRY_WINDOW_MS of the task's creation.
 *
 * Double-send safety: comms-svc suppresses a second recommendation_pending
 * notification for the same parent × learner within 24h (durable digest on
 * parent_in_app_notifications). An earlier attempt that actually landed in
 * comms (e.g. comms wrote the notification but the response was lost) did
 * so at or after the task's creation, and every retry happens strictly
 * less than 24h after creation (window < digest), so such a retry is
 * answered `suppressed` — never a second in-app row or email. Every retry
 * also carries the original attempt's idempotency key.
 *
 * Pending reminders stop when their decision is no longer pending.
 */
import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import { learners, notificationTasks, profileRecommendationsV2, resolveLearnerAccess, users } from "@aivo/db";
import { callInternalService } from "@aivo/security";

const COMMS_SVC_URL = process.env.COMMS_SVC_URL ?? "http://localhost:3007";
const SOURCE_SERVICE = "recommendation-svc";

/** Total attempts per task, the in-line delivery included. */
export const NOTIFY_RETRY_MAX_ATTEMPTS = 5;
/** Delay before the next attempt, indexed by attempts already made. */
const BACKOFF_MS = [5 * 60_000, 15 * 60_000, 60 * 60_000, 4 * 60 * 60_000];
/**
 * Retries happen only this long after the task was created. MUST stay
 * below comms-svc's 24h recommendation_pending digest (see header).
 */
export const NOTIFY_RETRY_WINDOW_MS = 20 * 60 * 60_000;
/** Kinds whose failed parent delivery the sweep retries. */
export const RETRYABLE_NOTIFY_KINDS = [
  "recommendation_ready_for_review", "recommendation_applied", "profile_change",
  "recommendation_declined", "recommendation_failed", "recommendation_expired",
  "recommendation_reminder",
] as const;
/** Recommendation states in which the pending notice is still relevant. */
const AWAITING_REVIEW_STATUSES = ["PENDING", "READY_FOR_REVIEW"];

/** Backoff after `attemptsMade` attempts (1 = after the in-line attempt). */
export function notifyRetryBackoffMs(attemptsMade: number): number {
  const i = Math.min(Math.max(attemptsMade, 1), BACKOFF_MS.length) - 1;
  return BACKOFF_MS[i]!;
}

export interface ParentNoticeInput {
  tenantId: string;
  idempotencyKey: string;
  parentId: string;
  parentEmail: string | null;
  learnerId: string;
  learnerName: string | null;
  title: string;
  /** How many recommendations this one notice stands for (default 1). */
  count?: number;
  /**
   * E2E-11: a placement-consent reminder (placement-consent-reminders.ts).
   * comms-svc files it under its own template and digest, so the first
   * announcement's 24 h digest does not swallow the 24 h reminder.
   */
  reminder?: { stage: "24h" | "72h"; servedLevel: string | null };
}

export type RecommendationNoticeKind =
  | "recommendation_applied" | "recommendation_declined" | "recommendation_failed"
  | "recommendation_expired" | "recommendation_reminder" | "recommendation_pending";

function retryNoticeKind(kind: string, isLevelChange: boolean): RecommendationNoticeKind | null {
  switch (kind) {
    case "recommendation_ready_for_review": return isLevelChange ? "recommendation_pending" : null;
    case "profile_change": return "recommendation_applied";
    case "recommendation_applied":
    case "recommendation_declined":
    case "recommendation_failed":
    case "recommendation_expired":
    case "recommendation_reminder":
      return kind;
    default: return null;
  }
}

export async function deliverRecommendationNotice(
  input: Pick<ParentNoticeInput, "tenantId" | "idempotencyKey" | "learnerId"> & {
    userId: string;
    email: string | null;
    template: RecommendationNoticeKind;
    body: string;
    link: string;
    push: boolean;
  },
): Promise<{ ok: true } | { ok: false; error: string; status: number | null }> {
  const { tenantId, idempotencyKey, ...body } = input;
  const result = await callInternalService({
    serviceName: SOURCE_SERVICE,
    audience: "comms-svc",
    url: `${COMMS_SVC_URL}/api/comms/internal/recommendation-notice`,
    tenantId,
    idempotencyKey,
    body: { ...body, eventKey: idempotencyKey },
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error, status: result.status };
}

/** One comms-svc recommendation-pending call. Never throws. */
export async function deliverParentRecommendationNotice(
  input: ParentNoticeInput,
): Promise<{ ok: true } | { ok: false; error: string; status: number | null }> {
  const result = await callInternalService({
    serviceName: SOURCE_SERVICE,
    audience: "comms-svc",
    url: `${COMMS_SVC_URL}/api/comms/internal/recommendation-pending`,
    tenantId: input.tenantId,
    idempotencyKey: input.idempotencyKey,
    body: {
      parentId: input.parentId,
      parentEmail: input.parentEmail,
      learnerId: input.learnerId,
      learnerName: input.learnerName,
      count: input.count ?? 1,
      topTitle: input.title,
      ...(input.reminder ? { reminder: input.reminder } : {}),
    },
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error, status: result.status };
}

/** The task-row patch recording delivery attempt number `attempt`. */
export function deliveryAttemptPatch(
  attempt: number,
  outcome: { ok: true } | { ok: false; error: string },
  now: Date,
): Record<string, unknown> {
  if (outcome.ok) {
    return {
      status: "delivered",
      deliveredAt: now,
      attempts: attempt,
      lastError: null,
      deliverAfter: null,
      updatedAt: now,
    };
  }
  return {
    status: "failed",
    attempts: attempt,
    lastError: outcome.error,
    // Exhausted → no next attempt is scheduled.
    deliverAfter:
      attempt >= NOTIFY_RETRY_MAX_ATTEMPTS
        ? null
        : new Date(now.getTime() + notifyRetryBackoffMs(attempt)),
    updatedAt: now,
  };
}

interface LogLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
}

export interface RetrySweepResult {
  attempted: number;
  delivered: number;
  failed: number;
  exhausted: number;
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/**
 * Deliver queued outcomes and retry failed notices that are due.
 */
export async function retryFailedNotificationDeliveriesOnce(
  dbLike: unknown,
  log: LogLike,
  options: {
    now?: Date;
    batchSize?: number;
    /** Narrow the pass to one tenant (operator re-drive / tests). */
    tenantId?: string;
  } = {},
): Promise<RetrySweepResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const now = options.now ?? new Date();
  const batchSize = options.batchSize ?? 100;
  const result: RetrySweepResult = { attempted: 0, delivered: 0, failed: 0, exhausted: 0 };

  const due = await db
    .select({
      id: notificationTasks.id,
      tenantId: notificationTasks.tenantId,
      learnerId: notificationTasks.learnerId,
      audienceUserId: notificationTasks.audienceUserId,
      audienceRole: notificationTasks.audienceRole,
      kind: notificationTasks.kind,
      title: notificationTasks.title,
      body: notificationTasks.body,
      deepLink: notificationTasks.deepLink,
      recommendationId: notificationTasks.recommendationId,
      recommendationType: profileRecommendationsV2.type,
      dedupeKey: notificationTasks.dedupeKey,
      attempts: notificationTasks.attempts,
      status: notificationTasks.status,
    })
    .from(notificationTasks)
    .innerJoin(
      profileRecommendationsV2,
      eq(profileRecommendationsV2.id, notificationTasks.recommendationId),
    )
    .where(
      and(
        or(
          and(eq(notificationTasks.status, "failed"), or(
            gt(notificationTasks.createdAt, new Date(now.getTime() - NOTIFY_RETRY_WINDOW_MS)),
            inArray(notificationTasks.kind, ["recommendation_expired", "recommendation_failed"]),
          )),
          and(eq(notificationTasks.status, "pending"), isNotNull(notificationTasks.deliverAfter),
            inArray(notificationTasks.kind, ["recommendation_expired", "recommendation_failed"])),
        ),
        or(
          eq(notificationTasks.audienceRole, "parent"),
          and(
            eq(profileRecommendationsV2.type, "delivery_level_change"),
            inArray(notificationTasks.audienceRole, ["teacher", "caregiver"]),
          ),
        ),
        inArray(notificationTasks.kind, [...RETRYABLE_NOTIFY_KINDS]),
        lt(notificationTasks.attempts, NOTIFY_RETRY_MAX_ATTEMPTS),
        or(isNull(notificationTasks.deliverAfter), lte(notificationTasks.deliverAfter, now)),
        or(
          and(
            inArray(notificationTasks.kind, ["recommendation_ready_for_review", "recommendation_reminder"]),
            inArray(profileRecommendationsV2.status, AWAITING_REVIEW_STATUSES),
            or(isNull(profileRecommendationsV2.expiresAt), gt(profileRecommendationsV2.expiresAt, now)),
          ),
          inArray(notificationTasks.kind, ["recommendation_applied", "profile_change", "recommendation_declined", "recommendation_failed", "recommendation_expired"]),
        ),
        // A live sibling task for the same recipient × recommendation × kind
        // already covers this notice.
        sql`NOT EXISTS (
          SELECT 1 FROM notification_tasks s
          WHERE s.dedupe_key = ${notificationTasks.dedupeKey}
            AND s.status IN ('pending', 'delivered')
            AND s.id <> ${notificationTasks.id}
        )`,
        ...(options.tenantId ? [eq(notificationTasks.tenantId, options.tenantId)] : []),
      ),
    )
    .orderBy(asc(notificationTasks.createdAt))
    .limit(batchSize);

  for (const task of due as Array<{
    id: string;
    tenantId: string;
    learnerId: string | null;
    audienceUserId: string | null;
    audienceRole: string;
    kind: string;
    title: string;
    body: string;
    deepLink: { path?: string };
    recommendationId: string;
    recommendationType: string;
    dedupeKey: string | null;
    attempts: number;
    status: string;
  }>) {
    if (!task.audienceUserId || !task.learnerId) continue;
    try {
      const isParent = task.audienceRole === "parent";
      const casGuard = and(
        eq(notificationTasks.id, task.id),
        eq(notificationTasks.status, task.status),
        eq(notificationTasks.attempts, task.attempts),
      );
      const access = await resolveLearnerAccess(db, {
        actorId: task.audienceUserId, actorRole: task.audienceRole,
        actorTenantId: task.tenantId, learnerId: task.learnerId,
      });
      if (!access.allow || !access.relationships.some((role) => role === (isParent ? "guardian" : task.audienceRole))) {
        await db.update(notificationTasks).set({ status: "suppressed", lastError: "learner_access_revoked", updatedAt: now })
          .where(casGuard);
        continue;
      }
      const isLevelChange = task.recommendationType === "delivery_level_change";
      const template = retryNoticeKind(task.kind, isLevelChange);
      const [parent] = isParent ? await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, task.audienceUserId)) : [];
      const [learner] = template ? [] : await db
        .select({ name: learners.name })
        .from(learners)
        .where(eq(learners.id, task.learnerId));
      result.attempted += 1;
      const idempotencyKey =
        task.dedupeKey ?? `${task.kind}:${task.recommendationId}:${task.audienceUserId}`;
      const outcome = template && task.deepLink.path ? await deliverRecommendationNotice({
        tenantId: task.tenantId,
        idempotencyKey,
        userId: task.audienceUserId,
        email: parent?.email ?? null,
        learnerId: task.learnerId,
        template,
        body: task.body,
        link: task.deepLink.path,
        push: isLevelChange && isParent,
      }) : template || !isParent ? { ok: false as const, error: "missing_notice_link" } : await deliverParentRecommendationNotice({
        tenantId: task.tenantId,
        idempotencyKey,
        parentId: task.audienceUserId,
        parentEmail: parent?.email ?? null,
        learnerId: task.learnerId,
        learnerName: learner?.name ?? null,
        title: task.title,
      });
      const attempt = task.attempts + 1;
      try {
        await db
          .update(notificationTasks)
          .set(deliveryAttemptPatch(attempt, outcome, new Date()))
          .where(casGuard);
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
        // A sibling row with the same dedupe key became live meanwhile.
        await db
          .update(notificationTasks)
          .set({ status: "suppressed", attempts: attempt, updatedAt: new Date() })
          .where(casGuard);
      }
      if (outcome.ok) {
        result.delivered += 1;
      } else {
        result.failed += 1;
        if (attempt >= NOTIFY_RETRY_MAX_ATTEMPTS) {
          result.exhausted += 1;
          log.warn(
            {
              event: "recommendation.notify_retry_exhausted",
              taskId: task.id,
              recommendationId: task.recommendationId,
              attempts: attempt,
              error: outcome.error,
            },
            "[recommendation-notifier] parent delivery failed after the final retry",
          );
        }
      }
    } catch (err) {
      log.warn(
        {
          event: "recommendation.notify_retry_error",
          taskId: task.id,
          err,
        },
        "[recommendation-notifier] retry pass failed for task",
      );
    }
  }
  if (result.attempted > 0) {
    log.info(
      { event: "recommendation.notify_retry", ...result },
      "[recommendation-notifier] failed-delivery retry pass complete",
    );
  }
  return result;
}
