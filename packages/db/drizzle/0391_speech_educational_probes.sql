-- B10 — Speech Discovery educational communication probes.
-- Owner: assessment-svc (write + specialist review), learning profile readers (read).
--
-- Today the Discovery Speech section depends entirely on EXTERNAL therapist
-- evidence (therapist_assessments, discipline 'speech'). These two tables add
-- a small set of EDUCATIONAL communication tasks (receptive follow-direction,
-- expressive label/describe, pragmatics turn-taking) an adult administers and
-- records, plus the specialist-review queue over them.
--
-- Provenance is fixed by the schema, not by convention:
--   * source = 'educational_probe' and evidence_class = 'educational' are the
--     ONLY values the CHECK constraints admit — no write path, review
--     included, can relabel a probe as clinical evidence;
--   * a review row carries provenance = 'educational_probe' (also CHECKed):
--     a specialist acknowledges, asks for follow-up, or marks a probe not
--     interpretable, and may add a governed note — never a diagnosis.
-- No diagnostic or clinical claim is ever derived from these rows; the
-- learning profile reports educational_probe and clinical_evidence provenance
-- separately, and probes never satisfy the Speech external-evidence
-- requirement (baseline_requirements / therapist_assessments stay the only
-- governed clinical source).

CREATE TABLE IF NOT EXISTS "speech_educational_probes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  "probe_key" varchar(80) NOT NULL,
  "probe_version" integer NOT NULL,
  "domain" varchar(16) NOT NULL,
  "task_kind" varchar(32) NOT NULL,
  "outcome" varchar(16) NOT NULL,
  "assistance_level" varchar(16) NOT NULL,
  "response" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "administered_by" uuid,
  "administered_role" varchar(32) NOT NULL,
  "session_ref" text,
  "source" varchar(32) NOT NULL DEFAULT 'educational_probe',
  "evidence_class" varchar(16) NOT NULL DEFAULT 'educational',
  "review_status" varchar(16) NOT NULL DEFAULT 'pending',
  "idempotency_key" varchar(128) NOT NULL,
  "request_digest" varchar(64) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "ck_speech_probes_domain" CHECK ("domain" IN ('receptive', 'expressive', 'pragmatics')),
  CONSTRAINT "ck_speech_probes_outcome" CHECK ("outcome" IN ('observed', 'partial', 'not_observed', 'not_attempted')),
  CONSTRAINT "ck_speech_probes_assistance" CHECK ("assistance_level" IN ('independent', 'prompted', 'modelled')),
  CONSTRAINT "ck_speech_probes_source_educational" CHECK ("source" = 'educational_probe'),
  CONSTRAINT "ck_speech_probes_class_educational" CHECK ("evidence_class" = 'educational'),
  CONSTRAINT "ck_speech_probes_review_status" CHECK ("review_status" IN ('pending', 'reviewed'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_speech_probes_idem"
  ON "speech_educational_probes" ("tenant_id", "learner_id", "idempotency_key");
CREATE INDEX IF NOT EXISTS "idx_speech_probes_learner_created"
  ON "speech_educational_probes" ("learner_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_speech_probes_tenant_review"
  ON "speech_educational_probes" ("tenant_id", "review_status", "created_at");

-- Learner-keyed: writes for a subject under erasure are refused, like every
-- other subject table (0353/0366/0373/0379/0381/0384/0387).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
     WHERE r.relname = 'speech_educational_probes' AND g.tgname = 'aivo_privacy_erasure_fence'
  ) THEN
    CREATE TRIGGER aivo_privacy_erasure_fence BEFORE INSERT OR UPDATE ON public.speech_educational_probes
      FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "speech_probe_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "probe_id" uuid NOT NULL REFERENCES "speech_educational_probes"("id") ON DELETE CASCADE,
  "tenant_id" uuid NOT NULL,
  "reviewer_id" uuid,
  "reviewer_role" varchar(32) NOT NULL,
  "decision" varchar(24) NOT NULL,
  "note" text,
  "provenance" varchar(32) NOT NULL DEFAULT 'educational_probe',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "ck_speech_probe_reviews_decision" CHECK ("decision" IN ('acknowledged', 'needs_followup', 'not_interpretable')),
  CONSTRAINT "ck_speech_probe_reviews_provenance" CHECK ("provenance" = 'educational_probe')
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_speech_probe_reviews_probe"
  ON "speech_probe_reviews" ("probe_id");
