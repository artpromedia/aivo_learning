-- A trial is an access grant. Only a verified purchase changes billing records.
CREATE TABLE family_plan_trials (
  tenant_id uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  learner_id uuid REFERENCES learners(id) ON DELETE SET NULL,
  account_owner_id uuid REFERENCES users(id) ON DELETE SET NULL,
  plan_id varchar(20) NOT NULL CHECK (plan_id IN ('pro', 'premium')),
  plan_version varchar(40) NOT NULL,
  superseded_at timestamptz,
  started_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE UNIQUE INDEX family_plan_trials_learner_idx ON family_plan_trials(learner_id);
--> statement-breakpoint
CREATE VIEW effective_learner_plan_assignments WITH (security_invoker = true) AS
WITH live AS (
  SELECT t.*, t.started_at + interval '720 hours' AS ends_at
  FROM family_plan_trials t
  JOIN tenants h ON h.id = t.tenant_id AND h.type = 'B2C_FAMILY' AND h.status = 'active'
  JOIN learners l ON l.id = t.learner_id AND l.tenant_id = t.tenant_id AND l.parent_id = t.account_owner_id
  WHERE t.superseded_at IS NULL AND t.started_at <= CURRENT_TIMESTAMP AND CURRENT_TIMESTAMP < t.started_at + interval '720 hours'
    AND NOT EXISTS (
      SELECT 1 FROM learner_plan_assignments p WHERE p.learner_id = t.learner_id
        AND p.plan_id <> 'free' AND (p.status IN ('active','trialing','grace','past_due') OR p.updated_at >= t.started_at)
    )
    AND NOT EXISTS (
      SELECT 1 FROM subscriptions s WHERE s.tenant_id = t.tenant_id
        AND NOT EXISTS (SELECT 1 FROM learners sibling WHERE sibling.tenant_id = t.tenant_id AND sibling.id <> t.learner_id)
        AND lower(s.plan) <> 'free' AND (s.stripe_subscription_id IS NOT NULL
          OR s.apple_original_transaction_id IS NOT NULL OR s.google_purchase_token IS NOT NULL)
    )
)
SELECT a.id, a.learner_id, a.account_owner_id, a.tenant_id, a.plan_id, a.plan_version,
       a.subscription_id, a.subscription_item_id, a.status, a.effective_at, a.current_period_start,
       a.current_period_end, a.cancel_at_period_end, a.grace_ends_at, a.sponsorship_type,
       a.enterprise_contract_id, a.created_at, a.updated_at, false AS is_family_trial
FROM learner_plan_assignments a WHERE NOT EXISTS (SELECT 1 FROM live t WHERE t.learner_id = a.learner_id)
UNION ALL
SELECT t.id, t.learner_id, t.account_owner_id, t.tenant_id, t.plan_id, t.plan_version,
       NULL::uuid, NULL::varchar(255), 'trialing'::varchar(24), t.started_at, t.started_at, t.ends_at,
       false, NULL::timestamptz, 'consumer'::varchar(16), NULL::uuid, t.started_at, t.started_at, true
FROM live t;
--> statement-breakpoint
CREATE FUNCTION supersede_family_trial() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.plan_id <> 'free' AND NEW.status IN ('active','trialing','grace','past_due') THEN
    UPDATE family_plan_trials SET superseded_at = CURRENT_TIMESTAMP
      WHERE learner_id = NEW.learner_id AND superseded_at IS NULL;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER settle_family_trial AFTER INSERT OR UPDATE OF plan_id, status ON learner_plan_assignments
FOR EACH ROW EXECUTE FUNCTION supersede_family_trial();
--> statement-breakpoint
CREATE FUNCTION start_family_plan_trial(household uuid, child uuid, owner_id uuid, requested_plan text, offer text)
RETURNS TABLE(outcome text, plan text, started timestamptz, ends timestamptz)
LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE
  previous family_plan_trials%ROWTYPE;
BEGIN
  IF requested_plan IS NULL OR requested_plan NOT IN ('pro','premium') THEN
    RETURN QUERY SELECT 'invalid_plan', NULL::text, NULL::timestamptz, NULL::timestamptz;
    RETURN;
  END IF;
  PERFORM h.id FROM tenants h JOIN learners l ON l.tenant_id = h.id
    WHERE h.id = household AND h.type = 'B2C_FAMILY' AND h.status = 'active'
      AND l.id = child AND l.parent_id = owner_id FOR UPDATE OF h,l;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'forbidden', NULL::text, NULL::timestamptz, NULL::timestamptz;
    RETURN;
  END IF;
  IF to_regclass('public.privacy_erasure_fences') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.privacy_erasure_fences f
       WHERE f.tenant_id = household AND f.subject_id IN (child, owner_id)
         AND NOT EXISTS (
           SELECT 1 FROM public.privacy_execution_jobs j
            WHERE j.id = f.job_id AND j.status = 'running'
              AND j.lease_until > clock_timestamp()
              AND j.lease_token::text = current_setting('app.privacy_lease_token', true)
         )
    ) THEN
      RAISE EXCEPTION 'subject_erasure_fenced' USING ERRCODE = '23514';
    END IF;
  END IF;
  -- Serialize a purchase changing the existing Free assignment as well as
  -- the household's concurrent trial requests.
  PERFORM a.id FROM learner_plan_assignments a WHERE a.learner_id = child FOR UPDATE;
  SELECT * INTO previous FROM family_plan_trials WHERE tenant_id = household;
  IF FOUND THEN
    IF previous.learner_id = child AND previous.plan_id = requested_plan
        AND EXISTS (SELECT 1 FROM effective_learner_plan_assignments e WHERE e.id = previous.id) THEN
      RETURN QUERY SELECT 'active', previous.plan_id::text, previous.started_at, previous.started_at + interval '720 hours';
    ELSE
      RETURN QUERY SELECT 'trial_used', NULL::text, NULL::timestamptz, NULL::timestamptz;
    END IF;
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM learner_plan_assignments a WHERE a.tenant_id = household AND a.plan_id <> 'free')
    OR EXISTS (SELECT 1 FROM subscriptions s WHERE s.tenant_id = household AND lower(s.plan) <> 'free'
      AND (s.stripe_subscription_id IS NOT NULL OR s.apple_original_transaction_id IS NOT NULL
        OR s.google_purchase_token IS NOT NULL OR lower(s.status::text) IN ('active','trialing','grace','past_due'))) THEN
    RETURN QUERY SELECT 'ineligible', NULL::text, NULL::timestamptz, NULL::timestamptz;
    RETURN;
  END IF;
  INSERT INTO family_plan_trials (tenant_id,learner_id,account_owner_id,plan_id,plan_version)
    VALUES (household,child,owner_id,requested_plan,offer) RETURNING * INTO previous;
  RETURN QUERY SELECT 'started', previous.plan_id::text, previous.started_at, previous.started_at + interval '720 hours';
END $$;
--> statement-breakpoint
-- Privacy-erasure fence: writes for a subject under erasure are refused on
-- family_plan_trials, matching every other subject-keyed table (0353 / 0366 / 0423).
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace pn ON pn.oid = p.pronamespace
     WHERE pn.nspname = 'public' AND p.proname = 'aivo_check_privacy_fence'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_trigger g
      JOIN pg_class r ON r.oid = g.tgrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'family_plan_trials'
       AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence
      BEFORE INSERT OR UPDATE ON public.family_plan_trials
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;
