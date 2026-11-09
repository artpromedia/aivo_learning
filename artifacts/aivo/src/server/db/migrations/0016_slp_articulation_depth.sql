ALTER TABLE "slp_trials" ADD COLUMN "cue_level" text DEFAULT 'independent' NOT NULL;
--> statement-breakpoint
ALTER TABLE "slp_trials" ADD COLUMN "error_type" text DEFAULT 'none' NOT NULL;
