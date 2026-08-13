-- Wave-3 integration follow-ups on the canonical IEP legal record
-- (@aivo/db packages/db/src/schema/sped-iep-core.ts, sped-iep-process.ts).
-- Closes IMPLEMENTATION_REPORT.md §14 follow-ups #1, #2 (schema half), #8,
-- #9: an append-only plan-lifecycle-transition ledger, rights-transfer
-- fields on the plan head, nullable evidence-linkage columns on goal
-- observations (so unlinked evidence can persist as a literal row), and a
-- notice -> recommendation link for the minor-chain parent-notification
-- step.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_lifecycle_transitions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL,
  "district_id" uuid NOT NULL,
  "school_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "sped_iep_plans"("id"),
  "from_state" varchar(30) NOT NULL,
  "to_state" varchar(30) NOT NULL,
  "actor_person_id" uuid,
  "actor_kind" varchar(10) DEFAULT 'human' NOT NULL,
  "reason" text NOT NULL,
  "evidence_snapshot_id" uuid,
  "correlation_id" varchar(160),
  "causation_id" varchar(160),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_lifecycle_transitions_tenant_plan_idx"
  ON "sped_lifecycle_transitions" ("tenant_id", "plan_id");
--> statement-breakpoint
ALTER TABLE "sped_iep_plans" ADD COLUMN IF NOT EXISTS "rights_transferred_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "sped_iep_plans" ADD COLUMN IF NOT EXISTS "rights_transfer_notice_id" uuid;
--> statement-breakpoint
ALTER TABLE "sped_notices" ADD COLUMN IF NOT EXISTS "linked_recommendation_id" uuid;
--> statement-breakpoint
ALTER TABLE "sped_goal_observations" ALTER COLUMN "plan_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "sped_goal_observations" ALTER COLUMN "version_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "sped_goal_observations" ALTER COLUMN "goal_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "sped_goal_observations" ALTER COLUMN "measurement_plan_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "sped_goal_observations" ALTER COLUMN "measurement_plan_version" DROP NOT NULL;
