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
import {
  and,
  asc,
  eq,
  isNull,
  isNotNull,
  lt,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import {
  iepSourceDocuments,
  iepIngestions,
  auditEvents,
  appendAudit,
} from "@aivo/db";
import { deleteIepDocumentObject } from "../lib/iep-document-storage.js";

export interface RetentionStats {
  scanned: number;
  deleted: number;
  skippedLegalHold: number;
  errors: number;
}

const BATCH = 50;

/** Closed operational error classes; object locators/credentials never enter diagnostics. */
export function deletionErrorClass(error: unknown): string {
  const e = error as {
    name?: string;
    code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  if (e?.name === "AbortError" || e?.name === "TimeoutError")
    return "storage_timeout";
  if (
    ["AccessDenied", "EACCES", "EPERM"].includes(e?.name ?? e?.code ?? "") ||
    e?.$metadata?.httpStatusCode === 403
  )
    return "storage_denied";
  return "storage_unavailable";
}

/** The source-document row IS the durable retry task; never discard its locator on failure. */
export async function deleteIepDocumentDurably(
  db: any,
  documentId: string,
  now = new Date(),
  remove: (key: string) => Promise<void> = deleteIepDocumentObject,
  verifyCompleted = false,
): Promise<"completed" | "held" | "retrying" | "review"> {
  return db.transaction(async (tx: any) => {
    const [doc] = await tx
      .select()
      .from(iepSourceDocuments)
      .where(eq(iepSourceDocuments.id, documentId))
      .for("update");
    if (!doc) return "completed";
    // Lock serializes legal-hold updates, other retention workers and governance erasure.
    if (doc.legalHold) return "held";
    if (doc.deletionStatus === "completed" && !verifyCompleted) return "completed";
    // Migration 0322's historical tombstones still retain the original key.
    // Reissue the idempotent physical delete before certifying completion.
    // Exhausted/failed attempts remain an operator review rather than looping.
    const historicalTombstone =
      doc.deletedAt && doc.deletionAttempts === 0 && !doc.deletionLastError;
    if (doc.deletionStatus === "review" && !historicalTombstone)
      return "review";
    if (doc.deletionNextRetryAt && doc.deletionNextRetryAt > now)
      return "retrying";
    const attempts = doc.deletionAttempts + 1;
    try {
      await remove(doc.storageKey);
    } catch (error) {
      const status = attempts >= 8 ? "review" : "retrying";
      await tx
        .update(iepSourceDocuments)
        .set({
          deletionStatus: status,
          deletionAttempts: attempts,
          deletionLastError: deletionErrorClass(error),
          deletionNextRetryAt:
            status === "review"
              ? null
              : new Date(
                  now.getTime() +
                    Math.min(86_400_000, 30_000 * 2 ** (attempts - 1)),
                ),
        })
        .where(eq(iepSourceDocuments.id, doc.id));
      return status;
    }
    await tx
      .update(iepSourceDocuments)
      .set({
        deletedAt: doc.deletedAt ?? now,
        scanStatus: "deleted",
        deletionStatus: "completed",
        deletionAttempts: attempts,
        deletionLastError: null,
        deletionNextRetryAt: null,
      })
      .where(eq(iepSourceDocuments.id, doc.id));
    return "completed";
  });
}

async function purgeDocument(
  db: any,
  doc: any,
  reason: string,
  stats: RetentionStats,
  now: Date,
): Promise<void> {
  try {
    const status = await deleteIepDocumentDurably(db, doc.id, now);
    if (status === "held") {
      stats.skippedLegalHold++;
      return;
    }
    if (status !== "completed") {
      stats.errors++;
      return;
    }
    stats.deleted++;
    try {
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: doc.tenantId ?? null,
        userId: null,
        onBehalfOfId: null,
        eventType: "IEP_SOURCE_DOCUMENT_RETENTION_DELETED",
        resourceType: "iep_source_document",
        resourceId: doc.id,
        details: {
          learnerId: doc.learnerId,
          reason,
          retentionMode: doc.retentionMode,
        },
        ipAddress: null,
        userAgent: "iep-document-retention",
      });
    } catch {
      /* the confirmed physical deletion remains confirmed */
    }
  } catch {
    stats.errors++;
  }
}

