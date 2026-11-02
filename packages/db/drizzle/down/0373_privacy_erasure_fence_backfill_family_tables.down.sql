-- ============================================================================
-- DOWN migration for journaled migration 0373_privacy_erasure_fence_backfill_family_tables
-- Reverses: drizzle/0373_privacy_erasure_fence_backfill_family_tables.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Removes the erasure fence from exactly the two tables 0373 fenced,
-- restoring the 0372 schema. Rolling this back re-opens writes for subjects
-- under erasure on those tables; re-apply 0373 promptly.
-- ============================================================================
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT r.relname FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace
   JOIN pg_trigger g ON g.tgrelid=r.oid AND g.tgname='aivo_privacy_erasure_fence'
   WHERE n.nspname='public'
     AND r.relname IN ('care_support_evidence','sped_family_requests')
 LOOP
   EXECUTE format('DROP TRIGGER aivo_privacy_erasure_fence ON public.%I',t.relname);
 END LOOP;
END $$;
