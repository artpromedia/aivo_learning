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
-- Exactly those tables (so the down is its precise inverse), each fenced only
-- where the table exists and lacks the fence: idempotent. The regression test
-- "every subject-keyed table carries the erasure fence" catches any future
-- table that ships unfenced.
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT r.relname FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace
   WHERE n.nspname='public' AND r.relkind IN ('r','p')
     AND r.relname IN ('homework_artifacts','learner_theme_uses','lesson_preparation_requests',
                        'lesson_readiness_subscriptions','lesson_representation_requests',
                        'speech_eval_attempts','tutor_surface_operations')
     AND NOT EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid=r.oid AND g.tgname='aivo_privacy_erasure_fence')
 LOOP
   EXECUTE format('CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()',t.relname);
 END LOOP;
END $$;
