-- ============================================================================
-- DOWN migration for reports-svc 0001_reports
-- Reverses: services/reports-svc/src/db/migrations/0001_reports.sql
-- Hand-written, reviewed 2026-07-16. Exercised by the blocking migration-cycle
-- CI job (packages/db/scripts/verify-sql-migrations-cycle.mjs).
-- Runner wraps this file in one transaction — no BEGIN/COMMIT here.
-- ============================================================================

-- IRREVERSIBLE: dropping these tables discards report run history/lineage,
-- schedules and quota counters. Rendered artifacts themselves live in object
-- storage and are NOT deleted. Restore path: re-apply the forward migration;
-- restore rows from a database backup if run history must be preserved.

-- Children before parents (report_run_lineage FK → report_runs).
DROP TABLE IF EXISTS report_quota_daily;
DROP TABLE IF EXISTS report_run_lineage;
DROP TABLE IF EXISTS report_schedules;
DROP TABLE IF EXISTS report_runs;
