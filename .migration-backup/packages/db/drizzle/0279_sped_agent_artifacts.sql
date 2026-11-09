-- F09 + F07-B — durable agent artifacts and honest serving-identity provenance.
--
-- F09: sped_agent_turns gains `response` — the full VALIDATED
-- AgentTurnResponse exactly as rendered to the user (post citation and
-- policy gates). This is NOT a scratchpad and never raw model output: it is
-- the already-user-visible content, persisted so replay (idempotent request
-- key) and typed artifact actions (save draft / create task / submit
-- recommendation) reconstruct the same validated content instead of a lossy
-- 280-char truncation. NULL on pre-migration rows (replay falls back to the
-- concise explanation).
--
-- F07-B: sped_agent_turns gains `requested_identity` — the REQUESTED
-- serving identity {model, modelVersion, promptVersion, deploymentId,
-- hostingMode}, written only on model-backed turns, where `envelope` now
-- carries the identity ai-svc VERIFIED it actually served. Requested vs
-- served identity is stored separately, never conflated; pre-migration rows
-- keep their (request-side) envelopes untouched — no backfill fabricates a
-- served identity that was never proven.
--
-- F09: sped_agent_drafts — durable, NON-AUTHORITATIVE drafts created only
-- by an explicit typed action from an immutable validated source turn.
-- A draft never mutates the legal record and never activates a version.
-- Idempotent per (session_id, request_key) so concurrent identical save
-- actions land exactly one row. RLS tenant isolation matches every other
-- sped_* table (0222 pattern).
ALTER TABLE "sped_agent_turns" ADD COLUMN "response" jsonb;--> statement-breakpoint
ALTER TABLE "sped_agent_turns" ADD COLUMN "requested_identity" jsonb;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sped_agent_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"district_id" uuid NOT NULL,
	"school_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"base_version_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"turn_id" uuid NOT NULL,
	"request_key" varchar(160) NOT NULL,
	"mode" varchar(40) NOT NULL,
	"title" text NOT NULL,
	"segments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"proposal" jsonb,
	"content_hash" varchar(80) NOT NULL,
	"state" varchar(20) DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"source" varchar(30) DEFAULT 'human_entry' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"superseded_by_id" uuid,
	"correction_of_id" uuid,
	"correction_reason" text,
	"data_classification" varchar(40) DEFAULT 'operational_aggregate' NOT NULL,
	"retention_class" varchar(40) DEFAULT 'operational_retention' NOT NULL
);--> statement-breakpoint
ALTER TABLE "sped_agent_drafts" ADD CONSTRAINT "sped_agent_drafts_session_id_sped_agent_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sped_agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sped_agent_drafts" ADD CONSTRAINT "sped_agent_drafts_turn_id_sped_agent_turns_id_fk" FOREIGN KEY ("turn_id") REFERENCES "public"."sped_agent_turns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sped_agent_drafts_request_key_uq" ON "sped_agent_drafts" ("session_id","request_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_agent_drafts_tenant_learner_idx" ON "sped_agent_drafts" ("tenant_id","learner_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_agent_drafts_plan_idx" ON "sped_agent_drafts" ("tenant_id","plan_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_agent_drafts_turn_idx" ON "sped_agent_drafts" ("turn_id");--> statement-breakpoint
ALTER TABLE sped_agent_drafts ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS sped_agent_drafts_tenant_isolation ON sped_agent_drafts;--> statement-breakpoint
CREATE POLICY sped_agent_drafts_tenant_isolation ON sped_agent_drafts
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
