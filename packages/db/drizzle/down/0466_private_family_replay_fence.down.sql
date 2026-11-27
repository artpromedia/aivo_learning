DO $$ DECLARE target text; BEGIN
 IF EXISTS(SELECT 1 FROM family_private_write_guards WHERE erased_at IS NOT NULL) THEN
   RAISE EXCEPTION 'Preserve existing private family erasure fences before rollback';
 END IF;
 FOREACH target IN ARRAY ARRAY[
   'sped_family_drafts','iep_drafts','sped_agent_sessions','profile_recommendations_v2',
   'profile_recommendation_snapshots','recommendation_engagements','brain_recommendations','learning_support_cases'
 ] LOOP
   EXECUTE format('DROP TRIGGER family_private_replay_guard ON %I',target);
 END LOOP;
END $$;
DROP FUNCTION guard_private_family_write();
DROP FUNCTION assert_family_private_write(text,text,text);
DROP FUNCTION family_private_digest(text,text,text);
DROP TABLE family_private_write_guards;
