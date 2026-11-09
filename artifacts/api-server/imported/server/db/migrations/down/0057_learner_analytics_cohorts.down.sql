-- Down migration for 0057_learner_analytics_cohorts.
DROP TABLE IF EXISTS "learning_cohort_keys";
--> statement-breakpoint
DROP INDEX IF EXISTS "web_learner_events_session_idx";
--> statement-breakpoint
ALTER TABLE "web_learner_events" DROP COLUMN IF EXISTS "context";
--> statement-breakpoint
ALTER TABLE "web_learner_events" DROP COLUMN IF EXISTS "device_class";
--> statement-breakpoint
ALTER TABLE "web_learner_events" DROP COLUMN IF EXISTS "report_locale";
--> statement-breakpoint
ALTER TABLE "web_learner_events" DROP COLUMN IF EXISTS "input_method";
--> statement-breakpoint
ALTER TABLE "web_learner_events" DROP COLUMN IF EXISTS "profile";
--> statement-breakpoint
ALTER TABLE "web_learner_events" DROP COLUMN IF EXISTS "age_band";
--> statement-breakpoint
ALTER TABLE "web_learner_events" DROP COLUMN IF EXISTS "session_key";
