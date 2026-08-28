-- Education contexts (CTX delta): normalized learner-subject-program
-- records + the schedule-rhythm canonical column.
--
-- learners.subject_source_policies ({"<subject>": "school"|"home"}) stays
-- the fast-path map and remains authoritative where it is sufficient.
-- This table exists ONLY for what that map cannot represent: co-op /
-- virtual-program / private-tutor providers, multiple providers per
-- subject, primary-versus-supplemental authority, per-record confirmation,
-- and effective-dated transitions. Rows are written exclusively by the
-- education-context projection service (assessment submission or the
-- canonical context editor) — never by an assistant tool and never as a
-- second education-context profile.

ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "schedule_rhythm" varchar(24);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "learner_subject_programs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "subject" varchar(64) NOT NULL,
  -- school | home | co_op | virtual_program | private_tutor | other
  "provider_kind" varchar(24) NOT NULL,
  -- Free display name for the provider (co-op name, program name, tutor).
  "provider_name" varchar(255),
  -- school | district | parent | co_op | virtual_program | private_tutor | jurisdiction
  "curriculum_authority" varchar(32) NOT NULL,
  -- primary | supplemental
  "authority_role" varchar(16) DEFAULT 'primary' NOT NULL,
  -- unconfirmed | confirmed | disputed
  "confirmation_status" varchar(16) DEFAULT 'unconfirmed' NOT NULL,
  "confirmed_by" uuid REFERENCES "users"("id"),
  "confirmed_at" timestamp with time zone,
  -- Effective-dated transitions: NULL effective_to = currently in force.
  "effective_from" date,
  "effective_to" date,
  -- The assessment submission / context update that produced this row.
  "source_kind" varchar(24) DEFAULT 'assessment' NOT NULL,
  "source_ref" varchar(128),
  "notes" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_subject_programs_learner_idx"
  ON "learner_subject_programs" ("learner_id", "subject");
--> statement-breakpoint
-- At most one LIVE primary program per (learner, subject): supplemental
-- providers coexist; a second primary must end-date or demote the first
-- (the hybrid conflict flow), never silently coexist.
CREATE UNIQUE INDEX IF NOT EXISTS "learner_subject_programs_live_primary_uq"
  ON "learner_subject_programs" ("learner_id", "subject")
  WHERE "authority_role" = 'primary' AND "effective_to" IS NULL;
