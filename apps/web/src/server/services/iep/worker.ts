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
 *
 * Isolation (C09): every step runs in its own error boundary, so a failing
 * assessment/IEP job cannot stop the steps after it; a failure is recorded
 * in `errors` and logged, never rethrown out of the pass. Safety-alert
 * delivery runs FIRST, through the safety scheduler's guarded runner
 * (services/safety/scheduler.ts) which also arms its own independent
 * interval — the IEP switch (IEP_WORKER=off) never switches safety off.
 * Passes never overlap locally: a tick that finds the previous pass still
 * running skips.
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
import { registerSafetyDeliveryScheduler, runSafetyDeliveryPass } from "../safety/scheduler";
import { positiveIntEnv } from "../safety/delivery";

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
  /** Intents cancelled because the recipient lost current authority (C09). */
  safetyNotificationsSuppressed: number;
  /** false when a safety pass was already running in this process (skipped, not failed). */
  safetyPassRan: boolean;
  overdueTasksCreated: number;
  /** One entry per step that threw ("<step>: <message>"); the other steps still ran. */
  errors: string[];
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
  const errors: string[] = [];
  // Each step in its own boundary: a throw is recorded and the pass moves on.
  const step = async <R>(name: string, fallback: R, fn: () => Promise<R>): Promise<R> => {
    try {
      return await fn();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`${name}: ${message}`);
      console.error(`[iep-worker] step "${name}" failed:`, err);
      return fallback;
    }
  };

  // Safety-alert delivery FIRST (A09/C09): a child-safety alert is exactly
  // the side effect that must not wait behind IEP housekeeping or sit
  // "queued" forever. The guarded runner skips when a safety pass is already
  // in flight in this process (its own interval or a previous worker tick);
  // the database claim keeps other processes' passes from colliding.
  const safety = await step("safety_delivery", { ran: false as const, reason: "error" as const, error: "step threw" }, () =>
    runSafetyDeliveryPass(db, { limit: 100 }),
  );
  if (!safety.ran && safety.reason === "error") errors.push(`safety_delivery: ${safety.error}`);

  const delivered = await step("iep_notifications", { delivered: 0, failed: 0 }, () => deliverPendingNotifications(db, 100));
  const generationsRetried = await step("generation_retries", 0, () => retryFailedGenerations(db, 10));
  const recommendationsExpired = await step("recommendation_expiry", 0, () => expireRecommendations(db));

  // Resume sagas across every tenant that has any parked.
  const sagasResumed = await step("sagas", 0, async () => {
    const parked = await db
      .select({ tenantId: s.iepApplySagas.tenantId })
      .from(s.iepApplySagas)
      .where(inArray(s.iepApplySagas.state, ["awaiting_signatures", "failed"]));
    let resumed = 0;
    for (const tenantId of new Set(parked.map((p) => p.tenantId))) {
      resumed += await resumePendingSagas(db, tenantId);
    }
    return resumed;
  });

  // Assessment sync outbox: recover stalled in-flight rows, then drain.
  const outbox = await step("assessment_outbox", { processed: 0, delivered: 0, retried: 0, failed: 0 }, async () => {
    await recoverStalledOutboxRows(db);
    return processAssessmentOutbox(db, { limit: 25 });
  });

  const overdueTasksCreated = await step("review_overdue", 0, () => sweepOverdueReviews(db));

  return {
    notificationsDelivered: delivered.delivered,
    notificationsFailed: delivered.failed,
    generationsRetried,
    recommendationsExpired,
    sagasResumed,
    assessmentOutboxProcessed: outbox.processed,
    safetyNotificationsAccepted: safety.ran ? safety.result.accepted : 0,
    safetyNotificationsFailed: safety.ran ? safety.result.failed : 0,
    safetyNotificationsSuppressed: safety.ran ? safety.result.suppressed : 0,
    safetyPassRan: safety.ran,
    overdueTasksCreated,
    errors,
  };
}

let armed = false;
let passInFlight = false;

/**
 * Arm the interval worker once per process. No-op when IEP_WORKER=off or in
 * tests. The safety-delivery scheduler is armed first and independently:
 * its own switch, its own interval, never gated by IEP_WORKER.
 */
export function registerIepWorker(getDb: () => Promise<Db>): void {
  registerSafetyDeliveryScheduler(getDb);
  if (armed) return;
  if ((process.env.IEP_WORKER ?? "on").toLowerCase() === "off") return;
  if (process.env.NODE_ENV === "test") return;
  armed = true;
  const intervalMs = Math.max(10_000, positiveIntEnv("IEP_WORKER_INTERVAL_MS", 60_000));
  const timer = setInterval(() => {
    // No overlapping local passes: a slow pass is not stacked under a new one.
    if (passInFlight) return;
    passInFlight = true;
    void (async () => {
      try {
        const db = await getDb();
        await runIepWorkerPass(db);
      } catch (err) {
        console.error("[iep-worker] pass failed:", err);
      } finally {
        passInFlight = false;
      }
    })();
  }, intervalMs);
  // Never keep the process alive solely for the worker.
  if (typeof timer.unref === "function") timer.unref();
}
