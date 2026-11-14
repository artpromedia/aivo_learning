-- PreK observation evidence (audit item B07; K12-5 observation ladder).
-- Owner: assessment-svc (write + read); learning-svc first-lesson probes
-- reach it only through assessment-svc's internal intake.
--
-- One row per OBSERVATION of one PreK skill on the shared four-state ladder
-- (`PREK_OBSERVATION_LEVELS` in @aivo/skill-graphs): independent | prompted |
-- partner_assisted | not_observed. Only `independent` is a demonstrated
-- skill; `prompted` / `partner_assisted` are instructional facts; and
-- `not_observed` is a STATE (no opportunity, no engagement, declined) — it is
-- never a score and never read as inability. Nothing here is a theta, a
-- percentile, a grade equivalent or a clinical finding.
--
-- `skill_id` must name a skill of a `k12w5-prek-<subject>` graph; the service
-- validates against @aivo/skill-graphs before any insert (no FK: graphs are
-- static seed data, not rows). `subject` is the PreK universe subject token
-- (the graph id suffix, e.g. "math", "social-studies", "life").
--
-- The observer is either an adult with a live relationship to the learner
-- (role + user id) or the server-side first-lesson probe (`system_probe`,
-- no user id). `source` tells adult-reported evidence apart from the
-- learner's own performance in a lesson: adult_observation |
-- first_lesson_probe | play_discovery.
--
-- `note` is the ONLY free text and is bounded (280 chars); no other learner
-- prose is stored. `idempotency_key` is unique per tenant: a replay of the
-- same recording request inserts nothing.
CREATE TABLE IF NOT EXISTS "prek_observation_evidence" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "graph_id" varchar(64) NOT NULL,
  "skill_id" varchar(160) NOT NULL,
  "subject" varchar(48) NOT NULL,
  "sub_domain" varchar(96),
  "level" varchar(24) NOT NULL,
  "cue" varchar(200),
  "observer_role" varchar(32) NOT NULL,
  "observer_user_id" uuid,
  "source" varchar(32) NOT NULL,
  "session_ref" varchar(128),
  "activity_ref" varchar(128),
  "note" varchar(280),
  "idempotency_key" varchar(200) NOT NULL,
  "observed_at" timestamp with time zone NOT NULL,
  "recorded_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "chk_prek_observation_level" CHECK (
    "level" IN ('independent', 'prompted', 'partner_assisted', 'not_observed')
  ),
  CONSTRAINT "chk_prek_observation_source" CHECK (
    "source" IN ('adult_observation', 'first_lesson_probe', 'play_discovery')
  ),
  CONSTRAINT "chk_prek_observation_graph" CHECK ("graph_id" LIKE 'k12w5-prek-%'),
  CONSTRAINT "chk_prek_observation_observer" CHECK (
    ("observer_role" = 'system_probe' AND "observer_user_id" IS NULL)
    OR ("observer_role" <> 'system_probe')
  )
);

-- Learner-keyed: writes for a subject under erasure are refused, like every
-- other subject table (0353/0366/0373/0379/0381/0384/0387).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'prek_observation_evidence' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.prek_observation_evidence
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_prek_observation_evidence_tenant_key"
  ON "prek_observation_evidence" ("tenant_id", "idempotency_key");
CREATE INDEX IF NOT EXISTS "idx_prek_observation_evidence_learner_skill"
  ON "prek_observation_evidence" ("learner_id", "skill_id", "observed_at");
CREATE INDEX IF NOT EXISTS "idx_prek_observation_evidence_learner_subject"
  ON "prek_observation_evidence" ("learner_id", "subject", "observed_at");
