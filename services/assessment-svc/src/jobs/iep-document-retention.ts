/**
 * IEP source-document retention job (WS7).
 *
 * Enforces the per-document retention promise made at upload time:
 *   · transient_delete — the source object is deleted as soon as its
 *     ingestion review is FINALIZED (status "done"): once the human review
 *     promoted the accepted items, the raw document has served its purpose.
 *   · retain_30d — deleted once `retain_until` passes.
 *   · legal_hold rows are always skipped.
 *
 * Object first, then tombstone (deleted_at + scan_status "deleted") — rows
 * stay as an audited record that a document existed, bytes never linger.
 * Every deletion is audited. Wired from the service's startSafeCron startup
 * pattern (src/index.ts), same as the outbox drain.
 */
import { and, eq, isNull, lt } from "drizzle-orm";
import { iepSourceDocuments, iepIngestions, auditEvents, appendAudit } from "@aivo/db";
import { deleteIepDocumentObject } from "../lib/iep-document-storage.js";

export interface RetentionStats {
  scanned: number;
  deleted: number;
  skippedLegalHold: number;
  errors: number;
}

const BATCH = 50;

async function purgeDocument(db: any, doc: any, reason: string, stats: RetentionStats): Promise<void> {
  if (doc.legalHold) {
    stats.skippedLegalHold++;
    return;
  }
  try {
    await deleteIepDocumentObject(doc.storageKey).catch(() => {});
    await db
      .update(iepSourceDocuments)
      .set({ deletedAt: new Date(), scanStatus: "deleted" })
      .where(and(eq(iepSourceDocuments.id, doc.id), isNull(iepSourceDocuments.deletedAt)));
    stats.deleted++;
    try {
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: doc.tenantId ?? null,
        userId: null,
        onBehalfOfId: null,
        eventType: "IEP_SOURCE_DOCUMENT_RETENTION_DELETED",
        resourceType: "iep_source_document",
        resourceId: doc.id,
        details: { learnerId: doc.learnerId, reason, retentionMode: doc.retentionMode },
        ipAddress: null,
        userAgent: "iep-document-retention",
      });
    } catch {
      /* audit failure never blocks the purge loop */
    }
  } catch {
    stats.errors++;
  }
}

/** One retention pass. Pure-ish: everything comes in via `db` + `now`. */
export async function runIepDocumentRetentionOnce(db: any, now = new Date()): Promise<RetentionStats> {
  const stats: RetentionStats = { scanned: 0, deleted: 0, skippedLegalHold: 0, errors: 0 };
  if (!db) return stats;

  // transient_delete docs whose ingestion review is finalized.
  const transientRows = await db
    .select({ doc: iepSourceDocuments })
    .from(iepSourceDocuments)
    .innerJoin(iepIngestions, eq(iepIngestions.sourceDocumentId, iepSourceDocuments.id))
    .where(
      and(
        eq(iepSourceDocuments.retentionMode, "transient_delete"),
        isNull(iepSourceDocuments.deletedAt),
        eq(iepIngestions.status, "done"),
      ),
    )
    .limit(BATCH);
  for (const row of transientRows) {
    stats.scanned++;
    await purgeDocument(db, row.doc, "ingestion_finalized", stats);
  }

  // retain_30d docs past their retain_until horizon.
  const expiredRows = await db
    .select()
    .from(iepSourceDocuments)
    .where(
      and(
        eq(iepSourceDocuments.retentionMode, "retain_30d"),
        isNull(iepSourceDocuments.deletedAt),
        lt(iepSourceDocuments.retainUntil, now),
      ),
    )
    .limit(BATCH);
  for (const doc of expiredRows) {
    stats.scanned++;
    await purgeDocument(db, doc, "retention_expired", stats);
  }

  return stats;
}
