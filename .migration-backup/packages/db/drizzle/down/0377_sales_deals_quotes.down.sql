-- ============================================================================
-- DOWN migration for journaled migration 0377_sales_deals_quotes
-- Reverses: drizzle/0377_sales_deals_quotes.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Requires 0378 to be rolled back first (sales_orders references both tables).
-- DESTRUCTIVE: drops every deal and quote revision. The rows are exported
-- first (drizzle/down/destructive-exports.json). The sales.* audit rows in
-- admin_audit_log and the operation_receipts rows are untouched, and the
-- lead_submissions rows the deals belonged to are not modified.
-- ============================================================================
DROP TRIGGER IF EXISTS "sales_quotes_guard" ON "sales_quotes";
DROP FUNCTION IF EXISTS "sales_quotes_guard"();
DROP TABLE IF EXISTS "sales_quotes";
DROP TABLE IF EXISTS "sales_deals";
