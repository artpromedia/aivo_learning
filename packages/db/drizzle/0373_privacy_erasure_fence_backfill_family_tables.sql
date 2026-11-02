-- Backfill the privacy erasure fence onto learner-keyed family tables that
-- can be missing it.
--
-- sped_family_requests (0368) was created after 0366_privacy_erasure_fence_backfill
-- and never attached the aivo_privacy_erasure_fence trigger (BEFORE INSERT OR
-- UPDATE -> aivo_check_privacy_fence()), so writes for a subject under erasure
-- were not refused there. Surfaced by packages/db/src/__tests__/
-- launch-completion-migration.test.ts ("every subject-keyed table carries the
-- erasure fence") — the same regression 0366 fixed for seven earlier tables.
--
-- care_support_evidence (0351) is fenced by 0353's sweep on the forward chain,
-- but loses the fence whenever 0351 is rolled back and re-applied, because
-- 0351 itself does not attach it. It is listed here so this migration restores
-- it in that case; on the forward chain it is a no-op for that table.
--
-- Each table is fenced only where it exists and lacks the fence: idempotent.
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT r.relname FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace
   WHERE n.nspname='public' AND r.relkind IN ('r','p')
     AND r.relname IN ('care_support_evidence','sped_family_requests')
     AND NOT EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid=r.oid AND g.tgname='aivo_privacy_erasure_fence')
 LOOP
   EXECUTE format('CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()',t.relname);
 END LOOP;
END $$;
