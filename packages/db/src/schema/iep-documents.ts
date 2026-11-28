import {
  pgTable, uuid, varchar, text, timestamp, boolean, integer, jsonb, index, uniqueIndex,
} from "drizzle-orm/pg-core";
import { learners } from "./learners.js";

/**
 * Canonical IEP source-document pipeline (WS7) — owned by assessment-svc.
 *
 * `iep_source_documents` is the ONE durable record of an uploaded IEP source
 * file (PDF / image scan / text). Bytes live in object storage under
 * `storage_key` (S3 or the local dev dir — see
 * services/assessment-svc/src/lib/iep-document-storage.ts); they are stored
 * ONLY after a mandatory clean malware verdict, so `scan_status` is "clean"
 * for every live row — "infected"/"pending_scan"/"scan_failed" exist in the
 * vocabulary for parity with the platform scan lifecycle and for tombstones,
 * but an unverified upload is never stored (fail-closed, 503 av_unavailable).
 * Downloads stream through authorized assessment-svc routes only and require
 * scan_status=clean; `deleted_at` + scan_status "deleted" tombstone a purged
 * document (object removed first).
 *
 * Retention: `retention_mode` "transient_delete" purges the source object as
 * soon as its ingestion review is finalized; "retain_30d" keeps it until
 * `retain_until`. `legal_hold` suspends every deletion path.
 *
 * `iep_ingestions`/`iep_ingestion_items` mirror the web-local review tables
 * (apps/web/src/server/db/schema/iep.ts) so the accept/edit/reject review UX
 * is preserved — BUT `source_document_id` is a real FK to the stored source
 * document, replacing the web path's fabricated `sourceRef` "blob://" URIs
 * that pointed at nothing. Finalize marks the review done; the draft IEP
 * profile itself stays web-local (see the WS7 notes in
 * services/assessment-svc/src/routes/iep-documents.ts).
 */

export const iepSourceDocuments = pgTable(
  "iep_source_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    uploadedBy: uuid("uploaded_by"),
    privateFamily: boolean("private_family").notNull().default(false),
    /** Sanitized display name — never used in storage paths. */
    fileName: varchar("file_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 128 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: varchar("sha256", { length: 64 }).notNull(),
    storageKey: varchar("storage_key", { length: 512 }).notNull(),
    // pending_scan | clean | infected | scan_failed | deleted
    scanStatus: varchar("scan_status", { length: 16 }).notNull().default("pending_scan"),
    scanAttempts: integer("scan_attempts").notNull().default(0),
    lastScanAt: timestamp("last_scan_at", { withTimezone: true }),
    // pending | complete | skipped | no_text | ocr_required | unavailable
    // (encrypted/active-content PDFs are rejected with 422 BEFORE storage, so
    // "encrypted"/"active_content" never appear on live rows; "skipped" is the
    // pre-widening legacy value). Plain varchar — no CHECK constraint.
    extractionStatus: varchar("extraction_status", { length: 16 }).notNull().default("pending"),
    // transient_delete | retain_30d
    retentionMode: varchar("retention_mode", { length: 20 }).notNull().default("transient_delete"),
    retainUntil: timestamp("retain_until", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
    /** N5: the document row is the durable deletion task and retains its locator. */
    deletionStatus: varchar("deletion_status", { length: 16 }).notNull().default("pending"),
    deletionAttempts: integer("deletion_attempts").notNull().default(0),
    deletionNextRetryAt: timestamp("deletion_next_retry_at", { withTimezone: true }),
    deletionLastError: varchar("deletion_last_error", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("iep_source_documents_tenant_learner_idx").on(t.tenantId, t.learnerId),
    uniqueIndex("iep_source_documents_storage_key_uidx").on(t.storageKey),
    index("iep_source_documents_scan_status_idx").on(t.scanStatus),
  ],
);

export const iepIngestions = pgTable(
  "iep_ingestions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /** The REAL stored source document — replaces the legacy fabricated sourceRef. */
    sourceDocumentId: uuid("source_document_id")
      .references(() => iepSourceDocuments.id)
      .notNull(),
    sourceFileName: varchar("source_file_name", { length: 255 }).notNull().default(""),
    status: varchar("status", { length: 16 }).notNull().default("review"), // review | done | failed
    overallConfidence: integer("overall_confidence").notNull().default(0), // 0–100
    /** Web-local draft iep_profiles id recorded at finalize (informational pointer). */
    draftProfileId: varchar("draft_profile_id", { length: 64 }).notNull().default(""),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    index("iep_ingestions_tenant_learner_idx").on(t.tenantId, t.learnerId),
    index("iep_ingestions_source_document_idx").on(t.sourceDocumentId),
  ],
);

/** One extracted candidate (goal/service/accommodation/present-level) awaiting human decision. */
export const iepIngestionItems = pgTable(
  "iep_ingestion_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id"),
    ingestionId: uuid("ingestion_id")
      .references(() => iepIngestions.id)
      .notNull(),
    kind: varchar("kind", { length: 24 }).notNull(), // goal | service | accommodation | present_level
    text: text("text").notNull(),
    confidence: varchar("confidence", { length: 8 }).notNull().default("medium"), // high | medium | low
    smart: jsonb("smart").notNull().default({}), // {specific,measurable,achievable,relevant,timeBound}
    flag: text("flag").notNull().default(""),
    sourceStart: integer("source_start").notNull().default(0),
    sourceEnd: integer("source_end").notNull().default(0),
    decision: varchar("decision", { length: 12 }).notNull().default("pending"), // pending | accepted | amended | rejected
    editedText: text("edited_text").notNull().default(""),
    decidedBy: uuid("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("iep_ingestion_items_ingestion_idx").on(t.ingestionId)],
);

