-- DOWN migration for journaled migration 0417_recognition_privacy_erasure_fences
-- Reverses: drizzle/0417_recognition_privacy_erasure_fences.sql
-- Hand-written and reviewed. Apply via pnpm --filter @aivo/db run db:migrate:down.
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT r.relname FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace
   JOIN pg_trigger g ON g.tgrelid=r.oid AND g.tgname='aivo_privacy_erasure_fence'
   WHERE n.nspname='public'
     AND r.relname IN ('learner_recognition_grants','learner_knowledge_cards','learner_recognition_stamps')
 LOOP
   EXECUTE format('DROP TRIGGER aivo_privacy_erasure_fence ON public.%I',t.relname);
 END LOOP;
END $$;
