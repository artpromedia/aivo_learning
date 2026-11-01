-- ============================================================================
-- DOWN migration for journaled migration 0368_sped_family_requests
-- Reverses: drizzle/0368_sped_family_requests.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- DESTRUCTIVE: drops every family request and its history. Export first.
-- ============================================================================
DROP TABLE IF EXISTS "sped_family_request_events";
--> statement-breakpoint
DROP TABLE IF EXISTS "sped_family_requests";
