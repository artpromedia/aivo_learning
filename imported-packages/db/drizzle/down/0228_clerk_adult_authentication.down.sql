-- Down for 0228_clerk_adult_authentication.
--
-- Restores the pre-Clerk shape. The identity_links index swap is reversed by
-- recreating the old (provider, external_id) unique; that recreation fails if
-- two issuers hold the same (provider, external_id) pair — resolve such rows
-- (they can only be provider='clerk' test/staging remnants) before rolling
-- back. Dropping the added columns is safe: legacy code never reads them.
DROP INDEX IF EXISTS "identity_links_provider_issuer_external_uq";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "identity_links_provider_external_uq" ON "identity_links" ("provider","external_id");
--> statement-breakpoint
ALTER TABLE "identity_links" DROP COLUMN IF EXISTS "issuer";
--> statement-breakpoint
ALTER TABLE "identity_links" DROP COLUMN IF EXISTS "status";
--> statement-breakpoint
ALTER TABLE "identity_links" DROP COLUMN IF EXISTS "migration_source";
--> statement-breakpoint
DROP TABLE IF EXISTS "user_contact_methods";
--> statement-breakpoint
DROP TABLE IF EXISTS "clerk_webhook_events";
--> statement-breakpoint
DROP TABLE IF EXISTS "clerk_migration_ledger";
--> statement-breakpoint
ALTER TABLE "tenants" DROP CONSTRAINT IF EXISTS "tenants_auth_provider_check";
--> statement-breakpoint
ALTER TABLE "tenants" DROP COLUMN IF EXISTS "auth_provider";
