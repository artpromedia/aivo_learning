-- Backfill the privacy erasure fence onto learner-keyed tables created after
-- 0353_launch_completion_operations.
--
-- 0353 attached the aivo_privacy_erasure_fence trigger (BEFORE INSERT OR
-- UPDATE -> aivo_check_privacy_fence()) to every public base table carrying a
-- subject column, but only to the tables that existed at that point. Tables
-- added by 0355-0365 (homework_artifacts, learner_theme_uses,
-- lesson_preparation_requests, lesson_readiness_subscriptions,
-- lesson_representation_requests, speech_eval_attempts,
-- tutor_surface_operations) were never fenced, so writes for a subject under
-- erasure were not refused there. Surfaced by
-- packages/db/src/__tests__/launch-completion-migration.test.ts (0353 down/up
-- yielded more fences than the forward chain).
--
-- Same selection as 0353, restricted to tables that lack the fence, so it is
-- idempotent and a no-op on a fully fenced schema.
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT DISTINCT c.table_schema,c.table_name FROM information_schema.columns c JOIN information_schema.tables tbl ON tbl.table_schema=c.table_schema AND tbl.table_name=c.table_name AND tbl.table_type='BASE TABLE'
   WHERE c.table_schema='public' AND (c.column_name IN ('learner_id','user_id','child_id','subject_id','learner_ids') OR (c.table_name IN ('users','learners') AND c.column_name='id'))
   AND c.table_name NOT IN ('audit_events','admin_audit_log','dsar_events','privacy_execution_jobs','privacy_erasure_fences')
   AND NOT EXISTS (SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid=g.tgrelid JOIN pg_namespace n ON n.oid=r.relnamespace
                   WHERE g.tgname='aivo_privacy_erasure_fence' AND n.nspname=c.table_schema AND r.relname=c.table_name)
 LOOP
   EXECUTE format('CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON %I.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()',t.table_schema,t.table_name);
 END LOOP;
END $$;
