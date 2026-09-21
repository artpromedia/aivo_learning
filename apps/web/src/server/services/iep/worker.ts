/**
 * IEP background worker (ADR 0010).
 *
 * One idempotent pass over every queue the lifecycle relies on:
 *   • notification outbox delivery (bounded retry + backoff),
 *   • failed-generation retries whose backoff has elapsed,
 *   • recommendation expiry sweep,
 *   • amendment sagas parked on signatures or transient failures,
 *   • the assessment sync outbox (drain + stalled-row recovery — previously a
 *     documented gap: enqueue had no scheduled drain),
 *   • review-overdue tasks for stalled team reviews.
 *
 * `registerIepWorker` arms a guarded interval on server bootstrap (disable
 * with IEP_WORKER=off; interval via IEP_WORKER_INTERVAL_MS, default 60s).
 * Every step is safe to run concurrently across instances — each underlying
 * operation is idempotent (dedupe keys, unique idempotency keys, optimistic
 * claims).
 */
import { and, eq, inArray, lt } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { deliverPendingNotifications, createTask } from "./notify";
import { retryFailedGenerations } from "./orchestrator";
import { expireRecommendations } from "./recommendations";
import { resumePendingSagas } from "./saga";
import {
  processAssessmentOutbox,
  recoverStalledOutboxRows,
} from "../assessment/outbox";
import { deliverDueSafetyNotifications } from "../safety/delivery";

const REVIEW_OVERDUE_DAYS = 7;

export interface WorkerPassResult {
  notificationsDelivered: number;
  notificationsFailed: number;
  generationsRetried: number;
  recommendationsExpired: number;
  sagasResumed: number;
  assessmentOutboxProcessed: number;
  safetyNotificationsAccepted: number;
  safetyNotificationsFailed: number;
  overdueTasksCreated: number;
}

/** Create review-overdue tasks for profiles stalled in review/signature states. */
async function sweepOverdueReviews(db: Db): Promise<number> {
  const cutoff = new Date(Date.now() - REVIEW_OVERDUE_DAYS * 86_400_000);
  const stalled = await db
    .select()
    .from(s.iepProfiles)
    .where(
      and(
        inArray(s.iepProfiles.lifecycleState, ["team_review", "approval_pending", "signature_pending", "changes_requested"]),
        lt(s.iepProfiles.updatedAt, cutoff),
      ),
    );
  let created = 0;
  for (const profile of stalled) {
    const team = await db
      .select()
      .from(s.iepTeamMembers)
      .where(and(eq(s.iepTeamMembers.tenantId, profile.tenantId), eq(s.iepTeamMembers.profileId, profile.id), eq(s.iepTeamMembers.active, true)));
    for (const member of team.filter((m) => m.canApprove)) {
      const task = await createTask(db, {
        tenantId: profile.tenantId,
        assigneeId: member.personId,
        assigneeRole: member.role,
        learnerId: profile.learnerId,
        profileId: profile.id,
        versionId: profile.currentVersionId,
        kind: "review_overdue",
        title: `IEP review has stalled in ${profile.lifecycleState.replace(/_/g, " ")}`,
        body: `No review activity for ${REVIEW_OVERDUE_DAYS}+ days. Unblock the workflow so the learner's plan can move forward.`,
        deepLink: `/learners/${profile.learnerId}/iep`,
        // One overdue task per profile+state+week window keeps re-noticing without spamming.
        dedupeKey: `review_overdue:${member.personId}:${profile.id}:${profile.lifecycleState}:${Math.floor(Date.now() / (7 * 86_400_000))}`,
      });
      if (task) created += 1;
    }
  }
  return created;
}

/** One full worker pass. Exported for tests, ops routes, and the interval. */
export async function runIepWorkerPass(db: Db): Promise<WorkerPassResult> {
  const delivered = await deliverPendingNotifications(db, 100);
  const generationsRetried = await retryFailedGenerations(db, 10);
  const recommendationsExpired = await expireRecommendations(db);

  // Resume sagas across every tenant that has any parked.
  const parked = await db
    .select({ tenantId: s.iepApplySagas.tenantId })
    .from(s.iepApplySagas)
    .where(inArray(s.iepApplySagas.state, ["awaiting_signatures", "failed"]));
  let sagasResumed = 0;
  for (const tenantId of new Set(parked.map((p) => p.tenantId))) {
    sagasResumed += await resumePendingSagas(db, tenantId);
  }

  // Assessment sync outbox: recover stalled in-flight rows, then drain.
  await recoverStalledOutboxRows(db);
  const outbox = await processAssessmentOutbox(db, { limit: 25 });

  // Safety-alert delivery: drain queued crisis notifications (A09). A child-
  // safety alert is exactly the side effect that must not sit "queued"
  // forever, so it rides the same idempotent worker pass.
  const safety = await deliverDueSafetyNotifications(db, { limit: 100 });

  const overdueTasksCreated = await sweepOverdueReviews(db);

  return {
    notificationsDelivered: delivered.delivered,
    notificationsFailed: delivered.failed,
    generationsRetried,
    recommendationsExpired,
    sagasResumed,
    assessmentOutboxProcessed: outbox.processed,
    safetyNotificationsAccepted: safety.accepted,
    safetyNotificationsFailed: safety.failed,
    overdueTasksCreated,
  };
}

let armed = false;

/** Arm the interval worker once per process. No-op when IEP_WORKER=off or in tests. */
export function registerIepWorker(getDb: () => Promise<Db>): void {
  if (armed) return;
  if ((process.env.IEP_WORKER ?? "on").toLowerCase() === "off") return;
  if (process.env.NODE_ENV === "test") return;
  armed = true;
  const intervalMs = Math.max(10_000, Number(process.env.IEP_WORKER_INTERVAL_MS ?? 60_000));
  const timer = setInterval(() => {
    void (async () => {
      try {
        const db = await getDb();
        await runIepWorkerPass(db);
      } catch (err) {
        console.error("[iep-worker] pass failed:", err);
      }
    })();
  }, intervalMs);
  // Never keep the process alive solely for the worker.
  if (typeof timer.unref === "function") timer.unref();
}
