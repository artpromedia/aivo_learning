-- ADR 0009 §3/§6 — explicit assessment submission + transactional sync outbox,
-- and brain-state profile-revision pinning.
--
-- NOTE: drizzle-kit's diff also re-emitted tables/columns from the hand-
-- authored 0039–0043 migrations (stale meta snapshots). Those statements are
-- intentionally OMITTED here — the snapshot (0044_snapshot.json) now records
-- them, so future generates stop re-emitting. This file contains only the
-- assessment/brain changes.

CREATE TABLE IF NOT EXISTS "assessment_sync_outbox" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"assessment_id" text NOT NULL,
	"respondent_id" text NOT NULL,
	"respondent_role" text NOT NULL,
	"client_assessment_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp,
	"last_error" text,
	"delivered_at" timestamp,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "assessment_outbox_client_idx" ON "assessment_sync_outbox" USING btree ("client_assessment_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "assessment_outbox_status_idx" ON "assessment_sync_outbox" USING btree ("status","next_attempt_at");
--> statement-breakpoint
ALTER TABLE "learner_assessments" ADD COLUMN IF NOT EXISTS "respondent_relationship" text;
--> statement-breakpoint
ALTER TABLE "learner_assessments" ADD COLUMN IF NOT EXISTS "submitted_at" timestamp;
--> statement-breakpoint
ALTER TABLE "learner_assessments" ADD COLUMN IF NOT EXISTS "submission_version" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_assessments" ADD COLUMN IF NOT EXISTS "sync_status" text DEFAULT 'draft' NOT NULL;
--> statement-breakpoint
ALTER TABLE "learner_assessments" ADD COLUMN IF NOT EXISTS "sync_error" text;
--> statement-breakpoint
ALTER TABLE "learner_assessments" ADD COLUMN IF NOT EXISTS "synced_at" timestamp;
--> statement-breakpoint
ALTER TABLE "learner_assessments" ADD COLUMN IF NOT EXISTS "instrument_version" text;
--> statement-breakpoint
ALTER TABLE "learner_assessments" ADD COLUMN IF NOT EXISTS "locale" text;
--> statement-breakpoint
ALTER TABLE "brain_states" ADD COLUMN IF NOT EXISTS "learning_profile_revision_id" text;
--> statement-breakpoint
ALTER TABLE "brain_states" ADD COLUMN IF NOT EXISTS "learning_profile_version" integer;
--> statement-breakpoint
ALTER TABLE "brain_states" ADD COLUMN IF NOT EXISTS "bundle_snapshot_id" text;
