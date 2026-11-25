/**
 * Kindergarten artifact follow-ups (migration 0449; R15 / R6 of
 * docs/learner-experience/backend-contract-response.md).
 *
 * Owner: tutor-svc. Neighbours of `tutor_k_step_answers` (0401): the same
 * tenant + learner columns, no foreign keys (an erasure deletes children
 * explicitly, never by cascade) and the same erasure-fence trigger.
 *
 *   tutor_k_photos            — one row per kindergarten photo a learner
 *                               captured on a draw step, under the
 *                               guardian's `k_photo_capture` consent. The
 *                               bytes (EXIF and every other metadata block
 *                               stripped) live in the scratch pad's private
 *                               object store; the row holds the key, never
 *                               the bytes. `expires_at` is capture + the
 *                               retention period (K_PHOTO_RETENTION_DAYS,
 *                               default 90). A deleted photo keeps its row
 *                               as a tombstone with `storage_key` NULL.
 *                               Never scored, never sent to a model.
 *   tutor_k_artifact_reviews  — an adult's review of one unscored
 *                               kindergarten artifact answer (a drawing, a
 *                               recording or a photo): a note and a "seen"
 *                               mark, one row per (answer, reviewer). Never
 *                               a score, never mastery, never evidence
 *                               beyond "an adult reviewed this".
 *   tutor_k_photo_object_deletions — the durable queue of photo objects
 *                               to delete from storage (guardian delete,
 *                               retention expiry, learner erasure). Keys
 *                               only; a row is removed once its object is
 *                               confirmed gone.
 */
import { boolean, check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/** The consent ledger (`consents.consent_type`) purpose a kindergarten photo needs. */
export const K_PHOTO_CAPTURE_CONSENT_TYPE = "k_photo_capture" as const;

/** Why a photo's bytes were deleted. */
export const TUTOR_K_PHOTO_DELETE_REASONS = ["guardian_deleted", "retention"] as const;
export type TutorKPhotoDeleteReason = (typeof TUTOR_K_PHOTO_DELETE_REASONS)[number];

/** Why a stored object is queued for deletion: a kindergarten photo (guardian delete, retention, erasure) or a replaced homework ink revision (`superseded`, 0454). */
export const TUTOR_K_PHOTO_OBJECT_DELETE_REASONS = ["guardian_deleted", "retention", "erasure", "superseded"] as const;

/** The artifact kinds an adult can review. */
export const TUTOR_K_REVIEW_ARTIFACT_KINDS = ["ink", "voice", "photo"] as const;

/** The relationships that may review a kindergarten artifact (the canonical resolver's names). */
export const TUTOR_K_REVIEWER_RELATIONSHIPS = ["guardian", "teacher", "therapist"] as const;

export const tutorKPhotos = pgTable(
  "tutor_k_photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** The `k_lesson` tutor_sessions row the photo was captured in. */
    sessionId: uuid("session_id").notNull(),
    stepId: varchar("step_id", { length: 200 }).notNull(),
    /** Private object key (scratch-pad store); NULL once the photo is deleted. */
    storageKey: text("storage_key"),
    /** image/jpeg | image/png — sniffed from the bytes, not the client's claim. */
    contentType: varchar("content_type", { length: 32 }).notNull(),
    byteSize: integer("byte_size").notNull(),
    /** SHA-256 hex of the stored (metadata-stripped) bytes. */
    sha256: varchar("sha256", { length: 64 }).notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    /** The `consents` row that authorized the capture. */
    consentRecordId: uuid("consent_record_id").notNull(),
    capturedByRole: varchar("captured_by_role", { length: 32 }).notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedReason: varchar("deleted_reason", { length: 24 }),
    deletedByRole: varchar("deleted_by_role", { length: 32 }),
  },
  (t) => [
    index("idx_tutor_k_photos_learner").on(t.tenantId, t.learnerId, t.capturedAt),
    index("idx_tutor_k_photos_expiry").on(t.expiresAt).where(sql`${t.deletedAt} IS NULL`),
    check("chk_tutor_k_photos_deleted", sql`(${t.deletedAt} IS NULL) = (${t.storageKey} IS NOT NULL)`),
    check("chk_tutor_k_photos_reason", sql`${t.deletedReason} IS NULL OR ${t.deletedReason} IN ('guardian_deleted', 'retention')`),
  ],
);
export type TutorKPhotoRow = typeof tutorKPhotos.$inferSelect;
export type NewTutorKPhotoRow = typeof tutorKPhotos.$inferInsert;

export const tutorKArtifactReviews = pgTable(
  "tutor_k_artifact_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** The tutor_k_step_answers row whose kept artifact was reviewed. */
    answerId: uuid("answer_id").notNull(),
    sessionId: uuid("session_id").notNull(),
    stepId: varchar("step_id", { length: 200 }).notNull(),
    artifactKind: varchar("artifact_kind", { length: 8 }).notNull(),
    /** SHA-256 hex of the canonical artifactRef: how "open by artifactRef" finds the row. */
    artifactKey: varchar("artifact_key", { length: 64 }).notNull(),
    /** The adult's users.id (never a subject column: a reviewer is not the learner). */
    reviewerId: uuid("reviewer_id").notNull(),
    reviewerRelationship: varchar("reviewer_relationship", { length: 16 }).notNull(),
    seen: boolean("seen").notNull().default(false),
    /** The adult's note, at most 1000 characters. Never logged, never audited verbatim. */
    note: text("note"),
    revision: integer("revision").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_tutor_k_artifact_reviews_reviewer").on(t.answerId, t.reviewerId),
    index("idx_tutor_k_artifact_reviews_learner").on(t.tenantId, t.learnerId, t.artifactKey),
    index("idx_tutor_k_artifact_reviews_session").on(t.sessionId),
    check("chk_tutor_k_artifact_reviews_kind", sql`${t.artifactKind} IN ('ink', 'voice', 'photo')`),
    check("chk_tutor_k_artifact_reviews_relationship", sql`${t.reviewerRelationship} IN ('guardian', 'teacher', 'therapist')`),
    check("chk_tutor_k_artifact_reviews_note", sql`${t.note} IS NULL OR char_length(${t.note}) <= 1000`),
    check("chk_tutor_k_artifact_reviews_content", sql`${t.seen} OR ${t.note} IS NOT NULL`),
  ],
);
export type TutorKArtifactReviewRow = typeof tutorKArtifactReviews.$inferSelect;
export type NewTutorKArtifactReviewRow = typeof tutorKArtifactReviews.$inferInsert;

export const tutorKPhotoObjectDeletions = pgTable(
  "tutor_k_photo_object_deletions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    storageKey: text("storage_key").notNull(),
    reason: varchar("reason", { length: 24 }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    /** A closed error class (`storage_error`), never a message. */
    lastError: varchar("last_error", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_tutor_k_photo_object_deletions_key").on(t.storageKey),
    index("idx_tutor_k_photo_object_deletions_due").on(t.nextAttemptAt),
    check("chk_tutor_k_photo_object_deletions_reason", sql`${t.reason} IN ('guardian_deleted', 'retention', 'erasure', 'superseded')`),
  ],
);
export type TutorKPhotoObjectDeletionRow = typeof tutorKPhotoObjectDeletions.$inferSelect;
