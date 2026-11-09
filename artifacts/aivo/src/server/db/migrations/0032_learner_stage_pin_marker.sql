-- Device sign-in chooser must surface a returning learner even when their stage
-- PIN is stored in identity-svc (authoritative topology) and the local
-- learners.pin_hash is therefore NULL. Add a store-agnostic marker set by every
-- PIN-write path; the chooser filters on this instead of pin_hash.
ALTER TABLE "learners" ADD COLUMN IF NOT EXISTS "stage_pin_set_at" timestamptz;--> statement-breakpoint
-- Backfill: any learner that already has a LOCAL pin_hash has a PIN set.
UPDATE "learners" SET "stage_pin_set_at" = COALESCE("stage_pin_set_at", "updated_at") WHERE "pin_hash" IS NOT NULL AND "stage_pin_set_at" IS NULL;
