-- P02 (four-area Discovery, implementation contract §8 row 0298, §5.8) —
-- immutable calibration (scale) artifacts, and the per-subject measurement
-- record on learner_profiles.
--
-- measurement_scale_artifacts — one row per artifact VERSION
-- (`measurement-scale-artifact/1`, @aivo/scoring `MeasurementScaleArtifact`):
-- what a reporting scale means, how θ maps onto it, at what resolution, for
-- which bank / estimator / population, backed by which study and approval.
-- A reporting-scale point ("Math 5.5") is honest only through a validated,
-- pinned, applicable artifact (contract §1.4); NO production artifact ships.
--
--   * Written only by packages/db/scripts/import-scale-artifact.ts, which
--     validates with @aivo/scoring `validateScaleArtifact`, recomputes the
--     digest and refuses to change an existing version.
--   * `document` is the artifact exactly as imported, minus `digest` and the
--     withdrawal facts — every field the digest covers — so a loader
--     recomputes the digest from the row (never trusts `digest`). Every other
--     content column is a typed projection of it for lookup and constraints,
--     and every projection is CHECKed against it here: identity, scale and
--     approval fields for equality, the instants (validity window, approval
--     time) as the document's own ISO-8601 strings cast to timestamptz (a
--     string that is not an ISO instant with an offset is a mismatch). The
--     importer writes the instants through the same cast, so they agree to
--     the microsecond.
--   * IMMUTABLE: the trigger refuses every UPDATE except withdrawing a row
--     once (withdrawn_at + withdrawn_reason, both or neither), and refuses
--     DELETE and TRUNCATE. A wrong artifact is withdrawn and superseded by a
--     new version; it never changes or disappears (claims made through it
--     stay explainable).
--   * scope 'production' requires an approval (who, when, references);
--     'test_only' artifacts are refused by every production / staging loader.
--
-- learner_profiles.subject_estimates — the per-canonical-subject measurement
-- record (contracts `SubjectMeasurement`, keyed by canonical subject key; θ /
-- SE stay server-side). NULL = a profile finalized before it existed; the
-- raw-keyed subject_thetas keeps its compatibility shape unchanged.
CREATE TABLE IF NOT EXISTS "measurement_scale_artifacts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "artifact_id" varchar(96) NOT NULL,
  "artifact_key" varchar(96) NOT NULL,
  "version" varchar(32) NOT NULL,
  "digest" char(71) NOT NULL,
  -- test_only | production (closed; contracts CALIBRATION_ARTIFACT_SCOPES)
  "scope" varchar(16) NOT NULL,
  "subject_key" text NOT NULL,
  "unit" varchar(32) NOT NULL,
  "method" jsonb NOT NULL,
  "applicability" jsonb NOT NULL,
  "conversion" jsonb NOT NULL,
  "resolution" double precision NOT NULL,
  "validity_from" timestamp with time zone NOT NULL,
  "validity_to" timestamp with time zone,
  "approved_by" text,
  "approved_at" timestamp with time zone,
  "approval_refs" jsonb,
  "document" jsonb NOT NULL,
  "withdrawn_at" timestamp with time zone,
  "withdrawn_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "measurement_scale_artifacts_scope_ck"
    CHECK ("scope" IN ('test_only', 'production')),
  CONSTRAINT "measurement_scale_artifacts_digest_ck"
    CHECK ("digest" ~ '^sha256:[0-9a-f]{64}$'),
  CONSTRAINT "measurement_scale_artifacts_resolution_ck"
    CHECK ("resolution" > 0),
  CONSTRAINT "measurement_scale_artifacts_validity_ck"
    CHECK ("validity_to" IS NULL OR "validity_to" > "validity_from"),
  CONSTRAINT "measurement_scale_artifacts_approval_ck"
    CHECK (("approved_by" IS NULL) = ("approved_at" IS NULL)
       AND ("approved_at" IS NULL) = ("approval_refs" IS NULL)),
  CONSTRAINT "measurement_scale_artifacts_production_approved_ck"
    CHECK ("scope" <> 'production' OR "approved_at" IS NOT NULL),
  CONSTRAINT "measurement_scale_artifacts_withdrawn_ck"
    CHECK (("withdrawn_at" IS NULL) = ("withdrawn_reason" IS NULL)),
  -- IS NOT DISTINCT FROM throughout: a field MISSING from the document is a
  -- mismatch (FALSE), never the NULL a CHECK would let through.
  CONSTRAINT "measurement_scale_artifacts_document_ck"
    CHECK (jsonb_typeof("document") = 'object'
       AND NOT ("document" ?| ARRAY['digest', 'withdrawnAt', 'withdrawnReason'])
       AND ("document" ->> 'artifactId') IS NOT DISTINCT FROM "artifact_id"
       AND ("document" ->> 'key') IS NOT DISTINCT FROM "artifact_key"
       AND ("document" ->> 'version') IS NOT DISTINCT FROM "version"
       AND ("document" ->> 'scope') IS NOT DISTINCT FROM "scope"
       AND ("document" ->> 'subjectKey') IS NOT DISTINCT FROM "subject_key"
       AND ("document" ->> 'unit') IS NOT DISTINCT FROM "unit"
       AND ("document" -> 'method') IS NOT DISTINCT FROM "method"
       AND ("document" -> 'applicability') IS NOT DISTINCT FROM "applicability"
       AND ("document" -> 'conversion') IS NOT DISTINCT FROM "conversion"
       AND (CASE WHEN jsonb_typeof("document" -> 'resolution') = 'number'
                 THEN ("document" ->> 'resolution')::double precision = "resolution"
                 ELSE false
            END)
       AND ("document" -> 'approval' ->> 'approvedBy') IS NOT DISTINCT FROM "approved_by"
       AND ("document" -> 'approval' -> 'approvalRefs') IS NOT DISTINCT FROM "approval_refs"),
  -- The instants, as CASEs: a missing or non-ISO string is FALSE (never the
  -- NULL a CHECK lets through; an impossible date that fits the pattern fails
  -- the cast, which refuses the row as well); validTo / approval are JSON null
  -- exactly when their column is NULL. The pattern is @aivo/scoring's
  -- ISO_INSTANT_RE (an explicit offset, so the cast never depends on TimeZone).
  CONSTRAINT "measurement_scale_artifacts_instants_ck"
    CHECK ((CASE WHEN ("document" ->> 'validFrom') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$'
                 THEN ("document" ->> 'validFrom')::timestamptz = "validity_from"
                 ELSE false
            END)
       AND (CASE WHEN jsonb_typeof("document" -> 'validTo') = 'null'
                 THEN "validity_to" IS NULL
                 WHEN ("document" ->> 'validTo') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$'
                 THEN ("document" ->> 'validTo')::timestamptz IS NOT DISTINCT FROM "validity_to"
                 ELSE false
            END)
       AND (CASE WHEN jsonb_typeof("document" -> 'approval') = 'null'
                 THEN "approved_at" IS NULL
                 WHEN ("document" -> 'approval' ->> 'approvedAt') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$'
                 THEN ("document" -> 'approval' ->> 'approvedAt')::timestamptz IS NOT DISTINCT FROM "approved_at"
                 ELSE false
            END))
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_measurement_scale_artifact_version"
  ON "measurement_scale_artifacts" ("artifact_key", "version");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_measurement_scale_artifact_id"
  ON "measurement_scale_artifacts" ("artifact_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_measurement_scale_artifact_digest"
  ON "measurement_scale_artifacts" ("digest");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "measurement_scale_artifacts_subject_idx"
  ON "measurement_scale_artifacts" ("subject_key", "scope", "withdrawn_at");--> statement-breakpoint
-- Immutable in place: every column but the withdrawal pair is compared, so a
-- column added later is immutable by default.
CREATE OR REPLACE FUNCTION "measurement_scale_artifact_immutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
    RAISE EXCEPTION 'measurement_scale_artifacts is immutable: % refused (withdraw an artifact, never delete it)', TG_OP
      USING ERRCODE = 'check_violation';
  END IF;
  IF (to_jsonb(NEW) - 'withdrawn_at' - 'withdrawn_reason')
       IS DISTINCT FROM (to_jsonb(OLD) - 'withdrawn_at' - 'withdrawn_reason') THEN
    RAISE EXCEPTION 'measurement_scale_artifacts is immutable: only withdrawn_at / withdrawn_reason may change (publish a new version instead)'
      USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.withdrawn_at IS NOT NULL
     AND (NEW.withdrawn_at IS DISTINCT FROM OLD.withdrawn_at
          OR NEW.withdrawn_reason IS DISTINCT FROM OLD.withdrawn_reason) THEN
    RAISE EXCEPTION 'measurement_scale_artifacts: a withdrawn artifact cannot be re-dated or un-withdrawn'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
DROP TRIGGER IF EXISTS "measurement_scale_artifacts_immutable_trg" ON "measurement_scale_artifacts";--> statement-breakpoint
CREATE TRIGGER "measurement_scale_artifacts_immutable_trg"
  BEFORE UPDATE OR DELETE ON "measurement_scale_artifacts"
  FOR EACH ROW EXECUTE FUNCTION measurement_scale_artifact_immutable();--> statement-breakpoint
DROP TRIGGER IF EXISTS "measurement_scale_artifacts_no_truncate_trg" ON "measurement_scale_artifacts";--> statement-breakpoint
CREATE TRIGGER "measurement_scale_artifacts_no_truncate_trg"
  BEFORE TRUNCATE ON "measurement_scale_artifacts"
  FOR EACH STATEMENT EXECUTE FUNCTION measurement_scale_artifact_immutable();--> statement-breakpoint
ALTER TABLE "learner_profiles" ADD COLUMN IF NOT EXISTS "subject_estimates" jsonb;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'learner_profiles_subject_estimates_ck'
  ) THEN
    ALTER TABLE "learner_profiles" ADD CONSTRAINT "learner_profiles_subject_estimates_ck"
      CHECK ("subject_estimates" IS NULL OR jsonb_typeof("subject_estimates") = 'object');
  END IF;
END $$;
