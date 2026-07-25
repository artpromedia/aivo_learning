/**
 * Transactional outbox for canonical assessment sync (ADR 0009 §3).
 *
 * The submit route enqueues IN THE SAME TRANSACTION that flips
 * `submitted = true`, so a submission can never exist without a durable
 * delivery intent. This worker drains due rows with exponential backoff and
 * keeps the assessment row's visible status honest:
 *
 *   draft → submitted → sync_pending → synced | sync_failed
 *
 * Deliveries are idempotent end-to-end: `clientAssessmentId`
 * (`${assessmentId}:${submissionVersion}`) is unique here AND on the
 * canonical tables, so duplicate drains/retries can never double-write.
 * Errors are persisted on the outbox row and audited — never swallowed.
 */
import { and, asc, eq, inArray, isNull, lte, or } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { assessmentSyncOutbox, learnerAssessments } from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";
import { deliverAssessmentToCanonical } from "./sync";
import type { AssessorRole } from "@/lib/assessment/constructs";

/** Attempts before a row parks as `failed` (repairable via requeue). */
export const MAX_OUTBOX_ATTEMPTS = 8;

/** Exponential backoff: 30s, 60s, 2m, 4m … capped at 30m. */
export function backoffMs(attempt: number): number {
  return Math.min(30 * 60_000, 30_000 * 2 ** Math.max(0, attempt - 1));
}

export function clientAssessmentIdFor(assessmentId: string, submissionVersion: number): string {
  return `${assessmentId}:${submissionVersion}`;
}

/**
 * Enqueue (or re-arm) the outbox row for a submission. MUST run inside the
 * same transaction as the `submitted=true` write. Re-submission of the same
 * assessment replaces the pending intent for the new version.
 */
export async function enqueueAssessmentSync(
  tx: Db,
  args: {
    tenantId: string;
    learnerId: string;
    assessmentId: string;
    respondentId: string;
    respondentRole: string;
    submissionVersion: number;
  },
): Promise<void> {
  const clientAssessmentId = clientAssessmentIdFor(args.assessmentId, args.submissionVersion);
  await tx
    .insert(assessmentSyncOutbox)
    .values({
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      assessmentId: args.assessmentId,
      respondentId: args.respondentId,
      respondentRole: args.respondentRole,
      clientAssessmentId,
      status: "pending",
      attempts: 0,
      nextAttemptAt: new Date(),
    })
    .onConflictDoUpdate({
      target: assessmentSyncOutbox.clientAssessmentId,
      set: { status: "pending", attempts: 0, nextAttemptAt: new Date(), lastError: null, updatedAt: new Date() },
    });
}

export interface OutboxDrainSummary {
  processed: number;
  delivered: number;
  retried: number;
  failed: number;
}

/**
 * Drain due outbox rows. Safe to call from the submit route (inline best
 * effort), the status GET (opportunistic), and any scheduler. Concurrency is
 * tolerated: rows are claimed with an atomic status flip.
 */
