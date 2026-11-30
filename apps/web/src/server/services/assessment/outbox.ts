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
 *
 * EXACT VERSION (migration 0074). The outbox row carries a SNAPSHOT of what
 * was submitted — answers, relationship, instrument version, locale — taken in
 * the submit transaction, and delivery sends that snapshot. The worker used to
 * re-read the live assessment row, so an edit made after submitting (allowed:
 * amend, then submit again) changed what the queued version delivered. A
 * delivery also acknowledges ONLY its own version: delivering version N marks
 * the assessment "synced" only while N is still the row's current submission —
 * it used to mark it synced with version N+1 still queued.
 */
import { createHash } from "node:crypto";
import { and, asc, eq, isNull, lte, or } from "drizzle-orm";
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

/** The exact submitted version an outbox row delivers. */
export interface AssessmentSubmissionSnapshot {
  answers: Record<string, unknown>;
  respondentRelationship: string | null;
  instrumentVersion: string | null;
  locale: string | null;
}

/** Canonical JSON: object keys sorted at every depth, so equal content hashes equally. */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

/** `sha256:<hex>` over the canonical JSON of a snapshot (or of answers alone). */
export function submissionHash(value: unknown): string {
  return `sha256:${createHash("sha256").update(canonicalJson(value)).digest("hex")}`;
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
    /** The exact submitted version (the row `markSubmitted` returned, in this tx). */
    snapshot: AssessmentSubmissionSnapshot;
  },
): Promise<{ clientAssessmentId: string; payloadHash: string }> {
  const clientAssessmentId = clientAssessmentIdFor(args.assessmentId, args.submissionVersion);
  const payloadHash = submissionHash(args.snapshot);
  await tx
    .insert(assessmentSyncOutbox)
    .values({
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      assessmentId: args.assessmentId,
      respondentId: args.respondentId,
      respondentRole: args.respondentRole,
      clientAssessmentId,
      submissionVersion: args.submissionVersion,
      payload: args.snapshot,
      payloadHash,
      status: "pending",
      attempts: 0,
      nextAttemptAt: new Date(),
    })
    // The same version enqueued again re-arms the delivery. Its snapshot is
    // NOT replaced: a version, once captured, never changes content.
    .onConflictDoUpdate({
      target: assessmentSyncOutbox.clientAssessmentId,
      set: { status: "pending", attempts: 0, nextAttemptAt: new Date(), lastError: null, updatedAt: new Date() },
    });
  return { clientAssessmentId, payloadHash };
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

    // The EXACT submitted version. A row queued before migration 0074 has no
    // snapshot and is delivered from the live row, as it always was.
    const snapshot = (row.payload as AssessmentSubmissionSnapshot | null) ?? null;
    if (snapshot && row.payloadHash && submissionHash(snapshot) !== row.payloadHash) {
      // The stored snapshot no longer matches its hash: never deliver it.
      await db
        .update(assessmentSyncOutbox)
        .set({ status: "failed", lastError: "snapshot_integrity", updatedAt: new Date() })
        .where(eq(assessmentSyncOutbox.id, row.id));
      summary.failed += 1;
      continue;
    }
    const version =
      row.submissionVersion ?? (Number(row.clientAssessmentId.split(":").pop()) || assessment.submissionVersion);
    /** Only the row's CURRENT submission may move its visible sync status. */
    const currentVersion = and(
      eq(learnerAssessments.id, row.assessmentId),
      eq(learnerAssessments.submissionVersion, version),
    );

    const result = await deliverAssessmentToCanonical({
      learnerId: row.learnerId,
      respondentId: row.respondentId,
      respondentRole: row.respondentRole as AssessorRole,
      respondentRelationship: snapshot ? snapshot.respondentRelationship : assessment.respondentRelationship,
      tenantId: row.tenantId,
      answers: snapshot ? snapshot.answers : ((assessment.responses as Record<string, unknown>) ?? {}),
      clientAssessmentId: row.clientAssessmentId,
      instrumentVersion: snapshot ? snapshot.instrumentVersion : assessment.instrumentVersion,
      locale: snapshot ? snapshot.locale : assessment.locale,
    });

    if (result.delivered) {
      const deliveredAt = new Date();
      await db.transaction(async (tx) => {
        await tx
          .update(assessmentSyncOutbox)
          .set({ status: "delivered", deliveredAt, lastError: null, updatedAt: deliveredAt })
          .where(eq(assessmentSyncOutbox.id, row.id));
        // Acknowledge THIS version only: with a newer submission queued the
        // assessment is not "synced" yet, and stays sync_pending.
        await tx
          .update(learnerAssessments)
          .set({ syncStatus: "synced", syncedAt: deliveredAt, syncError: null, updatedAt: deliveredAt })
          .where(currentVersion);
      });
      summary.delivered += 1;
      continue;
    }

    const attempts = row.attempts + 1;
    const exhausted = attempts >= MAX_OUTBOX_ATTEMPTS || !result.retryable;
    const reason = result.reason ?? "unknown_error";
    const updatedAt = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(assessmentSyncOutbox)
        .set(
          exhausted
            ? { status: "failed", attempts, lastError: reason, updatedAt }
            : {
                status: "pending",
                attempts,
                lastError: reason,
                nextAttemptAt: new Date(now.getTime() + backoffMs(attempts)),
                updatedAt,
              },
        )
        .where(eq(assessmentSyncOutbox.id, row.id));
      // A failure of an OLDER version never overwrites the status of the
      // submission that replaced it.
      await tx
        .update(learnerAssessments)
        .set({
          syncStatus: exhausted ? "sync_failed" : "sync_pending",
          syncError: reason,
          updatedAt,
        })
        .where(currentVersion);
    });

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
 *
 * DB-02: Transactional and version-matched — requeuing a failed older
 * submission NEVER resets `learnerAssessments.syncStatus` when a newer
 * submission version is already current/synced.
 */
export async function requeueFailedAssessmentSyncs(
  db: Db,
  args: { learnerId?: string } = {},
): Promise<number> {
  const where = args.learnerId
    ? and(eq(assessmentSyncOutbox.status, "failed"), eq(assessmentSyncOutbox.learnerId, args.learnerId))
    : eq(assessmentSyncOutbox.status, "failed");
  const requeuedAt = new Date();
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(assessmentSyncOutbox)
      .set({ status: "pending", attempts: 0, nextAttemptAt: requeuedAt, updatedAt: requeuedAt })
      .where(where)
      .returning({
        id: assessmentSyncOutbox.id,
        assessmentId: assessmentSyncOutbox.assessmentId,
        submissionVersion: assessmentSyncOutbox.submissionVersion,
        clientAssessmentId: assessmentSyncOutbox.clientAssessmentId,
      });
    for (const row of rows) {
      const version =
        row.submissionVersion ?? Number(row.clientAssessmentId.split(":").pop());
      if (!Number.isInteger(version) || version < 1) continue;
      await tx
        .update(learnerAssessments)
        .set({ syncStatus: "sync_pending", updatedAt: requeuedAt })
        .where(
          and(
            eq(learnerAssessments.id, row.assessmentId),
            eq(learnerAssessments.submissionVersion, version),
          ),
        );
    }
    return rows.length;
  });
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
