-- ============================================================================
-- DOWN migration for journaled migration 0518_roster_guardian_contacts_and_family_notices
-- Reverses: drizzle/0518_roster_guardian_contacts_and_family_notices.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- LOSSY: drops integration_family_notices (which family was told that a
-- district system shares roster data, and whether the notice was sent) and
-- roster_guardian_contacts (guardian names, emails and phone numbers imported
-- from the roster provider). migrate-down exports both first
-- (destructive-exports.json); the export holds personal data and is handled as
-- such. Without the notice rows and their idempotency keys a later re-apply
-- would send every family its notice a second time, so restore the notices
-- from the export before the next sync. Notices are dropped first: they
-- reference the contacts.
-- ============================================================================

DROP INDEX IF EXISTS "idx_integration_family_notices_tenant";
DROP TABLE IF EXISTS "integration_family_notices";
DROP INDEX IF EXISTS "idx_roster_guardian_contacts_learner";
DROP INDEX IF EXISTS "uq_roster_guardian_contacts_pair";
DROP TABLE IF EXISTS "roster_guardian_contacts";
