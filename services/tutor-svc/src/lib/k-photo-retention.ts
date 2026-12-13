/**
 * Kindergarten photo deletion: guardian delete, retention expiry, erasure.
 *
 * Every deletion goes through one durable queue
 * (`tutor_k_photo_object_deletions`, keys only):
 *
 *   1. in ONE transaction the photo row becomes a tombstone (`deleted_at`,
 *      `deleted_reason`, `storage_key` NULL) and its key is queued — so a
 *      committed delete can never leave bytes nobody will remove. A learner
 *      erasure (learning-svc's governance erase) queues the keys and deletes
 *      the rows in its own transaction the same way;
 *   2. the queue is drained against the private store: a confirmed delete
 *      (an already-absent object included) removes the queue row; a failure
 *      backs off and is retried by the next sweep.
 *
 * The retention sweep (`tutor-k-photo-retention`, @aivo/scheduling's
 * fleet-safe cron: advisory lock + `daily_job_runs` ledger) runs hourly:
 * it tombstones expired photos, applies the handwriting retention period to
 * homework ink, then drains the queue.
 * Expiry is enforced on read too: an expired photo is never served, even
 * in the hour before the sweep reaches it.
 */
import { and, asc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { tutorKPhotoObjectDeletions, tutorKPhotos } from "@aivo/db";
import type { KArtifactStore } from "./k-artifact-storage.js";
import { sweepHomeworkInkRetention } from "./homework-ink-retention.js";

export const K_PHOTO_RETENTION_JOB = "tutor-k-photo-retention";
export const K_PHOTO_RETENTION_PERIOD_MS = 60 * 60 * 1000;
const SWEEP_BATCH = 200;
const MAX_BACKOFF_MS = 24 * 60 * 60 * 1000;

export type KPhotoDeleteReason = "guardian_deleted" | "retention";

/**
 * Tombstone one photo and queue its object, inside the caller's transaction.
 * Returns false when the photo was already deleted (nothing changes).
 */
export async function tombstoneKPhoto(
  tx: any,
  input: { photoId: string; tenantId: string; reason: KPhotoDeleteReason; byRole: string; now: Date },
): Promise<{ deleted: boolean; storageKey: string | null }> {
  const [row] = await tx
    .select({ id: tutorKPhotos.id, storageKey: tutorKPhotos.storageKey, deletedAt: tutorKPhotos.deletedAt })
    .from(tutorKPhotos)
    .where(and(eq(tutorKPhotos.id, input.photoId), eq(tutorKPhotos.tenantId, input.tenantId)))
    .for("update")
    .limit(1);
  if (!row || row.deletedAt || !row.storageKey) return { deleted: false, storageKey: null };
  await tx
    .insert(tutorKPhotoObjectDeletions)
    .values({ tenantId: input.tenantId, storageKey: row.storageKey, reason: input.reason, nextAttemptAt: input.now })
    .onConflictDoNothing();
  await tx
    .update(tutorKPhotos)
    .set({ storageKey: null, deletedAt: input.now, deletedReason: input.reason, deletedByRole: input.byRole.slice(0, 32) })
    .where(eq(tutorKPhotos.id, row.id));
  return { deleted: true, storageKey: row.storageKey };
}

export interface KPhotoDrainStats {
  deleted: number;
  failed: number;
}

/** Delete queued objects. `keys` limits the pass to those keys (a guardian delete drains its own at once). */
export async function drainKPhotoObjectDeletions(
  db: any,
  store: KArtifactStore,
  options: { now?: Date; limit?: number; keys?: string[] } = {},
): Promise<KPhotoDrainStats> {
  const now = options.now ?? new Date();
  if (options.keys && options.keys.length === 0) return { deleted: 0, failed: 0 };
  const where = options.keys
    ? and(lte(tutorKPhotoObjectDeletions.nextAttemptAt, now), inArray(tutorKPhotoObjectDeletions.storageKey, options.keys))
    : lte(tutorKPhotoObjectDeletions.nextAttemptAt, now);
  const due = (await db
    .select()
    .from(tutorKPhotoObjectDeletions)
    .where(where)
    .orderBy(asc(tutorKPhotoObjectDeletions.nextAttemptAt))
    .limit(options.limit ?? SWEEP_BATCH)) as Array<typeof tutorKPhotoObjectDeletions.$inferSelect>;
  const stats: KPhotoDrainStats = { deleted: 0, failed: 0 };
  for (const task of due) {
    try {
      await db.transaction(async (tx:any) => {
        const checked = await tx.execute(sql`SELECT family_object_erase_allowed('scratch',${task.id}::uuid,${task.tenantId}::uuid) AS allowed`);
        if (!(Array.isArray(checked) ? checked : checked.rows)[0]?.allowed) throw new Error("artifact_under_legal_hold");
        await store.delete(task.storageKey);
        await tx.execute(sql`UPDATE family_deletion_objects SET confirmed_at=now()
          WHERE queue='scratch' AND task_id=${task.id}::uuid AND confirmed_at IS NULL`);
        await tx.delete(tutorKPhotoObjectDeletions).where(eq(tutorKPhotoObjectDeletions.id, task.id));
      });
      stats.deleted++;
    } catch {
      const attempts = task.attempts + 1;
      const backoff = Math.min(MAX_BACKOFF_MS, 60_000 * 2 ** Math.min(attempts, 20));
      await db
        .update(tutorKPhotoObjectDeletions)
        .set({ attempts, lastError: "storage_error", nextAttemptAt: new Date(now.getTime() + backoff) })
        .where(eq(tutorKPhotoObjectDeletions.id, task.id));
      stats.failed++;
    }
  }
  return stats;
}

export interface KPhotoSweepStats extends KPhotoDrainStats {
  expired: number;
  /** Rows the sweep could not tombstone this pass (e.g. a subject under an erasure fence). */
  skipped: number;
  inkExpired: number;
  inkHeld: number;
  inkSkipped: number;
}

/** One retention pass: expire photos and homework ink, then drain the queue. */
export async function runKPhotoRetentionSweep(
  db: any,
  store: KArtifactStore,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<KPhotoSweepStats> {
  const expiredRows = (await db
    .select({ id: tutorKPhotos.id, tenantId: tutorKPhotos.tenantId })
    .from(tutorKPhotos)
    .where(and(isNull(tutorKPhotos.deletedAt), lte(tutorKPhotos.expiresAt, now)))
    .orderBy(asc(tutorKPhotos.expiresAt))
    .limit(SWEEP_BATCH)) as Array<{ id: string; tenantId: string }>;
  let expired = 0;
  let skipped = 0;
  for (const row of expiredRows) {
    try {
      // One transaction per photo: one subject's erasure fence never blocks another's expiry.
      const result = await db.transaction((tx: any) =>
        tombstoneKPhoto(tx, { photoId: row.id, tenantId: row.tenantId, reason: "retention", byRole: "system", now }),
      );
      if (result.deleted) expired++;
    } catch {
      skipped++;
    }
  }
  const ink = await sweepHomeworkInkRetention(db, now, env);
  const drained = await drainKPhotoObjectDeletions(db, store, { now });
  return {
    expired,
    skipped,
    inkExpired: ink.expired,
    inkHeld: ink.held,
    inkSkipped: ink.skipped,
    ...drained,
  };
}

export interface KPhotoSweepLog {
  /** Called as (data, msg) by the sweep and as (msg, data) by @aivo/scheduling. */
  info(a: unknown, b?: unknown): void;
  error(a: unknown, b?: unknown): void;
}

/** Start the hourly fleet-safe sweep; returns a stop function. Not started under NODE_ENV=test. */
export async function startKPhotoRetentionSweep(db: any, store: KArtifactStore, log: KPhotoSweepLog): Promise<() => void> {
  const { createDrizzleAdvisoryLock, createDrizzleLedger, startSafeCron } = await import("@aivo/scheduling");
  const handle = startSafeCron({
    jobName: K_PHOTO_RETENTION_JOB,
    periodMs: K_PHOTO_RETENTION_PERIOD_MS,
    tickIntervalMs: 5 * 60 * 1000,
    lock: createDrizzleAdvisoryLock(db),
    ledger: createDrizzleLedger(db),
    log: log as never,
    run: async () => {
      const stats = await runKPhotoRetentionSweep(db, store);
      if (
        stats.expired ||
        stats.inkExpired ||
        stats.inkHeld ||
        stats.deleted ||
        stats.failed ||
        stats.skipped ||
        stats.inkSkipped
      ) {
        log.info({ job: K_PHOTO_RETENTION_JOB, ...stats }, "k photo retention sweep");
      }
      return {
        status: stats.failed || stats.skipped || stats.inkSkipped ? "partial" : "ok",
        sent: stats.deleted,
        failed: stats.failed + stats.skipped + stats.inkSkipped,
      };
    },
  });
  return () => handle.stop();
}
