-- ============================================================================
-- DOWN migration for journaled migration 0477_safeguarding
-- Reverses: drizzle/0477_safeguarding.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down
-- Rolling back deletes every named safeguarding contact, every stored
-- disclosure excerpt and the log of who read them. Retention for safety
-- records is counsel's decision (D14): back up the three tables before
-- rolling back anywhere they were written. A recipient row with the role
-- `counselor` blocks the rollback until it is dealt with.
-- ============================================================================
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "safety_disclosure_excerpt_reads";
--> statement-breakpoint
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "safety_disclosure_excerpts";
--> statement-breakpoint
DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON "school_safeguarding_contacts";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_read_safety_disclosure_excerpt(uuid, uuid, text);
--> statement-breakpoint
DROP POLICY IF EXISTS "safety_disclosure_excerpt_reads_tenant" ON "safety_disclosure_excerpt_reads";
--> statement-breakpoint
DROP POLICY IF EXISTS "safety_disclosure_excerpts_tenant" ON "safety_disclosure_excerpts";
--> statement-breakpoint
DROP POLICY IF EXISTS "school_safeguarding_contacts_tenant" ON "school_safeguarding_contacts";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "safety_disclosure_excerpt_reads_immutable" ON "safety_disclosure_excerpt_reads";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "safety_disclosure_excerpts_guard" ON "safety_disclosure_excerpts";
--> statement-breakpoint
DROP TRIGGER IF EXISTS "school_safeguarding_contacts_guard" ON "school_safeguarding_contacts";
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_disclosure_read_immutable();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_disclosure_excerpt_guard();
--> statement-breakpoint
DROP FUNCTION IF EXISTS public.aivo_safeguarding_contact_guard();
--> statement-breakpoint
DROP TABLE IF EXISTS "safety_disclosure_excerpt_reads";
--> statement-breakpoint
DROP TABLE IF EXISTS "safety_disclosure_excerpts";
--> statement-breakpoint
DROP TABLE IF EXISTS "school_safeguarding_contacts";
--> statement-breakpoint
ALTER TABLE "learner_adult_alert_recipients" DROP CONSTRAINT IF EXISTS "chk_learner_adult_alert_recipients_role";
--> statement-breakpoint
ALTER TABLE "learner_adult_alert_recipients" ADD CONSTRAINT "chk_learner_adult_alert_recipients_role" CHECK ("role" IN (
  'supervising_teacher', 'case_manager', 'parent', 'co_learning_adult',
  'school_contact', 'designated_reporter', 'school_nurse', 'safety_moderator'
));
