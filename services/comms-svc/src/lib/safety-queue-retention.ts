/**
 * X13 (owner accepted the recommended default on 2026-11-15): sent rows of
 * the Speech Buddy hard-flag queue (`safety_hard_flag_queue`, 0411) are kept
 * for 1 year after their moderator page was made, then deleted.
 *
 * Only rows with `sent_at` set are touched: an unsent row is a flag whose
 * moderator page has not been made and is never deleted here, however old
 * (comms.safety-queue-resend keeps re-sending it and paging ops). The age is
 * measured from `sent_at`, not `queued_at`, so a flag that took long to
 * reach the moderator still keeps its full year after delivery.
 *
 * Scheduled daily as `comms.safety-queue-retention` (index.ts, registered in
 * @aivo/scheduling JOB_REGISTRY). The ai-svc pod-local /tmp copy is out of
 * scope: that volume was accepted as is.
 */
import { sql } from "drizzle-orm";
import type { JobOutcome } from "@aivo/scheduling";

export const SENT_ROW_RETENTION_DAYS = 365;
const DAY_MS = 86_400_000;

function countRows(result: unknown): number {
  if (Array.isArray(result)) return result.length;
  const rows = (result as { rows?: unknown[] } | null)?.rows;
  return Array.isArray(rows) ? rows.length : 0;
}

/** The instant before which a sent row is past retention. */
export function sentRowCutoff(now: Date): Date {
  return new Date(now.getTime() - SENT_ROW_RETENTION_DAYS * DAY_MS);
}

export async function runSafetyQueueRetention(
  db: { execute: (q: any) => Promise<unknown> },
  now: Date = new Date(),
): Promise<{ deleted: number; cutoff: Date }> {
  const cutoff = sentRowCutoff(now);
  const deleted = countRows(
    await db.execute(sql`
      DELETE FROM safety_hard_flag_queue
       WHERE sent_at IS NOT NULL
         AND sent_at < ${cutoff.toISOString()}::timestamptz
      RETURNING id`),
  );
  return { deleted, cutoff };
}

export async function runSafetyQueueRetentionOnce(db: any, now: () => Date = () => new Date()): Promise<JobOutcome> {
  const r = await runSafetyQueueRetention(db, now());
  return { status: "ok", sent: r.deleted, failed: 0 };
}
