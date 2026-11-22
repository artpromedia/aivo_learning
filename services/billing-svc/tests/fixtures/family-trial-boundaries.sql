-- Caller wraps this in a transaction. All timestamps use the same transaction clock.
DO $$
DECLARE
  h uuid := gen_random_uuid();
  owner_id uuid := gen_random_uuid();
  kid_user uuid := gen_random_uuid();
  kid uuid := gen_random_uuid();
  result record;
  first_start timestamptz;
BEGIN
  INSERT INTO tenants(id,name,type,status) VALUES (h,'Trial contract','B2C_FAMILY','active');
  INSERT INTO users(id,tenant_id,name,email,role) VALUES
    (owner_id,h,'Trial parent',owner_id::text || '@trial.example','PARENT'),
    (kid_user,h,'Trial learner',kid_user::text || '@trial.example','LEARNER');
  INSERT INTO learners(id,tenant_id,parent_id,user_id,name) VALUES (kid,h,owner_id,kid_user,'Case');
  INSERT INTO learner_plan_assignments(learner_id,account_owner_id,tenant_id,plan_id,plan_version,status)
    VALUES (kid,owner_id,h,'free','2026-11-22.1','active');

  SELECT * INTO result FROM start_family_plan_trial(h,kid,kid_user,'pro','2026-11-22.1');
  IF result.outcome <> 'forbidden' THEN RAISE EXCEPTION 'nonowner'; END IF;
  SELECT * INTO result FROM start_family_plan_trial(gen_random_uuid(),kid,owner_id,'premium','2026-11-22.1');
  IF result.outcome <> 'forbidden' THEN RAISE EXCEPTION 'foreign tenant'; END IF;
  SELECT * INTO result FROM start_family_plan_trial(h,kid,owner_id,'enterprise','2026-11-22.1');
  IF result.outcome <> 'invalid_plan' THEN RAISE EXCEPTION 'invalid plan'; END IF;
  SELECT * INTO result FROM start_family_plan_trial(h,kid,owner_id,'premium','2026-11-22.1');
  IF result.outcome <> 'started' OR extract(epoch FROM result.ends-result.started) <> 2592000 THEN RAISE EXCEPTION 'duration'; END IF;
  first_start := result.started;
  SELECT * INTO result FROM start_family_plan_trial(h,kid,owner_id,'premium','2026-11-22.1');
  IF result.outcome <> 'active' OR result.started <> first_start THEN RAISE EXCEPTION 'idempotence'; END IF;
  SELECT * INTO result FROM start_family_plan_trial(h,kid,owner_id,'pro','2026-11-22.1');
  IF result.outcome <> 'trial_used' THEN RAISE EXCEPTION 'second plan'; END IF;
  IF EXISTS (SELECT FROM subscriptions WHERE tenant_id=h) THEN RAISE EXCEPTION 'unexpected payment subscription'; END IF;
  IF (SELECT count(*) FROM effective_learner_plan_assignments WHERE learner_id=kid) <> 1 THEN RAISE EXCEPTION 'duplicate plan'; END IF;
  UPDATE family_plan_trials SET started_at=now()-interval '720 hours'+interval '1 millisecond' WHERE tenant_id=h;
  IF NOT EXISTS (SELECT FROM effective_learner_plan_assignments WHERE learner_id=kid AND is_family_trial AND plan_id='premium') THEN RAISE EXCEPTION 'before expiry'; END IF;
  UPDATE family_plan_trials SET started_at=now()-interval '720 hours' WHERE tenant_id=h;
  IF NOT EXISTS (SELECT FROM effective_learner_plan_assignments WHERE learner_id=kid AND plan_id='free' AND NOT is_family_trial) THEN RAISE EXCEPTION 'exact expiry'; END IF;
  SELECT * INTO result FROM start_family_plan_trial(h,kid,owner_id,'premium','2026-11-22.1');
  IF result.outcome <> 'trial_used' THEN RAISE EXCEPTION 'repeat after expiry'; END IF;

  -- Model a second household scenario with the same isolated rows.
  DELETE FROM family_plan_trials WHERE tenant_id=h;
  SELECT * INTO result FROM start_family_plan_trial(h,kid,owner_id,'pro','2026-11-22.1');
  IF result.outcome <> 'started' OR NOT EXISTS (SELECT FROM effective_learner_plan_assignments WHERE learner_id=kid AND plan_id='pro' AND is_family_trial) THEN RAISE EXCEPTION 'Pro activation'; END IF;
  UPDATE learner_plan_assignments SET plan_id='premium',status='active' WHERE learner_id=kid;
  IF NOT EXISTS (SELECT FROM effective_learner_plan_assignments WHERE learner_id=kid AND plan_id='premium' AND NOT is_family_trial) THEN RAISE EXCEPTION 'purchase precedence'; END IF;
  UPDATE learner_plan_assignments SET plan_id='free' WHERE learner_id=kid;
  IF EXISTS (SELECT FROM effective_learner_plan_assignments WHERE learner_id=kid AND is_family_trial) THEN RAISE EXCEPTION 'trial resurrected'; END IF;
  IF NOT EXISTS (SELECT FROM learners WHERE id=kid AND parent_id=owner_id) THEN RAISE EXCEPTION 'learner not preserved'; END IF;
END $$;
