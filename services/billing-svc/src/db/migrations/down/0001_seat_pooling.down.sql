-- ============================================================================
-- DOWN migration for billing-svc 0001_seat_pooling
-- Reverses: services/billing-svc/src/db/migrations/0001_seat_pooling.sql
-- Hand-written, reviewed 2026-07-16. Exercised by the blocking migration-cycle
-- CI job (packages/db/scripts/verify-sql-migrations-cycle.mjs).
-- Runner wraps this file in one transaction — no BEGIN/COMMIT here.
--
-- The forward file references tenants/users from the packages/db chain; this
-- down file only drops the seat-pooling objects it created — the referenced
-- core tables are untouched.
-- ============================================================================

-- IRREVERSIBLE: dropping these tables discards district seat pools, the
-- allocation log/history and the Stripe invoice cache. Restore path: re-apply
-- the forward migration and restore rows from a database backup (invoices_cache
-- is a cache and re-hydrates from Stripe).

DROP TABLE IF EXISTS invoices_cache;
DROP TABLE IF EXISTS seat_allocation_history;
DROP TABLE IF EXISTS seat_allocations;
DROP TABLE IF EXISTS seat_pools;
