-- Normalized SLO persistence for alerts-proxy-svc.
--
-- Replaces two legacy stores:
--   (a) the whole-store JSONB snapshot in service_runtime_state
--       (service = 'alerts-proxy-svc', state = { slos: [...], observed: [...] })
--       written by the retired src/slo/persistence.ts hydrate/persist hooks;
--   (b) the service-local schema sketch services/alerts-proxy-svc/src/db/
--       migrations/0001_slo_budget.sql (`slos` / `slo_observations`), which
--       may exist on some long-lived databases.
--
-- Both sources are data-migrated below (idempotently — every statement is
-- safe to re-run) and the service_runtime_state row is deleted at the end.
--
-- NOTE: tenant_id / tenant_key are TEXT with NO foreign key to tenants(id) on
-- purpose. The runtime API uses external tenant keys (e.g.
-- "tenant-springfield") supplied by Alertmanager labels and dashboards; they
-- are not tenants.id uuids, so a validating FK would reject real data. The
-- (service, tenant_id) index covers the lookups.
--
-- The same DDL + data migration is journaled as
-- packages/db/drizzle/0160_slo_normalized.sql so `db:migrate` applies it on
-- every environment; this hand-written copy follows the migrations/ numbering
-- convention for operators applying out-of-band (both copies are idempotent).

BEGIN;

