-- DOWN migration for journaled migration 0337_discount_redemption_lifecycle
-- Reverses: drizzle/0337_discount_redemption_lifecycle.sql
-- LOSSY for reservation lifecycle rows (export first if an audit trail of
-- in-flight discount reservations must be retained): rolled-back code
-- consumes redemption slots at redeem time and never reads this table.
DROP INDEX IF EXISTS "billing_discount_reservations_session_uq";
--> statement-breakpoint
DROP INDEX IF EXISTS "billing_discount_reservations_sweep_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "billing_discount_reservations_user_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "billing_discount_reservations_code_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "billing_discount_reservations";
