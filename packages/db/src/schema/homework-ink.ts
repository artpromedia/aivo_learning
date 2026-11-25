/**
 * The learner's ink on a confirmed homework question (migration 0454;
 * "Homework ink" in docs/learner-experience/backend-contract-response.md).
 *
 * Owner: tutor-svc. One row per (homework session, item): the learner's
 * drawing or handwritten working on that question, at its latest revision.
 * The vector strokes (`homework-ink/1` JSON) live in the scratch pad's
 * private object store under the same key scheme as kindergarten ink and
 * photos (`scratch-pad/<tenant>/<learner>/hw-ink-<id>/ink-r<revision>.json`);
 * the row keeps the key, the digest and the shape only, never the strokes.
 *
 * The row is the artifact a learner-work/v1 `ink` reference names:
 * `{ kind: "ink", scratchPadSessionId: id, artifactId: id, artifactRevision:
 * revision }`. It is bound to the homework session (the attempt) and to the
 * question revision it was drawn for, and a revision only moves forward.
 *
 * Neighbours of `tutor_k_photos` (0449): tenant + learner columns, no foreign
 * keys (erasure deletes rows explicitly, never by cascade), the erasure-fence
 * trigger. A replaced revision's object is queued for deletion in
 * `tutor_k_photo_object_deletions` (reason `superseded`); learner erasure
 * queues the live object (reason `erasure`).
 */
import { check, index, integer, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const homeworkWorkInks = pgTable(
  "homework_work_inks",
  {
    /** `hwink_<uuid>`: also the artifactRef's `scratchPadSessionId` and `artifactId`. */
    id: varchar("id", { length: 48 }).primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** The homework session (the attempt) the ink belongs to. */
    sessionId: uuid("session_id").notNull(),
    assignmentId: uuid("assignment_id").notNull(),
    itemNumber: varchar("item_number", { length: 64 }).notNull(),
    /** The C2 coaching item id of the confirmed question the ink was drawn for. */
    questionId: varchar("question_id", { length: 300 }).notNull(),
    /** The question revision (C18) the ink was drawn for. */
    questionRevision: integer("question_revision").notNull(),
    /** The ink's own revision: 1 on the first save, +1 on each change. */
    revision: integer("revision").notNull().default(1),
    /** Private object key (scratch-pad store) of this revision's strokes. */
    storageKey: text("storage_key").notNull(),
    contentType: varchar("content_type", { length: 32 }).notNull(),
    byteSize: integer("byte_size").notNull(),
    /** `sha256:<hex>` of the canonical stored strokes: an identical retry is a replay. */
    contentDigest: varchar("content_digest", { length: 71 }).notNull(),
    strokeCount: integer("stroke_count").notNull(),
    pointCount: integer("point_count").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    /** `learner` or `adult` (an adult acting for the learner). */
    savedByRole: varchar("saved_by_role", { length: 16 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_homework_work_inks_item").on(t.sessionId, t.itemNumber),
    index("idx_homework_work_inks_learner").on(t.tenantId, t.learnerId),
    check("chk_homework_work_inks_revision", sql`${t.revision} >= 1 AND ${t.questionRevision} >= 1`),
    check("chk_homework_work_inks_role", sql`${t.savedByRole} IN ('learner', 'adult')`),
  ],
);
export type HomeworkWorkInkRow = typeof homeworkWorkInks.$inferSelect;
export type NewHomeworkWorkInkRow = typeof homeworkWorkInks.$inferInsert;
