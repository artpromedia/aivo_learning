-- ============================================================================
-- DOWN migration for journaled migration 0499_learner_intervener_assignments
-- Reverses: drizzle/0499_learner_intervener_assignments.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Stops if any assignment exists: the rows are the record of which intervener
-- had access to which learner, and when. Settle them first.
-- ============================================================================
DO $$
DECLARE n bigint := 0;
BEGIN
  IF to_regclass('public.learner_intervener_assignments') IS NOT NULL THEN
    SELECT count(*) INTO n FROM public.learner_intervener_assignments;
  END IF;
  IF n > 0 THEN
    RAISE EXCEPTION '0499 down: % intervener assignments exist; they would be lost', n;
  END IF;
END $$;
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_intervener_assignment_current(uuid, uuid);
--> statement-breakpoint
DROP TABLE IF EXISTS "learner_intervener_assignments";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_intervener_assignment_guard();
