-- One release authorizes one reviewed construct and bank-item manifest for a
-- tenant, language and section. The existing (0298) scale supplies the
-- independently approved, immutable conversion. This migration seeds neither.
CREATE TABLE discovery_reporting_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  scale_id uuid NOT NULL REFERENCES measurement_scale_artifacts(id),
  section text NOT NULL CHECK (section IN ('math','ela.reading','ela.writing')),
  content_language text NOT NULL CHECK (length(content_language) BETWEEN 2 AND 32),
  construct_label text NOT NULL CHECK (length(trim(construct_label)) BETWEEN 1 AND 96 AND construct_label !~ '[<>]'),
  items jsonb NOT NULL CHECK (jsonb_typeof(items)='array' AND jsonb_array_length(items) BETWEEN 6 AND 4096),
  min_independent integer NOT NULL CHECK (min_independent BETWEEN 6 AND jsonb_array_length(items)),
  min_distinct_skills integer NOT NULL CHECK (min_distinct_skills BETWEEN 2 AND min_independent),
  frame_prompt_version text, -- NULL allows only the original reviewed bank presentation.
  item_review_ref text NOT NULL CHECK (length(trim(item_review_ref)) BETWEEN 1 AND 256),
  item_reviewed_by text NOT NULL CHECK (length(trim(item_reviewed_by)) BETWEEN 1 AND 160),
  item_reviewed_at timestamptz NOT NULL,
  release_ref text NOT NULL CHECK (length(trim(release_ref)) BETWEEN 1 AND 256),
  released_by text NOT NULL CHECK (length(trim(released_by)) BETWEEN 1 AND 160),
  released_at timestamptz NOT NULL CHECK (released_at >= item_reviewed_at),
  withdrawn_at timestamptz,
  withdrawal_reason text,
  CHECK (released_by <> item_reviewed_by),
  CHECK ((withdrawn_at IS NULL AND withdrawal_reason IS NULL)
     OR (withdrawn_at IS NOT NULL AND withdrawn_at >= released_at AND withdrawal_reason IS NOT NULL AND length(trim(withdrawal_reason)) > 0))
);
--> statement-breakpoint
CREATE UNIQUE INDEX discovery_reporting_single_release ON discovery_reporting_releases(tenant_id,section,content_language)
  WHERE withdrawn_at IS NULL;
--> statement-breakpoint
CREATE FUNCTION discovery_reporting_release_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND OLD.withdrawn_at IS NULL AND NEW.withdrawn_at IS NOT NULL
    AND (to_jsonb(OLD)-ARRAY['withdrawn_at','withdrawal_reason'])=(to_jsonb(NEW)-ARRAY['withdrawn_at','withdrawal_reason'])
    THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Immutable discovery release: withdraw and insert a newly reviewed release';
END $$;
--> statement-breakpoint
CREATE TRIGGER discovery_reporting_release_immutable BEFORE UPDATE OR DELETE ON discovery_reporting_releases
  FOR EACH ROW EXECUTE FUNCTION discovery_reporting_release_guard();
--> statement-breakpoint
CREATE TRIGGER discovery_reporting_release_no_truncate BEFORE TRUNCATE ON discovery_reporting_releases
  FOR EACH STATEMENT EXECUTE FUNCTION discovery_reporting_release_guard();
