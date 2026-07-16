-- SLO + error-budget schema (Sprint 8).
--
-- SUPERSEDED: the `slos` / `slo_observations` sketch below is replaced by
-- packages/db/migrations/0054_slo_normalized.sql (journaled as
-- packages/db/drizzle/0160_slo_normalized.sql), which creates the normalized
-- slo_definitions / slo_objectives / slo_observation_events /
-- slo_observed_windows tables and data-migrates any rows from these legacy
-- tables (and from the retired service_runtime_state JSONB snapshot). This
-- file is kept for history; do not apply it to new databases.
-- The alert_dedupe table remains the authoritative sketch for a durable
-- dedupe ledger if/when the in-process AlertDeduper is persisted.

BEGIN;

CREATE TABLE IF NOT EXISTS slos (
  id              TEXT PRIMARY KEY,
  service         TEXT NOT NULL,
  tenant_id       TEXT,                 -- NULL = service-wide
  name            TEXT NOT NULL,
  target          DOUBLE PRECISION NOT NULL CHECK (target > 0 AND target < 1),
  window_days     INTEGER NOT NULL DEFAULT 30,
  indicator_query TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_slos_service ON slos (service, tenant_id);

-- Rolling observed good/bad event counts per service (+ optional tenant),
-- populated from the indicator query by a scrape job.
CREATE TABLE IF NOT EXISTS slo_observations (
  service     TEXT NOT NULL,
  tenant_id   TEXT NOT NULL DEFAULT '',  -- '' = service-wide
  good_events BIGINT NOT NULL DEFAULT 0,
  bad_events  BIGINT NOT NULL DEFAULT 0,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (service, tenant_id)
);

-- Dedupe ledger so restarts don't re-page on alerts already seen.
CREATE TABLE IF NOT EXISTS alert_dedupe (
  fingerprint TEXT PRIMARY KEY,
  status      TEXT NOT NULL,
  first_seen  TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen   TIMESTAMPTZ NOT NULL DEFAULT now(),
  count       INTEGER NOT NULL DEFAULT 1
);

COMMIT;
