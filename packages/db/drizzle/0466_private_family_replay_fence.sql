-- Serialize private writes with the owner's erasure transaction. Identifiers are
-- UUIDs; only their domain-separated digests and the erasure receipt are retained.
CREATE TABLE family_private_write_guards (
  digest bytea PRIMARY KEY,
  dsar_id uuid REFERENCES dsar_requests(id),
  erased_at timestamptz
);
--> statement-breakpoint
CREATE FUNCTION family_private_digest(kind text, tenant text, alias text) RETURNS bytea
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
 SELECT sha256(convert_to(kind || '/' || lower(tenant) || '/' || lower(alias), 'UTF8'))
$$;
--> statement-breakpoint
CREATE FUNCTION assert_family_private_write(kind text, tenant text, alias text) RETURNS void
LANGUAGE plpgsql STRICT AS $$
DECLARE key bytea := family_private_digest(kind, tenant, alias); fenced boolean;
BEGIN
 INSERT INTO family_private_write_guards(digest) VALUES(key) ON CONFLICT DO NOTHING;
 SELECT erased_at IS NOT NULL INTO STRICT fenced FROM family_private_write_guards WHERE digest=key FOR SHARE;
 IF fenced THEN RAISE EXCEPTION 'family_private_erasure_fenced' USING ERRCODE='23514'; END IF;
END $$;
--> statement-breakpoint
CREATE FUNCTION guard_private_family_write() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE scoped_tenant uuid; scoped_learner uuid; ownership text;
BEGIN
 CASE TG_TABLE_NAME
 WHEN 'sped_family_drafts' THEN
   PERFORM assert_family_private_write('learner', NEW.tenant_id::text, NEW.learner_id::text);
   PERFORM assert_family_private_write('actor', NEW.tenant_id::text, NEW.owner_person_id::text);
 WHEN 'iep_drafts' THEN
   IF NEW.status='ai_draft' AND NEW.reviewed_by_user_id IS NULL AND NEW.approved_by_user_id IS NULL THEN
     scoped_tenant := NEW.tenant_id;
     IF scoped_tenant IS NULL THEN SELECT tenant_id INTO scoped_tenant FROM learners WHERE id=NEW.learner_id; END IF;
     PERFORM assert_family_private_write('learner', scoped_tenant::text, NEW.learner_id::text);
   END IF;
 WHEN 'sped_agent_sessions' THEN
   IF NEW.plan_id IS NULL AND NEW.audience IN ('parent_guardian','eligible_student') AND NEW.retention_class='operational_retention' THEN
     PERFORM assert_family_private_write('learner', NEW.tenant_id::text, NEW.learner_id::text);
   END IF;
 WHEN 'profile_recommendations_v2' THEN
   IF NEW.decision_scope='family_b2c' THEN
     PERFORM assert_family_private_write('learner', NEW.tenant_id::text, NEW.learner_id::text);
   END IF;
 WHEN 'profile_recommendation_snapshots', 'recommendation_engagements' THEN
   SELECT tenant_id, learner_id, decision_scope INTO scoped_tenant, scoped_learner, ownership
     FROM profile_recommendations_v2 WHERE id=NEW.recommendation_id;
   -- A snapshot carries no tenant. A digest of the deleted parent disambiguates
   -- late snapshots after its recommendation record has been removed.
   IF ownership='family_b2c' THEN
     PERFORM assert_family_private_write('learner', scoped_tenant::text, scoped_learner::text);
     IF TG_TABLE_NAME='recommendation_engagements' THEN
       PERFORM assert_family_private_write('actor', scoped_tenant::text, NEW.actor_user_id);
     END IF;
   ELSIF NOT FOUND THEN
     PERFORM assert_family_private_write('recommendation', '', NEW.recommendation_id::text);
   END IF;
 WHEN 'brain_recommendations' THEN
   IF NEW.superseded_by_v2_id IS NULL OR EXISTS(
     SELECT 1 FROM profile_recommendations_v2 WHERE id=NEW.superseded_by_v2_id AND decision_scope='family_b2c'
   ) THEN
     PERFORM assert_family_private_write('learner', NEW.tenant_id::text, NEW.learner_id::text);
   ELSIF NOT EXISTS(SELECT 1 FROM profile_recommendations_v2 WHERE id=NEW.superseded_by_v2_id) THEN
     PERFORM assert_family_private_write('recommendation', '', NEW.superseded_by_v2_id::text);
   END IF;
 WHEN 'learning_support_cases' THEN
   IF NEW.school_id IS NULL AND NEW.safeguarding_ref IS NULL THEN
     PERFORM assert_family_private_write('learner', NEW.tenant_id::text, NEW.learner_id::text);
   END IF;
 END CASE;
 RETURN NEW;
END $$;
--> statement-breakpoint
-- Case events/actions and private session turns already have foreign keys to
-- the owning parent, so its deletion also prevents replay of child writes.
DO $$ DECLARE target text; BEGIN
 FOREACH target IN ARRAY ARRAY[
   'sped_family_drafts','iep_drafts','sped_agent_sessions','profile_recommendations_v2',
   'profile_recommendation_snapshots','recommendation_engagements','brain_recommendations','learning_support_cases'
 ] LOOP
   EXECUTE format('CREATE TRIGGER family_private_replay_guard BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION guard_private_family_write()',target);
 END LOOP;
END $$;
