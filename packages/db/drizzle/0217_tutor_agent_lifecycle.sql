-- All-Tutors Agentic Program — Spec 5 (Tutor Agent Operations console):
-- the persisted per-tutor lifecycle store the runtime actually consumes.
--
-- 1. tutor_agent_lifecycle: one row per canonical tutor. `stage` uses the
--    CONTRACT vocabulary (TUTOR_AGENT_READINESS_STATES in
--    packages/aivo-intelligence-contracts/src/tutor-agent.ts) — the console
--    legend maps Spec-5 display names onto it; the frozen contract is never
--    renamed. `rollout_percent` gates agent-session admission
--    deterministically (stable learner hash mod 100). `recert_required`
--    blocks stage-advance actions server-side until cleared by a second
--    approver. Absent row = the profile registry's compile-time state
--    governs (no persisted override), never a fabricated stage.
--
-- 2. tutor_agent_tool_controls: per-(tutor, domain tool) operator kill
--    switch. A disabled tool is skipped by the orchestrator's tool dispatch
--    exactly as if the tool had errored — the existing honest alternate
--    path serves; nothing fabricates a tool result.
--
-- 3. tutor_agent_incidents: the operator incident record for a tutor —
--    open/resolve with reasons, optionally pinning decision-trace ids.
--    Incidents never gate serving by themselves; they are the record
--    operators read next to the switches that do.
CREATE TABLE IF NOT EXISTS "tutor_agent_lifecycle" (
  "tutor_key" varchar(32) PRIMARY KEY NOT NULL,
  "stage" varchar(32) DEFAULT 'trained' NOT NULL,
  "rollout_percent" integer DEFAULT 0 NOT NULL,
  "recert_required" boolean DEFAULT false NOT NULL,
  "reason" text DEFAULT '' NOT NULL,
  "updated_by" varchar(128) DEFAULT '' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tutor_agent_tool_controls" (
  "tutor_key" varchar(32) NOT NULL,
  "tool_id" varchar(64) NOT NULL,
  "disabled" boolean DEFAULT false NOT NULL,
  "reason" text DEFAULT '' NOT NULL,
  "updated_by" varchar(128) DEFAULT '' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "tutor_agent_tool_controls_pk" PRIMARY KEY ("tutor_key", "tool_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tutor_agent_incidents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tutor_key" varchar(32) NOT NULL,
  "title" varchar(200) NOT NULL,
  "status" varchar(16) DEFAULT 'open' NOT NULL,
  "opened_by" varchar(128) DEFAULT '' NOT NULL,
  "opened_at" timestamp with time zone DEFAULT now() NOT NULL,
  "resolved_by" varchar(128),
  "resolved_at" timestamp with time zone,
  "reason" text DEFAULT '' NOT NULL,
  "trace_ids" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tutor_agent_incidents_tutor_status_idx"
  ON "tutor_agent_incidents" ("tutor_key", "status");
