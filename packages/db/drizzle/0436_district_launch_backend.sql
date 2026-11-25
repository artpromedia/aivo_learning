-- District Operations Backend Work Orders (B01-B20):
--   - Durable invitation decline fields on district_admin_invites (B03)
--   - Versioned district launch policies with sign-in/agreement verification (B02/B05/B06)
--   - Campus term & roster-source setup acknowledgment receipts (B04/B18)
--   - Scope-bound, hash-bound, expiring staff CSV import previews (B08)
--   - Teacher-confirmed class setup preferences & roster discrepancy queue (B10/B12/B13)
--   - Atomic last-admin successor handoff lifecycle (B17)
--   - Independent district exit / nonrenewal / archive cases (B19)
--   - Frozen suppressed aggregate insights snapshots & audience-bound board exports (B14/B15/B16)
--   - Idempotency ledger across all versioned district-launch mutations (B01-B20)

ALTER TABLE district_admin_invites
  ADD COLUMN IF NOT EXISTS declined_at timestamptz,
  ADD COLUMN IF NOT EXISTS declined_by uuid REFERENCES users(id);
--> statement-breakpoint
CREATE TABLE district_launch_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  sign_in_mode text NOT NULL DEFAULT 'password_sso' CHECK (sign_in_mode IN ('password_sso', 'sso', 'password')),
  roster_source text NOT NULL DEFAULT 'csv' CHECK (roster_source IN ('csv', 'oneroster', 'clever', 'classlink')),
  personalized_learning text NOT NULL DEFAULT 'enabled' CHECK (personalized_learning IN ('enabled', 'review')),
  homework_mode text NOT NULL DEFAULT 'socratic' CHECK (homework_mode IN ('socratic', 'disabled')),
  parent_requests_policy text NOT NULL DEFAULT 'review' CHECK (parent_requests_policy IN ('allowed', 'review', 'disabled')),
  sign_in_verified boolean NOT NULL DEFAULT false,
  sign_in_verified_at timestamptz,
  sign_in_verified_ref text,
  agreement_verified boolean NOT NULL DEFAULT false,
  agreement_version text,
  agreement_signatory_id uuid REFERENCES users(id),
  agreement_signed_at timestamptz,
  source text NOT NULL DEFAULT 'district_launch_policy',
  updated_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE district_launch_policies ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON district_launch_policies
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid OR NULLIF(current_setting('app.tenant_id', true), '') IS NULL);
--> statement-breakpoint
CREATE TABLE district_campus_setup_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  term_id text NOT NULL DEFAULT 'term-current',
  terms text NOT NULL DEFAULT 'Current academic term',
  roster_source text NOT NULL DEFAULT 'Reviewed CSV import',
  academic_year text NOT NULL DEFAULT '2026-2027',
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  confirmed boolean NOT NULL DEFAULT false,
  confirmed_by uuid REFERENCES users(id),
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, school_id)
);
--> statement-breakpoint
ALTER TABLE district_campus_setup_receipts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON district_campus_setup_receipts
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid OR NULLIF(current_setting('app.tenant_id', true), '') IS NULL);
--> statement-breakpoint
CREATE TABLE district_staff_import_previews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  scope_id text NOT NULL,
  role text NOT NULL CHECK (role IN ('SCHOOL_ADMIN', 'TEACHER')),
  content_hash text NOT NULL,
  revision text NOT NULL,
  rows_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  valid_lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  expires_at timestamptz NOT NULL,
  committed_batch_id uuid,
  committed_at timestamptz,
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX idx_district_staff_import_previews_tenant ON district_staff_import_previews (tenant_id, role, created_at DESC);
--> statement-breakpoint
ALTER TABLE district_staff_import_previews ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON district_staff_import_previews
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid OR NULLIF(current_setting('app.tenant_id', true), '') IS NULL);
--> statement-breakpoint
CREATE TABLE district_class_setup_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  classroom_id uuid NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  term_id text NOT NULL DEFAULT 'term-current',
  display_label text NOT NULL DEFAULT '',
  discovery_window_label text NOT NULL DEFAULT 'School schedule' CHECK (discovery_window_label IN ('School schedule', 'Morning instruction', 'Afternoon instruction')),
  proposed_discovery_window jsonb,
  preference_revision integer NOT NULL DEFAULT 1 CHECK (preference_revision > 0),
  roster_revision integer NOT NULL DEFAULT 1 CHECK (roster_revision > 0),
  reconciled_at timestamptz,
  reconciled_by uuid REFERENCES users(id),
  updated_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, classroom_id, term_id)
);
--> statement-breakpoint
ALTER TABLE district_class_setup_preferences ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON district_class_setup_preferences
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid OR NULLIF(current_setting('app.tenant_id', true), '') IS NULL);
--> statement-breakpoint
CREATE TABLE district_roster_discrepancies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  classroom_id uuid NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  term_id text NOT NULL DEFAULT 'term-current',
  category text NOT NULL CHECK (category IN ('missing_enrollment', 'extra_enrollment', 'assignment_mismatch')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  observed_roster_revision text NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  readback_ref text,
  reason_code text,
  reported_by uuid NOT NULL REFERENCES users(id),
  reported_at timestamptz NOT NULL DEFAULT now(),
  resolved_by uuid REFERENCES users(id),
  resolved_at timestamptz
);
--> statement-breakpoint
CREATE UNIQUE INDEX idx_district_roster_discrepancy_open_class
  ON district_roster_discrepancies (tenant_id, classroom_id, term_id)
  WHERE status = 'open';
