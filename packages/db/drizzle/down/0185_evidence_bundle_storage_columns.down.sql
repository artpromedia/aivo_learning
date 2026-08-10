-- ============================================================================
-- DOWN migration for journaled migration 0185_evidence_bundle_storage_columns
-- Reverses: drizzle/0185_evidence_bundle_storage_columns.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the additive WORM-storage columns. Data loss on rollback is the
-- recorded S3 URI and retention date per bundle (the mirrored objects
-- themselves are untouched). NOTE: rolling back re-opens the schema/SQL
-- drift — the nightly evidence insert and compliance selects fail again
-- until the schema code is also reverted.
-- ============================================================================

ALTER TABLE "evidence_bundles" DROP COLUMN IF EXISTS "storage_uri";
ALTER TABLE "evidence_bundles" DROP COLUMN IF EXISTS "retention_until";
