-- ============================================================================
-- DOWN migration for journaled migration 0487_home_school_daily_sheets
-- Reverses: drizzle/0487_home_school_daily_sheets.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every stored daily sheet. Back the table up before
-- rolling back anywhere sheets were written.
-- ============================================================================
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "home_school_daily_sheets";
--> statement-breakpoint
DROP POLICY IF EXISTS "home_school_daily_sheets_tenant" ON "home_school_daily_sheets";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "home_school_daily_sheets_guard" ON "home_school_daily_sheets";
--> statement-breakpoint
DROP TABLE IF EXISTS "home_school_daily_sheets";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_home_school_daily_sheet_guard();
