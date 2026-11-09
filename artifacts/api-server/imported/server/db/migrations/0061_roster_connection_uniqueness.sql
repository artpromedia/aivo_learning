-- B02: concurrent first-connect used select-then-insert with no uniqueness
-- guarantee — two racing requests created two mirror rows for one provider.
-- Dedupe deterministically (prefer a row already linked upstream, then the
-- oldest), then enforce one mirror row per (tenant, provider).
DELETE FROM roster_connections rc
WHERE rc.id NOT IN (
  SELECT DISTINCT ON (tenant_id, provider) id
  FROM roster_connections
  ORDER BY tenant_id, provider, (remote_connection_id IS NULL), created_at
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "roster_conn_tenant_provider_uq" ON "roster_connections" ("tenant_id", "provider");
