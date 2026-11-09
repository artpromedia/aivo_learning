-- Teacher syllabus uploads (family-svc teacher pipeline).
-- One durable row per file uploaded via POST /api/family/teacher/syllabus, with the
-- deterministic tutor-subject alignment computed at upload time. The file body lives
-- in object storage (storage_key); this row backs the teacher's upload list.
-- Distinct from term_syllabi (learner-scoped scope-&-sequence parsing).

CREATE TABLE IF NOT EXISTS "syllabus_uploads" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid REFERENCES "tenants"("id"),
  "teacher_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "filename" varchar(255) NOT NULL,
  "content_type" varchar(128) NOT NULL,
  "storage_key" varchar(512) NOT NULL,
  "bytes" integer NOT NULL DEFAULT 0,
  "alignment" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" varchar(24) NOT NULL DEFAULT 'stored',
  "uploaded_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "syllabus_uploads_teacher_idx" ON "syllabus_uploads" ("teacher_user_id","uploaded_at");
