-- PR3-P0-02 consolidation: the web roster_connections mirror links to its
-- canonical integration-svc connection (integration_connections.id).
ALTER TABLE "roster_connections" ADD COLUMN IF NOT EXISTS "remote_connection_id" text;
