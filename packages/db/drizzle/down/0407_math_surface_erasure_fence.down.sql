-- ============================================================================
-- DOWN migration for journaled migration 0407_math_surface_erasure_fence
-- Reverses: drizzle/0407_math_surface_erasure_fence.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Removes the erasure fence from exactly the two math surface tables 0407
-- fenced, restoring the 0406 schema. Rolling this back re-opens writes for
-- subjects under erasure on those tables; re-apply 0407 promptly.
-- ============================================================================
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT r.relname FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace
   JOIN pg_trigger g ON g.tgrelid=r.oid AND g.tgname='aivo_privacy_erasure_fence'
   WHERE n.nspname='public'
     AND r.relname IN ('math_surface_attempts','math_surface_artifacts')
 LOOP
   EXECUTE format('DROP TRIGGER aivo_privacy_erasure_fence ON public.%I',t.relname);
 END LOOP;
END $$;
