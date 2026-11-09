-- DOWN migration for journaled migration 0362_receipt_confirmation_columns
-- Reverses: drizzle/0362_receipt_confirmation_columns.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Dropping these columns orphans confirmation receipts from their originals
-- (the rows remain, with verdict 'confirmed') and loses the durable serve
-- pin on receipts written while 0362 was live. Roll forward again before
-- trusting confirmation lineage.
DROP INDEX IF EXISTS "tutor_scoring_receipts_confirms_uq";
--> statement-breakpoint
ALTER TABLE "tutor_scoring_receipts" DROP COLUMN IF EXISTS "confirmed_by_role";
--> statement-breakpoint
ALTER TABLE "tutor_scoring_receipts" DROP COLUMN IF EXISTS "confirmed_by";
--> statement-breakpoint
ALTER TABLE "tutor_scoring_receipts" DROP COLUMN IF EXISTS "confirms_receipt_id";
--> statement-breakpoint
ALTER TABLE "tutor_scoring_receipts" DROP COLUMN IF EXISTS "served_surface_id";
