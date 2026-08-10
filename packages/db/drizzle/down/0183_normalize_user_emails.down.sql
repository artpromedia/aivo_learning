-- ============================================================================
-- DOWN migration for journaled migration 0183_normalize_user_emails
-- Reverses: drizzle/0183_normalize_user_emails.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- IRREVERSIBLE: the forward migration ran a data UPDATE on "users" that
-- lowercased email addresses; the original casing was not captured. Restore
-- path: restore affected rows from a backup taken before the forward
-- migration. Email addresses are case-insensitive per RFC handling in every
-- consumer of this column, so remaining lowercased is behaviorally neutral.
-- (structural change below is fully reversed)
-- ============================================================================

DROP INDEX IF EXISTS "users_email_lower_idx";
