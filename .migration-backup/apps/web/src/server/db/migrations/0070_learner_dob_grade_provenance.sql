ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "date_of_birth" date;
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "grade_source" text;
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "grade_school_year" text;
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "grade_rule_version" text;
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "grade_needs_confirmation" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "schooling_mode" text;
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "postal_code" text;
--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "country" text;
--> statement-breakpoint
ALTER TABLE "learners" ADD CONSTRAINT "learners_grade_source_check" CHECK ("grade_source" IS NULL OR "grade_source" IN ('suggested_auto', 'suggested_confirmed', 'parent_selected', 'parent_override', 'legacy_band', 'legacy_default'));
