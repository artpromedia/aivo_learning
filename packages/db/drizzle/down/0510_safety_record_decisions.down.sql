-- ============================================================================
-- DOWN migration for journaled migration 0510_safety_record_decisions
-- Reverses: drizzle/0510_safety_record_decisions.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Stops while any keep decision exists: dropping the table would lose who
-- kept an abuse disclosure past its date, and why. Decision dates alone are
-- recomputed by the next sweep, so they are dropped.
-- ============================================================================
DO $$
DECLARE kept bigint := 0;
BEGIN
  SELECT count(*) INTO kept FROM public.safety_record_keep_decisions;
  IF kept > 0 THEN
    RAISE EXCEPTION '0510 down: % keep decisions exist; the record of why those abuse disclosures were kept would be lost', kept;
  END IF;
END $$;
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_destroy_abuse_disclosure_at_decision(uuid, uuid);
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_keep_abuse_disclosure(uuid, uuid, text, text, timestamptz);
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_record_custodian(public.learner_adult_alerts, uuid, text);
--> statement-breakpoint
DROP TABLE IF EXISTS "safety_record_keep_decisions";
--> statement-breakpoint
DROP TABLE IF EXISTS "safety_record_decision_targets";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_record_keep_decision_guard();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_record_decision_target_guard();
