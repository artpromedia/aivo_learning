-- Normalized SLO persistence for alerts-proxy-svc (journaled copy of the
-- hand-numbered packages/db/migrations/0054_slo_normalized.sql — both are
-- fully idempotent so either order of application is safe).
--
-- Replaces two legacy stores:
--   (a) the whole-store JSONB snapshot in service_runtime_state
--       (service = 'alerts-proxy-svc', state = { slos: [...], observed: [...] })
--       written by the retired src/slo/persistence.ts hydrate/persist hooks;
--   (b) the service-local schema sketch services/alerts-proxy-svc/src/db/
--       migrations/0001_slo_budget.sql (`slos` / `slo_observations`), which
--       may exist on some long-lived databases.
--
-- tenant_id / tenant_key are TEXT with NO foreign key to tenants(id) on
-- purpose: the runtime API uses external tenant keys (e.g.
-- "tenant-springfield") from Alertmanager labels — not tenants.id uuids.
CREATE TABLE IF NOT EXISTS "slo_definitions" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "service" text NOT NULL,
  "tenant_id" text,
  "name" text NOT NULL,
  "indicator_query" text DEFAULT '' NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_slo_definitions_service_tenant" ON "slo_definitions" ("service","tenant_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "slo_objectives" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slo_id" varchar(64) NOT NULL REFERENCES "slo_definitions"("id") ON DELETE CASCADE,
  "target" double precision NOT NULL CONSTRAINT "slo_objectives_target_fraction" CHECK ("target" > 0 AND "target" < 1),
  "window_days" integer DEFAULT 30 NOT NULL,
  "effective_from" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_slo_objectives_slo_effective" ON "slo_objectives" ("slo_id","effective_from" DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "slo_observation_events" (
  "id" bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "service" text NOT NULL,
  "tenant_key" text DEFAULT '' NOT NULL,
  "good_delta" bigint DEFAULT 0 NOT NULL,
  "bad_delta" bigint DEFAULT 0 NOT NULL,
  "source" text DEFAULT 'ingest' NOT NULL,
  "observed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_slo_observation_events_service_tenant_observed" ON "slo_observation_events" ("service","tenant_key","observed_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "slo_observed_windows" (
  "service" text NOT NULL,
  "tenant_key" text DEFAULT '' NOT NULL,
  "good_events" bigint DEFAULT 0 NOT NULL,
  "bad_events" bigint DEFAULT 0 NOT NULL,
  "window_started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "slo_observed_windows_pkey" PRIMARY KEY ("service","tenant_key")
);
--> statement-breakpoint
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
--> statement-breakpoint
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
--> statement-breakpoint
DO $$
BEGIN
  IF to_regclass('public.service_runtime_state') IS NOT NULL THEN
    DELETE FROM service_runtime_state WHERE service = 'alerts-proxy-svc';
  END IF;
END $$;
