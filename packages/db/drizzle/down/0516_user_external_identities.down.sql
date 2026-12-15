-- ============================================================================
-- DOWN migration for journaled migration 0516_user_external_identities
-- Reverses: drizzle/0516_user_external_identities.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- LOSSY: drops user_external_identities (which provider account was verified
-- as which user) and sso_oauth_transactions (sign-ins in progress).
-- migrate-down exports the identity bindings first (destructive-exports.json);
-- without them every learner and teacher who signs in through Clever or Google
-- has to be verified and bound again. The sign-in transactions are not
-- exported: each is single use, expires within minutes and holds a PKCE code
-- verifier, which does not belong in an export file. A sign-in in progress
-- fails and the user starts again. identity-svc's provider sign-in routes must
-- be rolled back with it.
-- ============================================================================

DROP INDEX IF EXISTS "idx_sso_oauth_transactions_expires";
DROP TABLE IF EXISTS "sso_oauth_transactions";
DROP INDEX IF EXISTS "idx_user_external_identities_user";
DROP INDEX IF EXISTS "uq_user_external_identities_active";
DROP TABLE IF EXISTS "user_external_identities";
