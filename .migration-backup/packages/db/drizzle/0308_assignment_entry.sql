-- D05 assigned / homework entry (design handoff §15/§16, Closure Pack D05):
-- assignment versioning (immutable version rows; attempts stay bound to the
-- version they were started under), due_at+tz, withdraw, the durable
-- completion ledger, and the homework intake confirm flow.
ALTER TABLE "teacher_lesson_assignments"
  ADD COLUMN IF NOT EXISTS "version" integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "objective_snapshot" jsonb,
  ADD COLUMN IF NOT EXISTS "due_at" timestamptz,
  ADD COLUMN IF NOT EXISTS "due_tz" text,
  ADD COLUMN IF NOT EXISTS "withdrawn_at" timestamptz;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "teacher_assignment_versions" (
  "assignment_id" uuid NOT NULL REFERENCES "teacher_lesson_assignments"("id"),
  "version" integer NOT NULL,
  "objective_snapshot" jsonb NOT NULL,
  "due_at" timestamptz,
  "due_tz" text,
  "change_reason" text,
  "changed_by" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "teacher_assignment_versions_pk" PRIMARY KEY ("assignment_id", "version")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "assignment_completion_ledger" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "assignment_id" uuid NOT NULL REFERENCES "teacher_lesson_assignments"("id"),
  "assignment_version" integer NOT NULL,
  "learner_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "answered" integer NOT NULL,
  "total" integer NOT NULL,
  "completed_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_assignment_ledger_once" ON "assignment_completion_ledger" ("assignment_id", "assignment_version", "learner_id", "session_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "assignment_ledger_learner_idx" ON "assignment_completion_ledger" ("learner_id", "assignment_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "homework_intakes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "detected_subject" text,
  "tutor_slug" text,
  "objective_guess" jsonb,
  "confidence" numeric,
  "status" text NOT NULL DEFAULT 'pending',
  "confirmed_objective" jsonb,
  "confirmed_by" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "confirmed_at" timestamptz,
  CONSTRAINT "homework_intakes_status_chk" CHECK ("status" IN ('pending','confirmed','rejected'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "homework_intakes_learner_idx" ON "homework_intakes" ("learner_id", "status");
