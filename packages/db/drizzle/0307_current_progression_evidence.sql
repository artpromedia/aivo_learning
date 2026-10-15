-- Learning-owned observations of the EXISTING server scorer, not a new mastery model.
CREATE TABLE learning_response_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  learner_id uuid NOT NULL,
  session_id uuid NOT NULL REFERENCES lesson_sessions(id) ON DELETE CASCADE,
  event_key text NOT NULL,
  subject_key text NOT NULL,
  skill_id text NOT NULL,
  objective_id text NOT NULL,
  curriculum_version_id text NOT NULL,
  profile_revision_id text NOT NULL,
  item_id text NOT NULL,
  item_fingerprint text NOT NULL,
  form_id text NOT NULL,
  context_id text NOT NULL,
  independent boolean NOT NULL,
  correct boolean NOT NULL,
  hints integer NOT NULL CHECK (hints >= 0),
  revealed boolean NOT NULL,
  attempts integer NOT NULL CHECK (attempts > 0),
  barrier text CHECK (barrier IN ('access_barrier','timeout','fatigue','low_confidence_capture')),
  language text NOT NULL,
  rubric_version text NOT NULL,
  source_surface text NOT NULL,
  input_mode text NOT NULL,
  latency_ms integer CHECK (latency_ms >= 0),
  observed_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  provenance jsonb NOT NULL,
  UNIQUE (session_id, event_key),
  CHECK (NOT independent OR (hints = 0 AND NOT revealed AND attempts = 1 AND barrier IS NULL))
);
--> statement-breakpoint
CREATE INDEX learning_response_evidence_current_idx ON learning_response_evidence
  (tenant_id, learner_id, subject_key, skill_id, observed_at DESC);
--> statement-breakpoint
CREATE FUNCTION enforce_learning_evidence_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- Preserve referential cascades for lawful learner/session erasure.
    IF pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'learning evidence is append only';
  END IF;
  IF TG_OP = 'UPDATE' THEN RAISE EXCEPTION 'learning evidence is append only'; END IF;
  IF NOT EXISTS (SELECT 1 FROM lesson_sessions s WHERE s.id = NEW.session_id
    AND s.tenant_id = NEW.tenant_id AND s.learner_id = NEW.learner_id) THEN
    RAISE EXCEPTION 'learning evidence session ownership mismatch' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER learning_evidence_owner BEFORE INSERT OR UPDATE OR DELETE ON learning_response_evidence
FOR EACH ROW EXECUTE FUNCTION enforce_learning_evidence_owner();
--> statement-breakpoint
-- Event-time ordered; ingestion order and duplicate retries cannot resurrect an old high.
-- Repeated content is one exposure, even when a client/template changes its item id.
CREATE VIEW learning_current_skill_evidence AS
WITH exposures AS (
  SELECT e.*, row_number() OVER (PARTITION BY tenant_id, learner_id, subject_key, skill_id,
    curriculum_version_id, profile_revision_id, item_fingerprint ORDER BY observed_at, session_id, event_key) AS exposure
  FROM learning_response_evidence e
), ranked AS (
  SELECT e.*, row_number() OVER (PARTITION BY tenant_id, learner_id, subject_key, skill_id
    ORDER BY observed_at DESC, session_id DESC, event_key DESC) AS latest
  FROM exposures e
), head AS (SELECT * FROM ranked WHERE latest = 1), academic AS (
  SELECT e.*, row_number() OVER (PARTITION BY e.tenant_id,e.learner_id,e.subject_key,e.skill_id
    ORDER BY e.observed_at DESC,e.session_id DESC,e.event_key DESC) AS recent_rank
  FROM exposures e JOIN head h USING (tenant_id,learner_id,subject_key,skill_id)
  WHERE e.independent AND e.barrier IS NULL
    AND e.curriculum_version_id = h.curriculum_version_id AND e.profile_revision_id = h.profile_revision_id
    AND e.language = h.language AND e.rubric_version = h.rubric_version
    AND e.observed_at >= CURRENT_TIMESTAMP - interval '30 days'
), eligible AS (
  SELECT a.*, row_number() OVER (PARTITION BY tenant_id,learner_id,subject_key,skill_id
    ORDER BY observed_at DESC,session_id DESC,event_key DESC) AS novel_rank
  FROM academic a WHERE exposure = 1
), stats AS (
  SELECT tenant_id,learner_id,subject_key,skill_id,count(*)::int AS independent_count,
    count(DISTINCT item_fingerprint)::int AS distinct_items,count(DISTINCT form_id)::int AS distinct_forms,
    count(DISTINCT session_id)::int AS distinct_sessions,count(DISTINCT context_id)::int AS distinct_contexts,
    avg(correct::int)::real AS window_score,
    (max(observed_at)-min(observed_at) >= interval '48 hours') AS retention,
    max(observed_at) AS last_independent_at
  FROM eligible WHERE novel_rank <= 12 GROUP BY tenant_id,learner_id,subject_key,skill_id
), last_academic AS (
  SELECT DISTINCT ON (tenant_id,learner_id,subject_key,skill_id) * FROM academic
  ORDER BY tenant_id,learner_id,subject_key,skill_id,observed_at DESC,session_id DESC,event_key DESC
), session_score AS (
  SELECT e.tenant_id,e.learner_id,e.subject_key,e.skill_id,avg(e.correct::int)::real AS current_score
  FROM academic e JOIN last_academic a USING (tenant_id,learner_id,subject_key,skill_id)
  WHERE e.session_id = a.session_id GROUP BY e.tenant_id,e.learner_id,e.subject_key,e.skill_id
)
SELECT h.tenant_id,h.learner_id,h.subject_key,h.skill_id,h.objective_id,h.curriculum_version_id,
  h.profile_revision_id,h.language,h.rubric_version,h.observed_at,h.barrier,h.exposure::int,
  h.independent AS latest_independent,h.session_id AS latest_session_id,
  coalesce(s.independent_count,0) AS independent_count,coalesce(s.distinct_items,0) AS distinct_items,
  coalesce(s.distinct_forms,0) AS distinct_forms,coalesce(s.distinct_sessions,0) AS distinct_sessions,
  coalesce(s.distinct_contexts,0) AS distinct_contexts,coalesce(s.retention,false) AS retention,
  s.last_independent_at,s.window_score,c.current_score,
  -- Wilson lower bound describes uncertainty; it is NOT calibrated efficacy confidence.
  CASE WHEN s.independent_count > 0 THEN
    ((s.window_score + 1.9208/s.independent_count - 1.96*sqrt(
      s.window_score*(1-s.window_score)/s.independent_count + 0.9604/(s.independent_count*s.independent_count)))
      /(1+3.8416/s.independent_count))::real ELSE 0 END AS confidence_lower_bound
FROM head h LEFT JOIN stats s USING (tenant_id,learner_id,subject_key,skill_id)
LEFT JOIN session_score c USING (tenant_id,learner_id,subject_key,skill_id);
