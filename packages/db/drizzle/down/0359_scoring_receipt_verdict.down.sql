-- DOWN migration for journaled migration 0359_scoring_receipt_verdict
-- Reverses: drizzle/0359_scoring_receipt_verdict.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Dropping the column loses the needs_confirmation marker on receipts written
-- while 0359 was live; those rows revert to reading as their raw boolean
-- verdict. Roll forward again before trusting them as assessment evidence.
ALTER TABLE "tutor_scoring_receipts"
  DROP CONSTRAINT IF EXISTS "tutor_scoring_receipts_verdict_check";
--> statement-breakpoint
ALTER TABLE "tutor_scoring_receipts"
  DROP COLUMN IF EXISTS "verdict";
