-- DOWN migration for journaled migration 0341_email_suppressions
-- Reverses: drizzle/0341_email_suppressions.sql
-- LOSSY: recorded bounces, spam complaints and unsubscribes are dropped
-- (destructive-exports.json exports them first). Rolled-back code never reads
-- the table, so suppressed recipients would start receiving mail again; the
-- providers' own suppression lists still block bounced addresses.
DROP INDEX IF EXISTS "email_suppressions_address_category_uidx";
--> statement-breakpoint
DROP TABLE IF EXISTS "email_suppressions";
