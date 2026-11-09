-- ============================================================================
-- DOWN migration for journaled migration 0375_web_handoffs
-- Reverses: drizzle/0375_web_handoffs.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops every web hand-off and its completion outcome. The rows
-- are exported first (drizzle/down/destructive-exports.json). The receipts in
-- operation_receipts and the audit rows in audit_events are untouched.
-- ============================================================================
DROP TABLE IF EXISTS "web_handoffs";