CREATE TABLE IF NOT EXISTS slo_definitions (
  id              VARCHAR(64) PRIMARY KEY,
  service         TEXT NOT NULL,
  tenant_id       TEXT,                    -- external tenant key; NULL = platform-wide
  name            TEXT NOT NULL,
  indicator_query TEXT NOT NULL DEFAULT '',
  version         INTEGER NOT NULL DEFAULT 1,   -- optimistic locking
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_slo_definitions_service_tenant
  ON slo_definitions (service, tenant_id);

-- Append-only objective history: current objective = latest effective_from.
CREATE TABLE IF NOT EXISTS slo_objectives (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slo_id         VARCHAR(64) NOT NULL REFERENCES slo_definitions(id) ON DELETE CASCADE,
  target         DOUBLE PRECISION NOT NULL
                   CONSTRAINT slo_objectives_target_fraction CHECK (target > 0 AND target < 1),
  window_days    INTEGER NOT NULL DEFAULT 30,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_slo_objectives_slo_effective
  ON slo_objectives (slo_id, effective_from DESC);

-- Append-only good/bad delta ledger (audit trail for the aggregates).
CREATE TABLE IF NOT EXISTS slo_observation_events (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  service     TEXT NOT NULL,
  tenant_key  TEXT NOT NULL DEFAULT '',    -- '' = service-wide
  good_delta  BIGINT NOT NULL DEFAULT 0,
  bad_delta   BIGINT NOT NULL DEFAULT 0,
  source      TEXT NOT NULL DEFAULT 'ingest',
  observed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_slo_observation_events_service_tenant_observed
  ON slo_observation_events (service, tenant_key, observed_at);

-- Rolling aggregate window, incremented atomically via ON CONFLICT upsert.
CREATE TABLE IF NOT EXISTS slo_observed_windows (
  service           TEXT NOT NULL,
  tenant_key        TEXT NOT NULL DEFAULT '',   -- '' = service-wide
  good_events       BIGINT NOT NULL DEFAULT 0,
  bad_events        BIGINT NOT NULL DEFAULT 0,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  version           INTEGER NOT NULL DEFAULT 1,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT slo_observed_windows_pkey PRIMARY KEY (service, tenant_key)
);

-- ---------------------------------------------------------------------------
-- Data migration (a): service_runtime_state JSONB snapshot → normalized rows.
-- state->'slos'     : [{id,service,tenantId,name,target,windowDays,
--                        indicatorQuery,createdAt,updatedAt}]
-- state->'observed' : [{service,tenantId,goodEvents,badEvents}]
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.service_runtime_state') IS NOT NULL THEN
    INSERT INTO slo_definitions (id, service, tenant_id, name, indicator_query, version, created_at, updated_at)
    SELECT s->>'id',
           s->>'service',
           s->>'tenantId',
           s->>'name',
           COALESCE(s->>'indicatorQuery', ''),
           1,
           COALESCE((s->>'createdAt')::timestamptz, now()),
           COALESCE((s->>'updatedAt')::timestamptz, now())
    FROM service_runtime_state r,
         jsonb_array_elements(COALESCE(r.state->'slos', '[]'::jsonb)) AS s
    WHERE r.service = 'alerts-proxy-svc'
      AND s->>'id' IS NOT NULL
      AND s->>'service' IS NOT NULL
      AND s->>'name' IS NOT NULL
    ON CONFLICT (id) DO NOTHING;

    -- One objective row per snapshot definition (idempotent via NOT EXISTS —
    -- slo_objectives has no natural unique key by design, it is history).
    INSERT INTO slo_objectives (slo_id, target, window_days, effective_from)
    SELECT s->>'id',
           (s->>'target')::double precision,
           COALESCE((s->>'windowDays')::integer, 30),
           COALESCE((s->>'createdAt')::timestamptz, now())
    FROM service_runtime_state r,
         jsonb_array_elements(COALESCE(r.state->'slos', '[]'::jsonb)) AS s
    WHERE r.service = 'alerts-proxy-svc'
      AND s->>'id' IS NOT NULL
      AND (s->>'target')::double precision > 0
      AND (s->>'target')::double precision < 1
      AND EXISTS (SELECT 1 FROM slo_definitions d WHERE d.id = s->>'id')
      AND NOT EXISTS (SELECT 1 FROM slo_objectives o WHERE o.slo_id = s->>'id');

    INSERT INTO slo_observed_windows (service, tenant_key, good_events, bad_events)
    SELECT o->>'service',
           COALESCE(o->>'tenantId', ''),
           COALESCE((o->>'goodEvents')::bigint, 0),
           COALESCE((o->>'badEvents')::bigint, 0)
    FROM service_runtime_state r,
         jsonb_array_elements(COALESCE(r.state->'observed', '[]'::jsonb)) AS o
    WHERE r.service = 'alerts-proxy-svc'
      AND o->>'service' IS NOT NULL
    ON CONFLICT (service, tenant_key) DO NOTHING;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Data migration (b): legacy service-local `slos` / `slo_observations`
-- tables (services/alerts-proxy-svc/src/db/migrations/0001_slo_budget.sql)
-- IF they exist on this database. Dynamic EXECUTE so the migration parses
-- and applies cleanly when they are absent.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.slos') IS NOT NULL THEN
    EXECUTE $sql$
      INSERT INTO slo_definitions (id, service, tenant_id, name, indicator_query, version, created_at, updated_at)
      SELECT id, service, tenant_id, name, COALESCE(indicator_query, ''), 1, created_at, updated_at
      FROM slos
      ON CONFLICT (id) DO NOTHING
    $sql$;
    EXECUTE $sql$
      INSERT INTO slo_objectives (slo_id, target, window_days, effective_from)
      SELECT s.id, s.target, COALESCE(s.window_days, 30), s.created_at
      FROM slos s
      WHERE s.target > 0 AND s.target < 1
        AND EXISTS (SELECT 1 FROM slo_definitions d WHERE d.id = s.id)
        AND NOT EXISTS (SELECT 1 FROM slo_objectives o WHERE o.slo_id = s.id)
    $sql$;
  END IF;

  IF to_regclass('public.slo_observations') IS NOT NULL THEN
    EXECUTE $sql$
      INSERT INTO slo_observed_windows (service, tenant_key, good_events, bad_events, updated_at)
      SELECT service, COALESCE(tenant_id, ''), good_events, bad_events, updated_at
      FROM slo_observations
      ON CONFLICT (service, tenant_key) DO NOTHING
    $sql$;
  END IF;
END $$;

-- The snapshot row is now fully represented in the normalized tables.
DO $$
BEGIN
  IF to_regclass('public.service_runtime_state') IS NOT NULL THEN
    DELETE FROM service_runtime_state WHERE service = 'alerts-proxy-svc';
  END IF;
END $$;

COMMIT;
