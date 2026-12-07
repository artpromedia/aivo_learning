-- ============================================================================
-- DOWN migration for journaled migration 0509_platform_safety_moderator_grants
-- Reverses: drizzle/0509_platform_safety_moderator_grants.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Stops while any grant exists, open or revoked: dropping the table would
-- lose the record of who could read children's disclosure words and when.
-- ============================================================================
DO $$
DECLARE kept bigint := 0;
BEGIN
  SELECT count(*) INTO kept FROM public.platform_safety_moderator_grants;
  IF kept > 0 THEN
    RAISE EXCEPTION '0509 down: % safety moderator grants exist; their history would be lost', kept;
  END IF;
END $$;
--> statement-breakpoint
DROP TABLE IF EXISTS "platform_safety_moderator_grants";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_moderator_grant_guard();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_active_platform_admin(uuid);
