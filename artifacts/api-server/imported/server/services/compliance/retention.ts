/**
 * Data-retention sweep (PROMPT 3 / SOC 2). Idempotent purge of the TRANSIENT data stores past their
 * retention window — the event spine (`event_log`) and analytics egress (`analytics_egress`). The
 * tamper-evident **audit chain is deliberately retained** (FERPA 7-yr access record); deleting it
 * would break the hash chain and the legal record, so erasure of audit rows is out of scope here.
 *
 * Safe to run repeatedly (a cron/job entry point); returns how many rows it reclaimed.
 */
import { lt } from "drizzle-orm";
import type { Db } from "../../db/client";
import { eventLog, analyticsEgress } from "../../db/schema";

export const EVENT_RETENTION_DAYS = Number(process.env.EVENT_RETENTION_DAYS ?? 90);
export const EGRESS_RETENTION_DAYS = Number(process.env.EGRESS_RETENTION_DAYS ?? 180);

export interface RetentionResult { eventLogPurged: number; egressPurged: number; auditRetained: true; }

/** Purge transient rows older than their retention window. Audit is never purged. */
export async function retentionSweep(db: Db, now: Date = new Date()): Promise<RetentionResult> {
  const eventCutoff = new Date(now.getTime() - EVENT_RETENTION_DAYS * 86_400_000);
  const egressCutoff = new Date(now.getTime() - EGRESS_RETENTION_DAYS * 86_400_000);

  const events = await db.delete(eventLog).where(lt(eventLog.occurredAt, eventCutoff)).returning({ id: eventLog.id });
  const egress = await db.delete(analyticsEgress).where(lt(analyticsEgress.createdAt, egressCutoff)).returning({ id: analyticsEgress.id });

  return { eventLogPurged: events.length, egressPurged: egress.length, auditRetained: true };
}
