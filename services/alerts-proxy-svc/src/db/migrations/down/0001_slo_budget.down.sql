-- ============================================================================
-- DOWN migration for alerts-proxy-svc 0001_slo_budget
-- Reverses: services/alerts-proxy-svc/src/db/migrations/0001_slo_budget.sql
-- Hand-written, reviewed 2026-07-16. Exercised by the blocking migration-cycle
-- CI job (packages/db/scripts/verify-sql-migrations-cycle.mjs).
-- Runner wraps this file in one transaction — no BEGIN/COMMIT here.
--
-- NOTE: the NORMALIZED SLO schema (slo_definitions/slo_objectives/…) lives in
-- the packages/db chain (drizzle 0160 / migrations 0054) and is rolled back by
-- THOSE down files — this file only reverses the service-local Sprint 8 SQL.
-- ============================================================================

-- IRREVERSIBLE: dropping these tables discards SLO definitions, rolling
-- observation counters and the alert dedupe ledger. Restore path: re-apply the
-- forward migration and restore rows from a database backup (the dedupe ledger
-- self-heals: restarts simply re-page once per open alert).

DROP TABLE IF EXISTS alert_dedupe;
DROP TABLE IF EXISTS slo_observations;
DROP TABLE IF EXISTS slos;
