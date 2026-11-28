-- Once an erased alias exists, removing its guard would permit data recreation.
DO $$ DECLARE table_name text; BEGIN
 IF EXISTS (SELECT 1 FROM family_brain_write_guards WHERE erased_at IS NOT NULL) THEN
   RAISE EXCEPTION 'Preserve existing brain erasure fences before rollback';
 END IF;
 FOREACH table_name IN ARRAY ARRAY[
   'learner_brain_profiles','brain_profile_approvals','brain_profile_changes',
   'brain_clone_jobs','brain_clone_job_events','brain_profile_sources','brain_profile_decisions',
   'brain_profile_evidence','brain_profile_conflicts','brain_profile_parent_corrections',
   'brain_state_commands','main_brain_findings','learner_observed_state_checkpoints'
 ] LOOP
   EXECUTE format('DROP TRIGGER family_brain_replay_guard ON %I',table_name);
 END LOOP;
END $$;
DROP FUNCTION guard_family_brain_write();
DROP FUNCTION family_brain_alias_digest(text,text);
DROP TABLE family_brain_write_guards;
