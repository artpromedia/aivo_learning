-- Backfill the privacy erasure fence onto two learner-keyed tables created
-- after 0366_privacy_erasure_fence_backfill.
--
-- 0351_care_support_evidence and 0368_sped_family_requests added tables with
-- a subject column (learner_id) but never attached the
-- aivo_privacy_erasure_fence trigger (BEFORE INSERT OR UPDATE ->
-- aivo_check_privacy_fence()), so writes for a subject under erasure were not
-- refused there. Surfaced by packages/db/src/__tests__/
-- launch-completion-migration.test.ts ("every subject-keyed table carries the
-- erasure fence", and 0353 down/up yielding more fences than the forward
-- chain) — the same regression 0366 fixed for seven earlier tables.
--
-- Exactly those two tables (so the down is its precise inverse), each fenced
-- only where the table exists and lacks the fence: idempotent.
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT r.relname FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace
   WHERE n.nspname='public' AND r.relkind IN ('r','p')
     AND r.relname IN ('care_support_evidence','sped_family_requests')
     AND NOT EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid=r.oid AND g.tgname='aivo_privacy_erasure_fence')
 LOOP
   EXECUTE format('CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()',t.relname);
 END LOOP;
END $$;
