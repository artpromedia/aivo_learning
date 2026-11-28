-- Legacy brain profile writers address a learner by text, including a former
-- login alias. Serialize their writes and the owning service's erasure using
-- the same row. No name, profile, or plain-text subject identifier is retained.
CREATE TABLE family_brain_write_guards (
  alias_digest bytea PRIMARY KEY,
  erased_at timestamptz,
  dsar_id uuid REFERENCES dsar_requests(id)
);
--> statement-breakpoint
CREATE FUNCTION family_brain_alias_digest(tenant text, alias text) RETURNS bytea
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
 SELECT sha256(convert_to(lower(tenant)||'/'||lower(alias),'UTF8'))
$$;
--> statement-breakpoint
CREATE FUNCTION guard_family_brain_write() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE k bytea; is_erased boolean;
BEGIN
 IF NEW.tenant_id IS NULL OR NEW.learner_id IS NULL THEN RETURN NEW; END IF;
 k := family_brain_alias_digest(NEW.tenant_id::text,NEW.learner_id::text);
 INSERT INTO family_brain_write_guards(alias_digest) VALUES(k) ON CONFLICT DO NOTHING;
 SELECT erased_at IS NOT NULL INTO STRICT is_erased FROM family_brain_write_guards WHERE alias_digest=k FOR SHARE;
 IF is_erased THEN RAISE EXCEPTION 'family_brain_erasure_fenced' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
DO $$ DECLARE table_name text; BEGIN
 FOREACH table_name IN ARRAY ARRAY[
   'learner_brain_profiles','brain_profile_approvals','brain_profile_changes',
   'brain_clone_jobs','brain_clone_job_events','brain_profile_sources','brain_profile_decisions',
   'brain_profile_evidence','brain_profile_conflicts','brain_profile_parent_corrections',
   'brain_state_commands','main_brain_findings','learner_observed_state_checkpoints'
 ] LOOP
   EXECUTE format('CREATE TRIGGER family_brain_replay_guard BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION guard_family_brain_write()',table_name);
 END LOOP;
END $$;
