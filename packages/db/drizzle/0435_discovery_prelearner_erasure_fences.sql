-- Privacy-erasure fence reconciliation for the discovery Stage 3 and
-- pre-learner tables (0431–0433), matching every other subject-keyed table
-- (0353 / 0366 / 0423 / 0425): writes for a subject under erasure are
-- refused unless the leased privacy job itself makes them.
DO $$ DECLARE t text; BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence'
  ) THEN
    FOREACH t IN ARRAY ARRAY[
      'prelearner_cycles',
      'discovery_player_runs',
      'discovery_brain_registry',
      'discovery_brain_versions',
      'discovery_brain_events',
      'discovery_brain_erasures'
    ] LOOP
      IF to_regclass('public.' || t) IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM pg_trigger g
          JOIN pg_class r ON r.oid = g.tgrelid
          JOIN pg_namespace n ON n.oid = r.relnamespace
         WHERE n.nspname = 'public' AND r.relname = t
           AND g.tgname = 'aivo_privacy_erasure_fence'
      ) THEN
        EXECUTE format('CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence()', t);
      END IF;
    END LOOP;
  END IF;
END $$;
--> statement-breakpoint
-- 0430 fenced household_ownership_cases, but the fence function reads the
-- subject from learner_id / user_id / child_id / subject_id / learner_ids —
-- none of which that table carried, so its fence never fired and 0353's
-- fence loop (which rebuilds triggers from those same columns) could not
-- restore it. The roster column is named learner_ids like every other
-- fenced roster array, which makes the fence real and the loop complete.
ALTER TABLE household_ownership_cases RENAME COLUMN affected_learner_ids TO learner_ids;
