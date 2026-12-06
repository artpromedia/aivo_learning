-- ============================================================================
-- DOWN migration for journaled migration 0498_safety_record_retention
-- Reverses: drizzle/0498_safety_record_retention.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Stops if any safety record has been destroyed (the destruction record is the
-- only proof it happened) or a records officer is named: settle those first.
-- Dropping the columns loses each alert's place and retention decision; the
-- resolver can recompute the decision, but the place must be recorded again.
-- ============================================================================
DO $$
DECLARE destroyed bigint := 0; officers bigint := 0;
BEGIN
  IF to_regclass('public.safety_record_destructions') IS NOT NULL THEN
    SELECT count(*) INTO destroyed FROM public.safety_record_destructions;
  END IF;
  SELECT count(*) INTO officers FROM public.school_safeguarding_contacts WHERE "role" = 'records_officer';
  IF destroyed > 0 OR officers > 0 THEN
    RAISE EXCEPTION '0498 down: % destruction records and % named records officers exist; they would be lost', destroyed, officers;
  END IF;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_adult_alert_recipients_safety_delete_guard" ON "learner_adult_alert_recipients";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "learner_adult_alerts_safety_delete_guard" ON "learner_adult_alerts";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_record_delete_guard();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_destroy_safety_alert(uuid, text, uuid, text);
--> statement-breakpoint
DROP TABLE IF EXISTS "safety_record_destructions";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safety_record_destruction_immutable();
--> statement-breakpoint
ALTER TABLE "school_safeguarding_contacts" DROP CONSTRAINT IF EXISTS "chk_school_safeguarding_contacts_role";
--> statement-breakpoint
ALTER TABLE "school_safeguarding_contacts" ADD CONSTRAINT "chk_school_safeguarding_contacts_role"
  CHECK ("role" IN ('designated_reporter', 'counselor', 'school_nurse'));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_adult_alert_immutable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'adult_alert_immutable: an adult alert is not edited; raise a new one'
    USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_abuse_not_timed";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_retention_dates";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_retention_rule_ids";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_service_context";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alerts_jurisdiction";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP COLUMN IF EXISTS "delete_due_at";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP COLUMN IF EXISTS "keep_until";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP COLUMN IF EXISTS "retention_resolved_at";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP COLUMN IF EXISTS "retention_rule_ids";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP COLUMN IF EXISTS "served_under_idea";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP COLUMN IF EXISTS "service_context";
--> statement-breakpoint
ALTER TABLE "learner_adult_alerts" DROP COLUMN IF EXISTS "jurisdiction";
