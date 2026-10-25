-- DOWN migration for journaled migration 0342_impersonation_revocation
-- Reverses: drizzle/0342_impersonation_revocation.sql
-- LOSSY: revocation stamps are dropped. Rolled-back code never reads them
-- (it treated a stopped session's token as valid until imp_exp).
ALTER TABLE "impersonation_sessions" DROP COLUMN IF EXISTS "revoked_at";
