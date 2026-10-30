-- DOWN migration for journaled migration 0361_tutor_surface_operations
-- Reverses: drizzle/0361_tutor_surface_operations.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Dropping the table loses replay protection for in-flight client retries:
-- a retry after the drop mints a second receipt. Scoring receipts
-- themselves are untouched.
DROP TABLE IF EXISTS "tutor_surface_operations";
