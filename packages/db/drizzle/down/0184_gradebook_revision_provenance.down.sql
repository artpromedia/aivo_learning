-- ============================================================================
-- DOWN migration for journaled migration 0184_gradebook_revision_provenance
-- Reverses: drizzle/0184_gradebook_revision_provenance.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the additive provenance columns. Data loss on rollback is the
-- provenance itself (which did not exist before this migration); no
-- gradebook content is touched. NOTE: rolling back re-opens the schema/SQL
-- drift — drizzle-mapped columns with no backing SQL — so every
-- gradebook_entries insert and bare select fails again until the schema
-- code is also reverted.
-- ============================================================================

ALTER TABLE "gradebook_entries" DROP COLUMN IF EXISTS "brain_state_id";
ALTER TABLE "gradebook_entries" DROP COLUMN IF EXISTS "brain_version";
ALTER TABLE "gradebook_entries" DROP COLUMN IF EXISTS "brain_approval_status";
ALTER TABLE "gradebook_entries" DROP COLUMN IF EXISTS "profile_revision_id";
