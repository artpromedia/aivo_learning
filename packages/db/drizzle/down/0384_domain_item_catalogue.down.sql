-- ============================================================================
-- DOWN migration for journaled migration 0384_domain_item_catalogue
-- Reverses: drizzle/0384_domain_item_catalogue.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Non-destructive to core rows: drops only the catalogue index and the four
-- nullable metadata columns; every item, version, status, payload and
-- answer key is untouched.
-- ============================================================================

DROP INDEX IF EXISTS "idx_domain_items_catalogue";
ALTER TABLE "domain_items" DROP COLUMN IF EXISTS "surface";
ALTER TABLE "domain_items" DROP COLUMN IF EXISTS "sub_domain";
ALTER TABLE "domain_items" DROP COLUMN IF EXISTS "grade";
ALTER TABLE "domain_items" DROP COLUMN IF EXISTS "subject";
