-- ============================================================================
-- DOWN migration for journaled migration 0378_sales_orders_fulfillment
-- Reverses: drizzle/0378_sales_orders_fulfillment.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops every order (with its commercial authorization record)
-- and every fulfillment step outcome. The rows are exported first
-- (drizzle/down/destructive-exports.json). What fulfillment already created
-- elsewhere is NOT undone: tenants it created, enterprise_contracts rows and
-- their seat/term changes, seat_pools rows, tenant subscriptions and
-- school_deployments stay, and their audit rows in
-- admin_audit_log / audit_events stay. Pending sales.fulfillment.step rows in
-- adaptive_event_outbox will dead-letter (their order no longer exists).
-- ============================================================================
ALTER TABLE "sales_deals" DROP CONSTRAINT IF EXISTS "sales_deals_base_order_fk";
DROP TRIGGER IF EXISTS "sales_fulfillment_requires_authorization" ON "sales_fulfillment_steps";
DROP FUNCTION IF EXISTS "sales_fulfillment_requires_authorization"();
DROP TABLE IF EXISTS "sales_fulfillment_steps";
DROP TABLE IF EXISTS "sales_orders";
