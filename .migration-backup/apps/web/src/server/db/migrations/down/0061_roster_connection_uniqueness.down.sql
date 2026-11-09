-- Down migration for 0061_roster_connection_uniqueness.
-- Removes the uniqueness guarantee only. The up's dedupe DELETE is not
-- reversed: the surviving row per (tenant, provider) is the canonical
-- mirror (upstream-linked preferred, then oldest), and re-minting the
-- race-created duplicates it removed would recreate the B02 defect.
DROP INDEX IF EXISTS "roster_conn_tenant_provider_uq";
