-- Tenant ownership on the tenant-service district hierarchy (tenant-svc
-- hardening). Adds tenant_id so every district/school/class/roster read and
-- mutation can be authorized and filtered against the caller's tenant. Legacy
-- rows are backfilled to id (the historical district-is-tenant convention).

ALTER TABLE "tenant_service_districts"
  ADD COLUMN IF NOT EXISTS "tenant_id" uuid;
--> statement-breakpoint
UPDATE "tenant_service_districts" SET "tenant_id" = "id" WHERE "tenant_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "tenant_service_districts"
  ALTER COLUMN "tenant_id" SET NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tenant_service_districts_tenant_idx"
  ON "tenant_service_districts" USING btree ("tenant_id");
--> statement-breakpoint
-- external_id is unique within a tenant, not globally: drop the global unique
-- index/constraint and recreate it scoped to (tenant_id, external_id). The
-- original may exist as a constraint (backed by an index) or a plain index,
-- so drop both forms defensively.
ALTER TABLE "tenant_service_districts"
  DROP CONSTRAINT IF EXISTS "tenant_service_district_external_id_uq";
--> statement-breakpoint
DROP INDEX IF EXISTS "tenant_service_district_external_id_uq";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tenant_service_district_external_id_uq"
  ON "tenant_service_districts" USING btree ("tenant_id", "external_id");
--> statement-breakpoint
-- Defense-in-depth RLS: when the app sets app.current_tenant_id, rows are
-- constrained to that tenant even if a query forgets the WHERE clause. The
-- policy is permissive when the GUC is unset (owner/migration connections and
-- platform_admin service paths that select across tenants), matching the
-- repo's existing RLS-backstop model (migration 0106).
ALTER TABLE "tenant_service_districts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_service_districts_tenant_isolation" ON "tenant_service_districts";
--> statement-breakpoint
CREATE POLICY "tenant_service_districts_tenant_isolation" ON "tenant_service_districts"
  USING (
    current_setting('app.current_tenant_id', true) IS NULL
    OR current_setting('app.current_tenant_id', true) = ''
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  )
  WITH CHECK (
    current_setting('app.current_tenant_id', true) IS NULL
    OR current_setting('app.current_tenant_id', true) = ''
    OR tenant_id::text = current_setting('app.current_tenant_id', true)
  );
