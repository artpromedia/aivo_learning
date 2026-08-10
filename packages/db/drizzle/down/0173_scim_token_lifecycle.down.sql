-- ============================================================================
-- DOWN migration for journaled migration 0173_scim_token_lifecycle
-- Reverses: drizzle/0173_scim_token_lifecycle.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

ALTER TABLE "scim_tokens" DROP COLUMN IF EXISTS "scope";

ALTER TABLE "scim_tokens" DROP COLUMN IF EXISTS "expires_at";

ALTER TABLE "scim_tokens" DROP COLUMN IF EXISTS "fingerprint";

ALTER TABLE "scim_tokens" DROP COLUMN IF EXISTS "last_source_ip";

ALTER TABLE "scim_tokens" DROP COLUMN IF EXISTS "superseded_by";

ALTER TABLE "scim_tokens" DROP COLUMN IF EXISTS "scheduled_revoke_at";

ALTER TABLE "scim_tokens" DROP COLUMN IF EXISTS "revoke_reason";

ALTER TABLE "scim_tokens" DROP COLUMN IF EXISTS "revoke_emergency";
