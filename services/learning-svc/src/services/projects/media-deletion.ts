/**
 * Physical deletion of project media (learner_media_deletion_tasks).
 *
 * Tasks are queued in the same transaction as the decision that makes the
 * bytes unwanted: learner erasure (N5 subscriber), an explicit media delete,
 * a rejected upload, or an upload that finished after its learner was erased.
 * Only a confirmed delete — or an object already absent — completes a task.
 * Failures retry with exponential backoff; after MAX_ATTEMPTS the task moves
 * to `review` (an operator decides) and never silently disappears.
 */
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { learnerMediaDeletionTasks as tasks } from "@aivo/db";
import type { MediaStorage } from "./media-storage.js";

export const MEDIA_DELETION_MAX_ATTEMPTS = 8;
/** The background drain's job name (its fleet-wide advisory lock and ledger key). */
export const MEDIA_DELETION_DRAIN_JOB = "project-media-deletion-drain";

export function deletionBackoffMs(attempts: number): number {
  return Math.min(6 * 3_600_000, 60_000 * 2 ** Math.max(0, attempts - 1));
}

export async function queueMediaDeletion(tx: any, tenantId: string, storageKey: string, reason: "erasure" | "media_deleted" | "upload_after_erasure" | "upload_rejected") {
  await tx.insert(tasks).values({ tenantId, storageKey, reason }).onConflictDoNothing();
}

export async function drainMediaDeletionTasksOnce(
  db: any,
  storage: MediaStorage,
  opts: { limit?: number; now?: Date } = {},
): Promise<{ deleted: number; absent: number; retried: number; review: number }> {
  const now = opts.now ?? new Date();
  const stats = { deleted: 0, absent: 0, retried: 0, review: 0 };
  const due = await db
    .select({ id: tasks.id })
    .from(tasks)
    // Due-ness is judged on the DATABASE clock unless a caller pins `now`:
    // next_retry_at defaults to now() at microsecond precision, and a JS Date
    // truncated to the millisecond would skip a task queued in the same
    // millisecond (and app/DB clock skew would delay or advance every task).
    .where(and(eq(tasks.status, "pending"), lte(tasks.nextRetryAt, opts.now ?? sql`now()`)))
    .orderBy(asc(tasks.nextRetryAt))
    .limit(Math.max(1, Math.min(opts.limit ?? 50, 500)));
  for (const { id } of due) {
    await db.transaction(async (tx: any) => {
      const [task] = await tx
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, id), eq(tasks.status, "pending")))
        .for("update", { skipLocked: true });
      if (!task) return;
      try {
        const checked = await tx.execute(sql`SELECT family_object_erase_allowed('media',${task.id}::uuid,${task.tenantId}::uuid) AS allowed`);
        if (!(Array.isArray(checked) ? checked : checked.rows)[0]?.allowed) {
          await tx.update(tasks).set({nextRetryAt:new Date(now.getTime()+300000),lastError:"legal_hold"}).where(eq(tasks.id,id));
          return;
        }
        const outcome = await storage.delete(task.storageKey);
        await tx.update(tasks).set({ status: "deleted", completedAt: new Date(), attempts: task.attempts + 1, lastError: null }).where(eq(tasks.id, id));
        stats[outcome === "deleted" ? "deleted" : "absent"]++;
      } catch (err) {
        const attempts = task.attempts + 1;
        const review = attempts >= MEDIA_DELETION_MAX_ATTEMPTS;
        await tx
          .update(tasks)
          .set({
            attempts,
            status: review ? "review" : "pending",
            lastError: String((err as Error)?.message ?? err).slice(0, 300),
            nextRetryAt: new Date(now.getTime() + deletionBackoffMs(attempts)),
          })
          .where(eq(tasks.id, id));
        stats[review ? "review" : "retried"]++;
      }
    });
  }
  return stats;
}
