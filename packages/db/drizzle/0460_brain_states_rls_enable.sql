-- J4.2 (staged RLS, step 1 of 2): tenant isolation policy on brain_states.
-- ENABLE (not FORCE): the table-owner connections every service uses today
-- keep working unchanged, while any non-owner role sees and writes only the
-- rows of the tenant in `app.tenant_id` (and nothing when it is unset).
-- FORCE lands in a later migration, once every caller runs inside
-- `withTenantContext` and brain-svc is the only writer.
ALTER TABLE "brain_states" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "brain_states_tenant" ON "brain_states";
--> statement-breakpoint
CREATE POLICY "brain_states_tenant" ON "brain_states"
  USING ("tenant_id"::text = current_setting('app.tenant_id', true))
  WITH CHECK ("tenant_id"::text = current_setting('app.tenant_id', true));
