/**
 * R15 — durable sweep-cursor persistence (billing_job_cursors).
 *
 * A budgeted keyset sweep that restarts from the beginning every run never
 * reaches the tail of a population larger than its budget. These helpers
 * persist where a truncated sweep stopped so the next scheduled run resumes
 * there, and count completed full passes (`sweepEpoch`) so a dashboard can
 * tell "no drift found" from "has never finished a pass".
 */
import { eq, sql } from "drizzle-orm";
import { billingJobCursors } from "@aivo/db";

export interface JobCursorState {
  cursor: string | null;
  sweepEpoch: number;
}

export async function loadJobCursor(db: any, jobName: string): Promise<JobCursorState> {
  const [row] = await db
    .select({ cursor: billingJobCursors.cursor, sweepEpoch: billingJobCursors.sweepEpoch })
    .from(billingJobCursors)
    .where(eq(billingJobCursors.jobName, jobName))
    .limit(1);
  if (!row) return { cursor: null, sweepEpoch: 0 };
  return { cursor: row.cursor ? String(row.cursor) : null, sweepEpoch: Number(row.sweepEpoch ?? 0) };
}

/**
 * Record where the sweep stopped. `cursor: null` means the pass COMPLETED —
 * the next run starts fresh and the epoch advances.
 */
export async function saveJobCursor(
  db: any,
  jobName: string,
  cursor: string | null,
): Promise<void> {
  await db
    .insert(billingJobCursors)
    .values({
      jobName,
      cursor,
      sweepEpoch: cursor === null ? 1 : 0,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: billingJobCursors.jobName,
      set: {
        cursor,
        ...(cursor === null
          ? { sweepEpoch: sql`${billingJobCursors.sweepEpoch} + 1` }
          : {}),
        updatedAt: new Date(),
      },
    });
}
