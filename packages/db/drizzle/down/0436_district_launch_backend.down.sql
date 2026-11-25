DROP POLICY IF EXISTS tenant_isolation ON district_launch_idempotency;
DROP TABLE IF EXISTS district_launch_idempotency;

DROP POLICY IF EXISTS tenant_isolation ON district_board_export_jobs;
DROP INDEX IF EXISTS idx_district_board_export_jobs_tenant;
DROP TABLE IF EXISTS district_board_export_jobs;

DROP POLICY IF EXISTS tenant_isolation ON district_insights_snapshots;
DROP INDEX IF EXISTS idx_district_insights_snapshots_tenant;
DROP TABLE IF EXISTS district_insights_snapshots;

DROP POLICY IF EXISTS tenant_isolation ON district_exit_cases;
DROP INDEX IF EXISTS idx_district_exit_cases_open_tenant;
DROP TABLE IF EXISTS district_exit_cases;

DROP POLICY IF EXISTS tenant_isolation ON district_admin_handoffs;
DROP INDEX IF EXISTS idx_district_admin_handoffs_open_tenant;
DROP TABLE IF EXISTS district_admin_handoffs;

DROP POLICY IF EXISTS tenant_isolation ON district_roster_discrepancies;
DROP INDEX IF EXISTS idx_district_roster_discrepancy_school;
DROP INDEX IF EXISTS idx_district_roster_discrepancy_open_class;
DROP TABLE IF EXISTS district_roster_discrepancies;

DROP POLICY IF EXISTS tenant_isolation ON district_class_setup_preferences;
DROP TABLE IF EXISTS district_class_setup_preferences;

DROP POLICY IF EXISTS tenant_isolation ON district_staff_import_previews;
DROP INDEX IF EXISTS idx_district_staff_import_previews_tenant;
DROP TABLE IF EXISTS district_staff_import_previews;

DROP POLICY IF EXISTS tenant_isolation ON district_campus_setup_receipts;
DROP TABLE IF EXISTS district_campus_setup_receipts;

DROP POLICY IF EXISTS tenant_isolation ON district_launch_policies;
DROP TABLE IF EXISTS district_launch_policies;

ALTER TABLE IF EXISTS district_admin_invites
  DROP COLUMN IF EXISTS declined_by,
  DROP COLUMN IF EXISTS declined_at;
