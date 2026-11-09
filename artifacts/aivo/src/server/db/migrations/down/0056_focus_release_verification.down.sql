-- Down migration for 0056_focus_release_verification.
DROP INDEX IF EXISTS "focus_session_release_verified_idx";
--> statement-breakpoint
ALTER TABLE "focus_sessions" DROP COLUMN IF EXISTS "quarantined";
--> statement-breakpoint
ALTER TABLE "focus_sessions" DROP COLUMN IF EXISTS "release_attempts";
--> statement-breakpoint
ALTER TABLE "focus_sessions" DROP COLUMN IF EXISTS "release_verified_at";
--> statement-breakpoint
ALTER TABLE "focus_sessions" DROP COLUMN IF EXISTS "release_evidence";
--> statement-breakpoint
ALTER TABLE "focus_sessions" DROP COLUMN IF EXISTS "release_verified";
