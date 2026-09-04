-- ============================================================================
-- DOWN migration for journaled migration 0247_household_billing
-- Reverses: drizzle/0247_household_billing.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

-- Rollback analysis: purely additive forward migration (six standalone tables
-- with no inbound references from pre-0247 tables). Dropping them discards the
-- household billing accounts, per-learner subscription rows, the append-only
-- discount allocation ledger, persisted policy versions/tiers, and issued
-- price snapshots recorded while 0247 was live; the migrate-down runner
-- exports each table to JSONL first (destructive-exports.json), so the
-- rollback is lossless by default. Legacy learner_plan_assignments (the
-- pre-household model) are untouched, so entitlements and existing learner
-- plan access survive a rollback unchanged.
DROP INDEX IF EXISTS "billing_price_snapshots_attempt_unique";
--> statement-breakpoint
DROP INDEX IF EXISTS "billing_price_snapshots_learner_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "billing_price_snapshots_household_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "billing_price_snapshots";
--> statement-breakpoint
DROP INDEX IF EXISTS "household_discount_allocations_current_unique";
--> statement-breakpoint
DROP INDEX IF EXISTS "household_discount_allocations_learner_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "household_discount_allocations_household_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "household_discount_allocations";
--> statement-breakpoint
DROP INDEX IF EXISTS "household_discount_tiers_policy_from_unique";
--> statement-breakpoint
DROP INDEX IF EXISTS "household_discount_tiers_policy_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "household_discount_tiers";
--> statement-breakpoint
DROP INDEX IF EXISTS "household_discount_policies_version_unique";
--> statement-breakpoint
DROP TABLE IF EXISTS "household_discount_policies";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_subscriptions_item_live_unique";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_subscriptions_learner_live_unique";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_subscriptions_provider_sub_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_subscriptions_learner_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "learner_subscriptions_household_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_subscriptions";
--> statement-breakpoint
DROP INDEX IF EXISTS "household_billing_accounts_owner_active_unique";
--> statement-breakpoint
DROP INDEX IF EXISTS "household_billing_accounts_tenant_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "household_billing_accounts";
