/**
 * Brain-review task emission (doc-04 ladder rung 2).
 *
 * A synthesized learner-adaptive-profile revision lands `pending_review` —
 * the parent's review is what unlocks it (ADR 0009 §3). Until now NOTHING
 * wrote the `brain_review` notification task, so the parent home's
 * "Review the changes" primary action could never fire from the wire. This
 * mirrors recommendation-svc's notifier: a durable `notification_tasks` row
 * (deduped per learner × revision while open) is the record; the task center
 * serves it; the review resolves it.
 *
 * Best-effort by contract: task emission must never fail or roll back the
 * synthesis/review it annotates.
 */
import { learners, notificationTasks } from "@aivo/db";
import { and, eq, inArray } from "drizzle-orm";

type LogLike = { warn: (obj: unknown, msg?: string) => void };
const NOOP_LOG: LogLike = { warn: () => {} };

/** Open (still-actionable) task states — matches the task-center lifecycle. */
const OPEN_STATES = ["pending", "delivered", "failed", "read"];

export async function notifyProfileReviewPending(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  args: {
    tenantId: string;
    learnerId: string;
    revisionId: string;
    profileVersion: number;
    revisionReason?: string | null;
  },
  log: LogLike = NOOP_LOG,
): Promise<void> {
  try {
    const [learner] = await db
      .select({ name: learners.name, parentId: learners.parentId })
      .from(learners)
      .where(eq(learners.id, args.learnerId))
      .limit(1);
    if (!learner?.parentId) {
      log.warn(
        { event: "brain_review.notify_no_parent", learnerId: args.learnerId },
        "[brain-review-notifier] no parent resolved for learner",
      );
      return;
    }
    const firstName = String(learner.name ?? "").trim().split(/\s+/)[0] || "Your learner";
    await db
      .insert(notificationTasks)
      .values({
        tenantId: args.tenantId,
        learnerId: args.learnerId,
        audienceUserId: learner.parentId,
        audienceRole: "parent",
        kind: "brain_review",
        title: `${firstName}'s learning profile was updated — your review unlocks the changes`,
        body:
          args.revisionReason?.trim() ||
          "A new synthesized learning profile is waiting for your review. Lessons keep running on the previously approved profile meanwhile.",
        deepLink: {
          learnerId: args.learnerId,
          revisionId: args.revisionId,
          path: `/profile-review/${args.learnerId}`,
        },
        priority: "normal",
        // One open task per learner × revision; a superseding revision gets
        // its own row and the review resolves them all.
        dedupeKey: `brain_review:${args.learnerId}:${args.revisionId}`,
      })
      .onConflictDoNothing();
  } catch (err) {
    log.warn(
      {
        event: "brain_review.notify_failed",
        learnerId: args.learnerId,
        err: err instanceof Error ? err.message : String(err),
      },
      "[brain-review-notifier] task creation failed",
    );
  }
}

/** A recorded review (approve OR reject) closes every open brain_review task
 *  for the learner — older revisions' tasks are superseded by the decision. */
export async function resolveProfileReviewTasks(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  args: { learnerId: string },
  log: LogLike = NOOP_LOG,
): Promise<void> {
  try {
    await db
      .update(notificationTasks)
      .set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(notificationTasks.learnerId, args.learnerId),
          eq(notificationTasks.kind, "brain_review"),
          inArray(notificationTasks.status, OPEN_STATES),
        ),
      );
  } catch (err) {
    log.warn(
      {
        event: "brain_review.resolve_failed",
        learnerId: args.learnerId,
        err: err instanceof Error ? err.message : String(err),
      },
      "[brain-review-notifier] task resolution failed",
    );
  }
}