export async function processAssessmentOutbox(
  db: Db,
  opts: { limit?: number; now?: Date } = {},
): Promise<OutboxDrainSummary> {
  const now = opts.now ?? new Date();
  const limit = opts.limit ?? 10;
  const summary: OutboxDrainSummary = { processed: 0, delivered: 0, retried: 0, failed: 0 };

  const due = await db
    .select()
    .from(assessmentSyncOutbox)
    .where(
      and(
        eq(assessmentSyncOutbox.status, "pending"),
        or(isNull(assessmentSyncOutbox.nextAttemptAt), lte(assessmentSyncOutbox.nextAttemptAt, now)),
      ),
    )
    .orderBy(asc(assessmentSyncOutbox.nextAttemptAt))
    .limit(limit);

  for (const row of due) {
    // Atomic claim — another drainer that grabbed it first skips it here.
    const claimed = await db
      .update(assessmentSyncOutbox)
      .set({ status: "in_flight", updatedAt: now })
      .where(and(eq(assessmentSyncOutbox.id, row.id), eq(assessmentSyncOutbox.status, "pending")))
      .returning({ id: assessmentSyncOutbox.id });
    if (claimed.length === 0) continue;
    summary.processed += 1;

    const [assessment] = await db
      .select()
      .from(learnerAssessments)
      .where(eq(learnerAssessments.id, row.assessmentId));

    if (!assessment) {
      await db
        .update(assessmentSyncOutbox)
        .set({ status: "failed", lastError: "assessment_row_missing", updatedAt: new Date() })
        .where(eq(assessmentSyncOutbox.id, row.id));
      summary.failed += 1;
      continue;
    }

    const result = await deliverAssessmentToCanonical({
      learnerId: row.learnerId,
      respondentId: row.respondentId,
      respondentRole: row.respondentRole as AssessorRole,
      respondentRelationship: assessment.respondentRelationship,
      tenantId: row.tenantId,
      answers: (assessment.responses as Record<string, unknown>) ?? {},
      clientAssessmentId: row.clientAssessmentId,
      instrumentVersion: assessment.instrumentVersion,
      locale: assessment.locale,
    });

    if (result.delivered) {
      const deliveredAt = new Date();
      await db
        .update(assessmentSyncOutbox)
        .set({ status: "delivered", deliveredAt, lastError: null, updatedAt: deliveredAt })
        .where(eq(assessmentSyncOutbox.id, row.id));
      await db
        .update(learnerAssessments)
        .set({ syncStatus: "synced", syncedAt: deliveredAt, syncError: null, updatedAt: deliveredAt })
        .where(eq(learnerAssessments.id, row.assessmentId));
      summary.delivered += 1;
      continue;
    }

    const attempts = row.attempts + 1;
    const exhausted = attempts >= MAX_OUTBOX_ATTEMPTS || !result.retryable;
    const reason = result.reason ?? "unknown_error";
    await db
      .update(assessmentSyncOutbox)
      .set(
        exhausted
          ? { status: "failed", attempts, lastError: reason, updatedAt: new Date() }
          : {
              status: "pending",
              attempts,
              lastError: reason,
              nextAttemptAt: new Date(now.getTime() + backoffMs(attempts)),
              updatedAt: new Date(),
            },
      )
      .where(eq(assessmentSyncOutbox.id, row.id));
    await db
      .update(learnerAssessments)
      .set({
        syncStatus: exhausted ? "sync_failed" : "sync_pending",
        syncError: reason,
        updatedAt: new Date(),
      })
      .where(eq(learnerAssessments.id, row.assessmentId));

    if (exhausted) {
      summary.failed += 1;
      // A parked delivery is an operational incident, not a silent drop.
      try {
        await appendAudit(db, {
          tenantId: row.tenantId,
          actorId: "system:assessment-outbox",
          actorRole: "system",
          action: "assessment_sync_failed",
          resource: `assessment/${row.learnerId}`,
          subjectId: row.learnerId,
          details: { assessmentId: row.assessmentId, clientAssessmentId: row.clientAssessmentId, attempts, reason },
        });
      } catch {
        /* audit is best-effort; the outbox row itself is the durable record */
      }
    } else {
      summary.retried += 1;
    }
  }

  return summary;
}

/**
 * Repair tool: requeue parked (`failed`) rows — e.g. after a service outage
 * or an authorization fix. Optionally scoped to one learner.
 */
export async function requeueFailedAssessmentSyncs(
  db: Db,
  args: { learnerId?: string } = {},
): Promise<number> {
  const where = args.learnerId
    ? and(eq(assessmentSyncOutbox.status, "failed"), eq(assessmentSyncOutbox.learnerId, args.learnerId))
    : eq(assessmentSyncOutbox.status, "failed");
  const rows = await db
    .update(assessmentSyncOutbox)
    .set({ status: "pending", attempts: 0, nextAttemptAt: new Date(), updatedAt: new Date() })
    .where(where)
    .returning({ id: assessmentSyncOutbox.id, assessmentId: assessmentSyncOutbox.assessmentId });
  if (rows.length) {
    await db
      .update(learnerAssessments)
      .set({ syncStatus: "sync_pending", updatedAt: new Date() })
      .where(inArray(learnerAssessments.id, rows.map((r) => r.assessmentId)));
  }
  return rows.length;
}

/** Recover in_flight rows orphaned by a crashed drainer (visible > 5 min). */
export async function recoverStalledOutboxRows(db: Db, now = new Date()): Promise<number> {
  const stalledBefore = new Date(now.getTime() - 5 * 60_000);
  const rows = await db
    .update(assessmentSyncOutbox)
    .set({ status: "pending", nextAttemptAt: now, updatedAt: now })
    .where(
      and(
        eq(assessmentSyncOutbox.status, "in_flight"),
        lte(assessmentSyncOutbox.updatedAt, stalledBefore),
      ),
    )
    .returning({ id: assessmentSyncOutbox.id });
  return rows.length;
}

/** Visible sync state for one assessment row (drives the UI status chip). */
export function visibleSyncStatus(row: {
  submitted: boolean;
  syncStatus: string;
}): "draft" | "submitted" | "sync_pending" | "synced" | "sync_failed" {
  if (!row.submitted) return "draft";
  if (row.syncStatus === "synced") return "synced";
  if (row.syncStatus === "sync_failed") return "sync_failed";
  if (row.syncStatus === "sync_pending") return "sync_pending";
  return "submitted";
}
