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

/** Kept for one calendar year after sent_at (not 365 days: a leap year is 366). */
export const SENT_ROW_RETENTION_YEARS = 1;

function countRows(result: unknown): number {
  if (Array.isArray(result)) return result.length;
  const rows = (result as { rows?: unknown[] } | null)?.rows;
  return Array.isArray(rows) ? rows.length : 0;
}

/**
 * The instant before which a sent row is past retention: the same UTC
 * calendar date and time one year before `now`. A 29 February `now` maps to
 * 28 February (as Postgres's `- interval '1 year'` does), the earlier of
 * the two candidates, so no row is ever deleted before a full year.
 */
export function sentRowCutoff(now: Date): Date {
  const cutoff = new Date(now.getTime());
  cutoff.setUTCFullYear(now.getUTCFullYear() - SENT_ROW_RETENTION_YEARS);
  // 29 Feb -> 1 Mar rolled over: step back to the last day of February.
  if (cutoff.getUTCMonth() !== now.getUTCMonth()) cutoff.setUTCDate(0);
  return cutoff;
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
