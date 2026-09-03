-- District-to-classroom IEP journey (design handoff 2026-09; red-team
-- 2026-09-03 P0-08 / P1-12) — additive, reversible.
--
-- sped_team_memberships.effective_at: case-manager assignment / reassignment
--   is effective-dated (S5 `team.bootstrap_case_manager`).
--
-- sped_implementation_responsibilities: the implementation loop gains a
--   lifecycle (pending_ack | acknowledged | reassigned | superseded |
--   blocked), an effective window, who assigned it and when, supersession,
--   a client idempotency key and an optimistic-concurrency revision (S12).
--   Rows that were already acknowledged are backfilled to `acknowledged`.
--
-- sped_implementation_blockers: "I can't implement this" escalations
--   against one responsibility — notifies the case manager, yields a
--   receipt, never pauses the plan. RLS backstop follows 0222 exactly.

ALTER TABLE "sped_team_memberships" ADD COLUMN IF NOT EXISTS "effective_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "sped_implementation_responsibilities" ADD COLUMN IF NOT EXISTS "state" varchar(20) DEFAULT 'pending_ack' NOT NULL;
--> statement-breakpoint
ALTER TABLE "sped_implementation_responsibilities" ADD COLUMN IF NOT EXISTS "effective_start" date;
--> statement-breakpoint
ALTER TABLE "sped_implementation_responsibilities" ADD COLUMN IF NOT EXISTS "effective_end" date;
--> statement-breakpoint
ALTER TABLE "sped_implementation_responsibilities" ADD COLUMN IF NOT EXISTS "assigned_by" uuid;
--> statement-breakpoint
ALTER TABLE "sped_implementation_responsibilities" ADD COLUMN IF NOT EXISTS "assigned_at" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
ALTER TABLE "sped_implementation_responsibilities" ADD COLUMN IF NOT EXISTS "superseded_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "sped_implementation_responsibilities" ADD COLUMN IF NOT EXISTS "idempotency_key" varchar(120);
--> statement-breakpoint
ALTER TABLE "sped_implementation_responsibilities" ADD COLUMN IF NOT EXISTS "revision" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
UPDATE "sped_implementation_responsibilities" SET "state" = 'acknowledged' WHERE "acknowledged_at" IS NOT NULL AND "state" = 'pending_ack';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_impl_responsibilities_person_state_idx" ON "sped_implementation_responsibilities" ("tenant_id", "person_id", "state");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_impl_responsibilities_idem_uq" ON "sped_implementation_responsibilities" ("tenant_id", "idempotency_key") WHERE "idempotency_key" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_implementation_blockers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "version_id" uuid NOT NULL REFERENCES "sped_iep_versions"("id"),
  "responsibility_id" uuid NOT NULL REFERENCES "sped_implementation_responsibilities"("id"),
  "raised_by" uuid NOT NULL,
  "reason_code" varchar(40) NOT NULL,
  "reason" text NOT NULL,
  "urgency" varchar(20) NOT NULL,
  "context_code" varchar(40),
  "class_context" varchar(200),
  "temporary_mitigation" text,
  "state" varchar(20) DEFAULT 'open' NOT NULL,
  "notified_case_manager_id" uuid,
  "notified_at" timestamp with time zone,
  "response" text,
  "responded_by" uuid,
  "responded_at" timestamp with time zone,
  "resolved_by" uuid,
  "resolved_at" timestamp with time zone,
  "idempotency_key" varchar(120),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "source" varchar(30) DEFAULT 'human_entry' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "data_classification" varchar(40) DEFAULT 'iep_legal_record' NOT NULL,
  "retention_class" varchar(40) DEFAULT 'legal_record_retention' NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_impl_blockers_tenant_state_idx" ON "sped_implementation_blockers" ("tenant_id", "state");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_impl_blockers_responsibility_idx" ON "sped_implementation_blockers" ("responsibility_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_impl_blockers_case_manager_idx" ON "sped_implementation_blockers" ("tenant_id", "notified_case_manager_id", "state");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_impl_blockers_idem_uq" ON "sped_implementation_blockers" ("tenant_id", "idempotency_key") WHERE "idempotency_key" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE sped_implementation_blockers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_implementation_blockers_tenant_isolation ON sped_implementation_blockers;
--> statement-breakpoint
CREATE POLICY sped_implementation_blockers_tenant_isolation ON sped_implementation_blockers
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
