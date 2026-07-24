ALTER TABLE "iep_goals" ADD COLUMN "criteria" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "iep_goals" ADD COLUMN "review_cadence" text DEFAULT 'quarterly' NOT NULL;--> statement-breakpoint
ALTER TABLE "iep_goals" ADD COLUMN "responsible" text DEFAULT '' NOT NULL;