ALTER TABLE "learners" ADD COLUMN "preferred_language" text;--> statement-breakpoint
ALTER TABLE "learners" ADD COLUMN "language_locked" boolean DEFAULT false NOT NULL;