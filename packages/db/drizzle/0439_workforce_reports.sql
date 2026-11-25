-- Owner-published evidence only. These tables begin empty. The reporting API
-- cannot manufacture a source watermark, certify disclosure or approve its own case.
CREATE TABLE wf_report_publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id text NOT NULL CHECK (report_id IN ('LEARN','ADOPT','FINANCE','SUPPORT','GROWTH','REVIEW','OPS','PRIVACY')),
  definition_version text NOT NULL,
  scope_key text NOT NULL,
  audience text NOT NULL,
  level text NOT NULL CHECK (level IN ('platform','district','school','class')),
  parent_ref text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
  reporting_zone text NOT NULL,
  filters jsonb NOT NULL CHECK(jsonb_typeof(filters)='object'),
  cells jsonb NOT NULL CHECK(jsonb_typeof(cells)='array'),
  source_watermark timestamptz NOT NULL CHECK(source_watermark>=ends_at),
  source_manifest uuid NOT NULL,
  disclosure_manifest uuid NOT NULL,
  published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(report_id,definition_version,scope_key,audience,starts_at,ends_at,reporting_zone,filters)
);
--> statement-breakpoint
-- Separate mutable owner decision. A withdrawal/withdrawn contributor or newly
-- inferable cell must invalidate this row before another delivery is possible.
CREATE TABLE wf_report_release_authority (
  publication_id uuid PRIMARY KEY REFERENCES wf_report_publications(id),
  same_subject_set boolean NOT NULL,
  complements_safe boolean NOT NULL,
  adjacent_releases_safe boolean NOT NULL,
  eligible_to_release boolean NOT NULL,
  min_distinct integer NOT NULL CHECK(min_distinct>=10),
  reviewed_at timestamptz NOT NULL,
  valid_until timestamptz NOT NULL CHECK(valid_until>reviewed_at),
  revoked_at timestamptz
);
--> statement-breakpoint
CREATE TABLE wf_report_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES workforce_identities(staff_id),
  assignment_id uuid NOT NULL REFERENCES workforce_assignments(id), publication_id uuid NOT NULL REFERENCES wf_report_publications(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE TABLE wf_report_exports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), requester uuid NOT NULL REFERENCES workforce_identities(staff_id),
  assignment_id uuid NOT NULL REFERENCES workforce_assignments(id), epoch integer NOT NULL,
  run_id uuid NOT NULL REFERENCES wf_report_runs(id), format text NOT NULL CHECK(format IN ('pdf','csv')),
  purpose text NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TABLE wf_report_destinations (
  export_id uuid NOT NULL REFERENCES wf_report_exports(id),recipient uuid NOT NULL REFERENCES workforce_identities(staff_id),
  assignment_id uuid NOT NULL REFERENCES workforce_assignments(id),epoch integer NOT NULL, PRIMARY KEY(export_id,recipient)
);
--> statement-breakpoint
CREATE FUNCTION wf_report_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Immutable workforce report record'; END $$;
--> statement-breakpoint
CREATE TRIGGER immutable_wf_publication BEFORE UPDATE OR DELETE ON wf_report_publications FOR EACH ROW EXECUTE FUNCTION wf_report_frozen();
--> statement-breakpoint
CREATE TRIGGER immutable_wf_report_run BEFORE UPDATE OR DELETE ON wf_report_runs FOR EACH ROW EXECUTE FUNCTION wf_report_frozen();
--> statement-breakpoint
CREATE TRIGGER immutable_wf_report_export BEFORE UPDATE OR DELETE ON wf_report_exports FOR EACH ROW EXECUTE FUNCTION wf_report_frozen();
--> statement-breakpoint
CREATE TRIGGER immutable_wf_report_destination BEFORE UPDATE OR DELETE ON wf_report_destinations FOR EACH ROW EXECUTE FUNCTION wf_report_frozen();
