-- AIVO Evidence Program (M0/M4): cohort dimensions + pseudonymous retention keys
-- for the learner-experience analytics plane (extends 0053_learner_analytics).
--
-- Cohort dimensions are attached SERVER-side at intake as coarse closed enums:
-- profile/age_band/context are governed, device_class/input_method are session
-- capability hints, report_locale is request-resolved. All are nullable: an
-- unknown dimension stays NULL (never guessed), and the aggregation excludes a
-- null-dim event from any cell that requires it. session_key is a rotating
-- pseudonym the aggregation groups on instead of learner_id.
--
-- learning_cohort_keys maps a learner to a STABLE retention pseudonym
-- (cohort_key = HMAC(learner_id, retention_salt)), read only by the aggregation
-- job. Deleting a learner deletes their key row same-day, irreversibly breaking
-- longitudinal linkage.
ALTER TABLE "web_learner_events" ADD COLUMN IF NOT EXISTS "session_key" text;
--> statement-breakpoint
ALTER TABLE "web_learner_events" ADD COLUMN IF NOT EXISTS "age_band" text;
--> statement-breakpoint
ALTER TABLE "web_learner_events" ADD COLUMN IF NOT EXISTS "profile" text;
--> statement-breakpoint
ALTER TABLE "web_learner_events" ADD COLUMN IF NOT EXISTS "input_method" text;
--> statement-breakpoint
ALTER TABLE "web_learner_events" ADD COLUMN IF NOT EXISTS "report_locale" text;
--> statement-breakpoint
ALTER TABLE "web_learner_events" ADD COLUMN IF NOT EXISTS "device_class" text;
--> statement-breakpoint
ALTER TABLE "web_learner_events" ADD COLUMN IF NOT EXISTS "context" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "web_learner_events_session_idx" ON "web_learner_events" USING btree ("session_key","occurred_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "learning_cohort_keys" (
  "id" text PRIMARY KEY NOT NULL,
  "tenant_id" text NOT NULL,
  "learner_id" text NOT NULL,
  "cohort_key" text NOT NULL,
  "salt_epoch" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learning_cohort_keys_learner_idx" ON "learning_cohort_keys" USING btree ("learner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learning_cohort_keys_cohort_idx" ON "learning_cohort_keys" USING btree ("cohort_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learning_cohort_keys_tenant_idx" ON "learning_cohort_keys" USING btree ("tenant_id");
