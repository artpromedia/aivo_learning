-- Fence the B12 math surface tables against writes for subjects under erasure.
--
-- 0398_math_surface_attempts (the claude/new-session-twf6vb stack's former
-- 0392) created math_surface_attempts and math_surface_artifacts, both keyed
-- by learner_id, without the aivo_privacy_erasure_fence trigger that 0353
-- attaches to every subject-keyed table (and that 0366 backfilled onto later
-- tables). The 0398 body ships unchanged because staging already applied it
-- under its old tag, so the fence lands here instead. Surfaced by
-- packages/db/src/__tests__/launch-completion-migration.test.ts ("every
-- subject-keyed table carries the erasure fence", and 0353 down/up yielding
-- two more fences than the forward chain).
--
-- Exactly those two tables, each fenced only where it exists and lacks the
-- fence: idempotent, and the down is its precise inverse. No data change.
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT r.relname FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace
   WHERE n.nspname='public' AND r.relkind IN ('r','p')
     AND r.relname IN ('math_surface_attempts','math_surface_artifacts')
     AND NOT EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid=r.oid AND g.tgname='aivo_privacy_erasure_fence')
 LOOP
   EXECUTE format('CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()',t.relname);
 END LOOP;
END $$;
