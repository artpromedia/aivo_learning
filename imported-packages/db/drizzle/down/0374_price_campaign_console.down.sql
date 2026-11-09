-- ============================================================================
-- DOWN migration for journaled migration 0374_price_campaign_console
-- Reverses: drizzle/0374_price_campaign_console.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops the price campaign lifecycle records (version, plan and
-- channel eligibility, provider sync outcome, publish/revoke attribution).
-- The rows are exported first (drizzle/down/destructive-exports.json).
--
-- FAIL CLOSED: without this table the coupon rows it governed would lose
-- their plan/channel restrictions and stay evaluable by checkout. Every
-- coupon owned by a campaign is therefore deactivated BEFORE the table is
-- dropped, so a rollback can only stop discounts, never widen them. The
-- coupon rows, reservations and the redemption ledger are otherwise kept.
-- ============================================================================
UPDATE "billing_coupons" SET "active" = false
WHERE "code" IN (SELECT "code" FROM "billing_price_campaigns");
--> statement-breakpoint
DROP TABLE IF EXISTS "billing_price_campaigns";
