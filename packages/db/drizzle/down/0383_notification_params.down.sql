-- ============================================================================
-- DOWN migration for journaled migration 0383_notification_params
-- Reverses: drizzle/0383_notification_params.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
-- Non-destructive to core rows: drops only the nullable params column;
-- title/body fallbacks keep rendering.
-- ============================================================================

ALTER TABLE "parent_in_app_notifications" DROP COLUMN IF EXISTS "params";
