-- ============================================================================
-- DOWN migration for journaled migration 0289_c07_sped_consent_version_content_hash
-- Reverses: drizzle/0289_c07_sped_consent_version_content_hash.sql
-- Hand-written (C07 fix round 1); reviewed against the generator's conventions.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: one nullable column. Dropping it loses the content pin
-- captured at request time for consents requested while 0289 was live (the
-- rows themselves and their plan/version ids are untouched); the migrate-down
-- runner exports those rows to JSONL first (destructive-exports.json), so the
-- rollback is lossless by default. Without the pin the resolver falls back to
-- id-only staleness, exactly the pre-0289 behaviour.
ALTER TABLE "sped_consents" DROP COLUMN IF EXISTS "version_content_hash";
