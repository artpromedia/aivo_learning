-- B03 (frontend audit F04): homework correction, read and version contract.
--
-- Before this, correcting the subject on an uploaded page created a new
-- generic intake: the original upload, assignment id/version, recognized
-- questions and selected problem were all lost. This migration adds:
--   - homework_artifacts: the uploaded page itself, stored once, referenced
--     by every version, never edited by a correction, kept on cancel;
--   - homework_assignment_versions: one immutable row per version (1 = the
--     original upload) carrying subject, artifact ref, page index,
--     recognition and capture/recognition provenance;
--   - homework_assignments.current_version / artifact_id / cancelled_at;
--   - homework_status 'CANCELLED' (recoverable cancel);
--   - homework_intakes.assignment_id / assignment_version so learning-svc
--     intakes are BOUND to the assignment and corrections rebind the same
--     intake instead of creating a new generic one.

CREATE TABLE IF NOT EXISTS "homework_artifacts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE cascade,
  "mime_type" varchar(64),
  "sha256" varchar(80),
  "byte_size" integer,
  "storage" varchar(16) NOT NULL DEFAULT 'inline',
  "content_base64" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "homework_artifacts_learner_idx" ON "homework_artifacts" ("learner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "homework_assignment_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "assignment_id" uuid NOT NULL REFERENCES "homework_assignments"("id") ON DELETE cascade,
  "version" integer NOT NULL,
  "subject" varchar(64),
  "tutor_sku" varchar(100),
  "artifact_id" uuid REFERENCES "homework_artifacts"("id") ON DELETE set null,
  "page_index" integer NOT NULL DEFAULT 0,
  "recognition" jsonb NOT NULL DEFAULT '{}',
  "selected_problem" jsonb,
  "provenance" jsonb NOT NULL DEFAULT '{}',
  "created_by" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "homework_assignment_versions_uidx"
  ON "homework_assignment_versions" ("assignment_id", "version");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "homework_assignment_versions_assignment_idx"
  ON "homework_assignment_versions" ("assignment_id");
--> statement-breakpoint
ALTER TABLE "homework_assignments" ADD COLUMN IF NOT EXISTS "current_version" integer NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE "homework_assignments" ADD COLUMN IF NOT EXISTS "artifact_id" uuid;
--> statement-breakpoint
ALTER TABLE "homework_assignments" ADD COLUMN IF NOT EXISTS "cancelled_at" timestamptz;
--> statement-breakpoint
ALTER TYPE "homework_status" ADD VALUE IF NOT EXISTS 'CANCELLED';
--> statement-breakpoint
ALTER TABLE "homework_intakes" ADD COLUMN IF NOT EXISTS "assignment_id" uuid;
--> statement-breakpoint
ALTER TABLE "homework_intakes" ADD COLUMN IF NOT EXISTS "assignment_version" integer;
