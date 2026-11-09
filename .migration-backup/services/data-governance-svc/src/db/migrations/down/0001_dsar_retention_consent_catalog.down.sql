-- ============================================================================
-- DOWN migration for data-governance-svc 0001_dsar_retention_consent_catalog
-- Reverses: services/data-governance-svc/src/db/migrations/0001_dsar_retention_consent_catalog.sql
-- Hand-written, reviewed 2026-07-16. Exercised by the blocking migration-cycle
-- CI job (packages/db/scripts/verify-sql-migrations-cycle.mjs).
-- Runner wraps this file in one transaction — no BEGIN/COMMIT here.
-- ============================================================================

-- IRREVERSIBLE: dropping these tables discards DSAR requests + their
-- append-only timelines, retention policies, the consent ledger and the data
-- catalog — compliance-relevant records. Restore path: restore from a database
-- backup taken before the rollback; DSAR SLA clocks must be re-established
-- from the restored rows.

DROP TABLE IF EXISTS data_catalog;
DROP TABLE IF EXISTS consents;
DROP TABLE IF EXISTS retention_policies;
DROP TABLE IF EXISTS dsar_events;
DROP TABLE IF EXISTS dsar_requests;
