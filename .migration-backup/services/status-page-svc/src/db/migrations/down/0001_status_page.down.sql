-- ============================================================================
-- DOWN migration for status-page-svc 0001_status_page
-- Reverses: services/status-page-svc/src/db/migrations/0001_status_page.sql
-- Hand-written, reviewed 2026-07-16. Exercised by the blocking migration-cycle
-- CI job (packages/db/scripts/verify-sql-migrations-cycle.mjs).
-- Runner wraps this file in one transaction — no BEGIN/COMMIT here.
-- ============================================================================

-- IRREVERSIBLE: dropping these tables discards status-page components,
-- incidents, updates, maintenances and subscribers. Restore path: re-apply the
-- forward migration and restore rows from a database backup.

-- Children before parents (incident_updates FK → status_incidents).
DROP TABLE IF EXISTS subscribers;
DROP TABLE IF EXISTS maintenances;
DROP TABLE IF EXISTS incident_updates;
DROP TABLE IF EXISTS status_incidents;
DROP TABLE IF EXISTS status_components;
