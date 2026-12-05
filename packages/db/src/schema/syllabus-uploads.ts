/**
 * Teacher syllabus uploads (family-svc teacher pipeline).
 *
 * One row per file a teacher uploaded via the retired POST
 * /api/family/teacher/syllabus (DV5 removed it; teacher uploads now go
 * through the curriculum workspace). The GET list still reads these rows.
 * The file body lives in object storage (S3/Hetzner or a local dir in dev);
 * this row is the durable record the teacher-facing list reads, plus the
 * deterministic subject-alignment result computed at upload time:
 *
 *   alignment: [{ subject, tutorId, tutorName, confidence, matchedTerms }]
 *   status:    "aligned" (>=1 subject matched) | "stored" (nothing matched)
 *
 * Distinct from term_syllabi (learner-scoped, ai-svc-parsed scope & sequence):
 * this table is teacher-scoped document storage + tutor-subject matching.
 * Mirrors migration 0144_syllabus_uploads.sql.
 */
import { pgTable, uuid, varchar, integer, jsonb, timestamp, index } from "drizzle-orm/pg-core";
import { users } from "./users.js";
import { tenants } from "./tenants.js";

export const syllabusUploads = pgTable(
  "syllabus_uploads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    teacherUserId: uuid("teacher_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    filename: varchar("filename", { length: 255 }).notNull(),
    contentType: varchar("content_type", { length: 128 }).notNull(),
    storageKey: varchar("storage_key", { length: 512 }).notNull(),
    bytes: integer("bytes").notNull().default(0),
    /** [{ subject, tutorId, tutorName, confidence, matchedTerms }] — [] when nothing matched. */
    alignment: jsonb("alignment").notNull().default([]),
    status: varchar("status", { length: 24 }).notNull().default("stored"),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("syllabus_uploads_teacher_idx").on(t.teacherUserId, t.uploadedAt)],
);
