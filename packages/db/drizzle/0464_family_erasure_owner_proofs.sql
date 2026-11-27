CREATE TABLE family_erasure_owner_proofs (
  dsar_id uuid NOT NULL REFERENCES dsar_requests(id),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  owner text NOT NULL,
  proof jsonb NOT NULL,
  prior_proofs jsonb NOT NULL DEFAULT '[]',
  recorded_by uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (dsar_id, owner)
);
--> statement-breakpoint
ALTER TABLE family_erasure_owner_proofs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE family_erasure_owner_proofs FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY family_erasure_owner_tenant ON family_erasure_owner_proofs
  USING (tenant_id = nullif(current_setting('app.tenant_id', true),'')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true),'')::uuid);
--> statement-breakpoint
CREATE TABLE family_erasure_owner_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dsar_id uuid NOT NULL REFERENCES dsar_requests(id),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  owner text NOT NULL,
  provider_refs jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','dispatching','dispatched','confirmed')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  dispatched_at timestamptz,
  case_digest text,
  dispatched_by uuid,
  confirmed_result jsonb,
  UNIQUE(dsar_id,owner)
);
--> statement-breakpoint
CREATE INDEX family_erasure_owner_due ON family_erasure_owner_tasks(next_attempt_at)
 WHERE status IN ('queued','dispatching');
--> statement-breakpoint
ALTER TABLE family_erasure_owner_tasks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE family_erasure_owner_tasks FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY family_erasure_task_tenant ON family_erasure_owner_tasks
 USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid);