function retryEligible(now: Date) {
  return and(
    eq(iepSourceDocuments.legalHold, false),
    ne(iepSourceDocuments.deletionStatus, "review"),
    or(
      isNull(iepSourceDocuments.deletionNextRetryAt),
      lte(iepSourceDocuments.deletionNextRetryAt, now),
    ),
  );
}

/** One retention pass. Pure-ish: everything comes in via `db` + `now`. */
export async function runIepDocumentRetentionOnce(
  db: any,
  now = new Date(),
): Promise<RetentionStats> {
  const stats: RetentionStats = {
    scanned: 0,
    deleted: 0,
    skippedLegalHold: 0,
    errors: 0,
  };
  if (!db) return stats;

  // Holds are excluded before batch limiting so they cannot starve recovery.
  // Preserve the operational count without selecting them for deletion.
  const [held] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(iepSourceDocuments)
    .where(
      and(
        eq(iepSourceDocuments.legalHold, true),
        isNull(iepSourceDocuments.deletedAt),
        or(
          and(
            eq(iepSourceDocuments.retentionMode, "retain_30d"),
            lt(iepSourceDocuments.retainUntil, now),
          ),
          and(
            eq(iepSourceDocuments.retentionMode, "transient_delete"),
            sql`EXISTS (SELECT 1 FROM ${iepIngestions} WHERE ${iepIngestions.sourceDocumentId} = ${iepSourceDocuments.id} AND ${iepIngestions.status} = 'done')`,
          ),
        ),
      ),
    );
  stats.skippedLegalHold = Number(held?.count ?? 0);

  // Failed/unconfirmed writes and process crashes keep their locators here.
  // The row lock waits out an in-flight confirmed write before deleting.
  const recoveryRows = await db
    .select()
    .from(iepSourceDocuments)
    .where(
      and(
        eq(iepSourceDocuments.legalHold, false),
        or(
          isNull(iepSourceDocuments.deletionNextRetryAt),
          lte(iepSourceDocuments.deletionNextRetryAt, now),
        ),
        or(
          eq(iepSourceDocuments.deletionStatus, "retrying"),
          and(
            isNotNull(iepSourceDocuments.deletedAt),
            eq(iepSourceDocuments.deletionStatus, "review"),
            eq(iepSourceDocuments.deletionAttempts, 0),
            isNull(iepSourceDocuments.deletionLastError),
          ),
          and(
            isNull(iepSourceDocuments.deletedAt),
            eq(iepSourceDocuments.extractionStatus, "upload_pending"),
            lt(
              iepSourceDocuments.createdAt,
              new Date(now.getTime() - 3_600_000),
            ),
          ),
        ),
      ),
    )
    .orderBy(asc(iepSourceDocuments.createdAt))
    .limit(BATCH);
  for (const doc of recoveryRows) {
    stats.scanned++;
    await purgeDocument(db, doc, "unconfirmed_object_write", stats, now);
  }

  // transient_delete docs whose ingestion review is finalized.
  const transientRows = await db
    .select({ doc: iepSourceDocuments })
    .from(iepSourceDocuments)
    .innerJoin(
      iepIngestions,
      eq(iepIngestions.sourceDocumentId, iepSourceDocuments.id),
    )
    .where(
      and(
        eq(iepSourceDocuments.retentionMode, "transient_delete"),
        retryEligible(now),
        isNull(iepSourceDocuments.deletedAt),
        eq(iepIngestions.status, "done"),
      ),
    )
    .orderBy(asc(iepSourceDocuments.createdAt))
    .limit(BATCH);
  const seen = new Set<string>();
  for (const row of transientRows) {
    if (seen.has(row.doc.id)) continue;
    seen.add(row.doc.id);
    stats.scanned++;
    await purgeDocument(db, row.doc, "ingestion_finalized", stats, now);
  }

  // retain_30d docs past their retain_until horizon.
  const expiredRows = await db
    .select()
    .from(iepSourceDocuments)
    .where(
      and(
        eq(iepSourceDocuments.retentionMode, "retain_30d"),
        retryEligible(now),
        isNull(iepSourceDocuments.deletedAt),
        lt(iepSourceDocuments.retainUntil, now),
      ),
    )
    .orderBy(asc(iepSourceDocuments.createdAt))
    .limit(BATCH);
  for (const doc of expiredRows) {
    stats.scanned++;
    await purgeDocument(db, doc, "retention_expired", stats, now);
  }

  return stats;
}
