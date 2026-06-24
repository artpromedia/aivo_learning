-- SEC (invite hardening): single-use invite token (sha256 hash of a raw token
-- that is emailed, never stored) + a TTL on the parent-initiated team invites.
-- The accept-invite endpoint uses these to (a) accept exactly the invite a
-- token addresses and (b) refuse expired invites — closing the email-only
-- acceptance path. Nullable so existing rows and the auto-accept path remain
-- valid; populated for every new pending invite.
ALTER TABLE "learner_teachers" ADD COLUMN IF NOT EXISTS "token_hash" varchar(128);--> statement-breakpoint
ALTER TABLE "learner_teachers" ADD COLUMN IF NOT EXISTS "expires_at" timestamp;--> statement-breakpoint
ALTER TABLE "learner_caregivers" ADD COLUMN IF NOT EXISTS "token_hash" varchar(128);--> statement-breakpoint
ALTER TABLE "learner_caregivers" ADD COLUMN IF NOT EXISTS "expires_at" timestamp;--> statement-breakpoint
ALTER TABLE "learner_therapists" ADD COLUMN IF NOT EXISTS "token_hash" varchar(128);--> statement-breakpoint
ALTER TABLE "learner_therapists" ADD COLUMN IF NOT EXISTS "expires_at" timestamp;
