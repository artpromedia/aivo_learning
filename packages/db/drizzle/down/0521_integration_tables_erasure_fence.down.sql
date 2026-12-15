-- ============================================================================
-- DOWN migration for journaled migration 0521_integration_tables_erasure_fence
-- Reverses: drizzle/0521_integration_tables_erasure_fence.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Removes the privacy-erasure fence from the three D20 tables. No data is
-- changed. Without the fence a roster sync or a provider sign-in can write
-- for a learner or user whose erasure is in progress.
-- ============================================================================
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "integration_family_notices";
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "roster_guardian_contacts";
DROP TRIGGER IF EXISTS "aivo_privacy_erasure_fence" ON "user_external_identities";