--> statement-breakpoint
CREATE INDEX idx_district_roster_discrepancy_school
  ON district_roster_discrepancies (tenant_id, school_id, status, reported_at DESC);
--> statement-breakpoint
ALTER TABLE district_roster_discrepancies ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON district_roster_discrepancies
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid OR NULLIF(current_setting('app.tenant_id', true), '') IS NULL);
--> statement-breakpoint
CREATE TABLE district_admin_handoffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  proposer_id uuid NOT NULL REFERENCES users(id),
  successor_email text NOT NULL,
  successor_user_id uuid REFERENCES users(id),
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'accepted', 'declined', 'cancelled', 'expired')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  expires_at timestamptz NOT NULL,
  decided_by uuid REFERENCES users(id),
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX idx_district_admin_handoffs_open_tenant
  ON district_admin_handoffs (tenant_id)
  WHERE status = 'proposed';
--> statement-breakpoint
ALTER TABLE district_admin_handoffs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON district_admin_handoffs
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid OR NULLIF(current_setting('app.tenant_id', true), '') IS NULL);
--> statement-breakpoint
CREATE TABLE district_exit_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  opened_by uuid NOT NULL REFERENCES users(id),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'archive_requested', 'nonrenewal_recorded', 'closed')),
  legal_hold boolean NOT NULL DEFAULT false,
  next_owner text NOT NULL DEFAULT 'District data steward',
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  nonrenewal_recorded_at timestamptz,
  archive_requested_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX idx_district_exit_cases_open_tenant
  ON district_exit_cases (tenant_id)
  WHERE status <> 'closed';
--> statement-breakpoint
ALTER TABLE district_exit_cases ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON district_exit_cases
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid OR NULLIF(current_setting('app.tenant_id', true), '') IS NULL);
--> statement-breakpoint
CREATE TABLE district_insights_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  scope_kind text NOT NULL CHECK (scope_kind IN ('district', 'school')),
  scope_id text NOT NULL,
  scope_label text NOT NULL,
  definition_version text NOT NULL DEFAULT 'b14-b15.v1',
  filters_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  options_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  period_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  disclosure_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  rows_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL CHECK (status IN ('ready', 'empty', 'partial', 'suppressed')),
  board_released boolean NOT NULL DEFAULT false,
  data_as_of timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX idx_district_insights_snapshots_tenant
  ON district_insights_snapshots (tenant_id, scope_kind, scope_id, created_at DESC);
--> statement-breakpoint
ALTER TABLE district_insights_snapshots ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON district_insights_snapshots
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid OR NULLIF(current_setting('app.tenant_id', true), '') IS NULL);
--> statement-breakpoint
CREATE TABLE district_board_export_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  snapshot_id uuid NOT NULL REFERENCES district_insights_snapshots(id) ON DELETE CASCADE,
  audience text NOT NULL DEFAULT 'board' CHECK (audience = 'board'),
  format text NOT NULL CHECK (format IN ('pdf', 'csv')),
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('queued', 'generating', 'ready', 'failed', 'expired', 'withdrawn')),
  content_type text NOT NULL,
  artifact_body text NOT NULL,
  artifact_sha256 text NOT NULL,
  suppression_policy_version text NOT NULL,
  created_by uuid NOT NULL REFERENCES users(id),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX idx_district_board_export_jobs_tenant
  ON district_board_export_jobs (tenant_id, snapshot_id, created_at DESC);
--> statement-breakpoint
ALTER TABLE district_board_export_jobs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON district_board_export_jobs
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid OR NULLIF(current_setting('app.tenant_id', true), '') IS NULL);
--> statement-breakpoint
CREATE TABLE district_launch_idempotency (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  route_key text NOT NULL,
  operation_key text NOT NULL,
  request_hash text NOT NULL,
  status_code integer NOT NULL,
  response_body jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, actor_id, route_key, operation_key)
);
--> statement-breakpoint
ALTER TABLE district_launch_idempotency ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON district_launch_idempotency
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid OR NULLIF(current_setting('app.tenant_id', true), '') IS NULL);
