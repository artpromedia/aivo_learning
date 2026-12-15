-- ============================================================================
-- DOWN migration for journaled migration 0513_support_tickets_case_number_and_sla
-- Reverses: drizzle/0513_support_tickets_case_number_and_sla.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- LOSSY: drops the case number (SUP-NNNNNN) and the first-response time of
-- every ticket, then the sequence that numbers them. migrate-down exports both
-- columns first (destructive-exports.json). A case number is a reference a
-- customer may already hold: applying 0513 again numbers the tickets afresh by
-- (created_at, id), which can give a ticket opened after the first apply a
-- different number. Restore the numbers from the export instead of relying on
-- the backfill.
-- ============================================================================

DROP INDEX IF EXISTS "idx_support_tickets_case_number";
ALTER TABLE "support_tickets"
  DROP COLUMN IF EXISTS "first_response_at",
  DROP COLUMN IF EXISTS "case_number";
DROP SEQUENCE IF EXISTS "support_ticket_number_seq";
