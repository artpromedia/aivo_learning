-- Down migration for 0229_session_auth_context.sql: drop the session
-- authentication-context columns. Sessions revert to minting context-free
-- access tokens (no sid/amr/acr/auth_time preservation on refresh).
ALTER TABLE "sessions" DROP COLUMN IF EXISTS "mfa_at";
--> statement-breakpoint
ALTER TABLE "sessions" DROP COLUMN IF EXISTS "authenticated_at";
--> statement-breakpoint
ALTER TABLE "sessions" DROP COLUMN IF EXISTS "acr";
--> statement-breakpoint
ALTER TABLE "sessions" DROP COLUMN IF EXISTS "amr";
--> statement-breakpoint
ALTER TABLE "sessions" DROP COLUMN IF EXISTS "provider";
