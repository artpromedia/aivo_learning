import type { JobOutcome } from "@aivo/scheduling";

/**
 * The historical shared table has no per-record class, approved agreement,
 * hold coordination or externally verified archive receipt. Keep the scheduler
 * compatible while the audit owner supplies a reviewed disposition adapter.
 */
export async function runAuditRetentionOnce(_db: unknown): Promise<JobOutcome> {
  return { status: "ok", sent: 0, failed: 0 };
}
