-- ============================================================================
-- DOWN migration for journaled migration 0366_privacy_erasure_fence_backfill
-- Reverses: drizzle/0366_privacy_erasure_fence_backfill.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Removes the erasure fence from exactly the seven tables 0366 fenced,
-- restoring the 0365 schema. Rolling this back re-opens writes for subjects
-- under erasure on those tables; re-apply 0366 promptly.
-- ============================================================================
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT r.relname FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace
   JOIN pg_trigger g ON g.tgrelid=r.oid AND g.tgname='aivo_privacy_erasure_fence'
   WHERE n.nspname='public'
     AND r.relname IN ('homework_artifacts','learner_theme_uses','lesson_preparation_requests',
                        'lesson_readiness_subscriptions','lesson_representation_requests',
                        'speech_eval_attempts','tutor_surface_operations')
 LOOP
   EXECUTE format('DROP TRIGGER aivo_privacy_erasure_fence ON public.%I',t.relname);
 END LOOP;
END $$;
