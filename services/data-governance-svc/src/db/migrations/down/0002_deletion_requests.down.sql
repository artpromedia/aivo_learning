-- ============================================================================
-- DOWN migration for data-governance-svc 0002_deletion_requests
-- Reverses: services/data-governance-svc/src/db/migrations/0002_deletion_requests.sql
-- Hand-written, reviewed 2026-07-16. Exercised by the blocking migration-cycle
-- CI job (packages/db/scripts/verify-sql-migrations-cycle.mjs).
-- Runner wraps this file in one transaction — no BEGIN/COMMIT here.
-- ============================================================================

-- IRREVERSIBLE: dropping this table discards in-flight COPPA/FERPA
-- right-to-be-forgotten deletion requests (the failure mode the forward
-- migration exists to prevent). Restore path: restore from a database backup
-- taken before the rollback and resume the deletion lifecycle from the
-- restored statuses.

DROP TABLE IF EXISTS deletion_requests;
