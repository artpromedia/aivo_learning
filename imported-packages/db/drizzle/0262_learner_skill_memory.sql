-- mastery-svc: forgetting-aware memory state (Workstream 3, GAP ledger row 2).
--
-- STAGED DDL. Drizzle (packages/db/drizzle) owns platform migrations; that
-- package is outside this workstream's write scope, so the reviewed forward
-- and down migrations are staged HERE, in the owning service, ready to be
-- journaled verbatim as the next numbered packages/db/drizzle migration
-- (plus the Drizzle schema twin in packages/db/src/schema) by the db owner.
-- The SQLAlchemy twin (src/mastery_svc/models/tables.py LearnerSkillMemory)
-- is the runtime model and creates the table for standalone/test runs via
-- create_all(checkfirst=True), exactly like learner_skill_mastery.
--
-- Design: a 1:1 MEMORY companion to learner_skill_mastery — NOT a second
-- mastery store. p_mastery/theta and the evidence tallies remain on the
-- mastery row; this table carries only the retention constructs (stability,
-- spacing, retention status, probe ledger counters). Honest nulls: a NULL
-- estimate means "no defensible estimate", never a default. Delayed-probe
-- idempotency rides the existing mastery_observations.event_id unique key
-- (probe_id == event_id), so no second idempotency ledger exists.
CREATE TABLE IF NOT EXISTS "learner_skill_memory" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"learner_id" uuid NOT NULL,
	"tenant_id" uuid,
	"skill_id" text NOT NULL,
	"subject" text NOT NULL,
	"retention_status" text DEFAULT 'unverified' NOT NULL,
	"memory_stability_days" double precision,
	"forgetting_rate" double precision,
	"review_interval_days" double precision,
	"next_review_at" timestamp,
	"review_priority" double precision,
	"last_independent_retrieval_at" timestamp,
	"last_supported_retrieval_at" timestamp,
	"last_delayed_probe_at" timestamp,
	"last_exposure_at" timestamp,
	"probe_verified_count" integer DEFAULT 0 NOT NULL,
	"probe_lapse_count" integer DEFAULT 0 NOT NULL,
	"verified_since_lapse" integer DEFAULT 0 NOT NULL,
	"model_version" text DEFAULT 'deterministic-curve-v1' NOT NULL,
	"calibration_version" text,
	"policy_version" text DEFAULT 'mastery-retention-v1' NOT NULL,
	"observed_state_version" integer DEFAULT 0 NOT NULL,
	"computed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_learner_skill_memory" ON "learner_skill_memory" USING btree ("learner_id","skill_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_lsmem_learner" ON "learner_skill_memory" USING btree ("learner_id");--> statement-breakpoint
-- Review-due queue scan: tenant-scoped, ordered by next_review_at.
CREATE INDEX IF NOT EXISTS "idx_lsmem_tenant_review" ON "learner_skill_memory" USING btree ("tenant_id","next_review_at");
