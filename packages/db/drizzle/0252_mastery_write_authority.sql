-- Canonical Brain/mastery write authority — owner inboxes (CC-08).
--
-- Truth rules (docs/brain/MASTERY_WRITE_AUTHORITY.md):
--   * brain-svc is the ONLY writer of brain_states. learning-svc and
--     recommendation-svc no longer UPDATE brain_states; they enqueue typed
--     commands through the transactional outbox and brain-svc adjudicates
--     them here (brain_state_commands), de-duplicating on the idempotency
--     key, replaying applied evidence in observed order so duplicates and
--     out-of-order deliveries converge, and bumping brain_states.state_seq
--     monotonically on every applied command.
--   * mastery-svc is the ONLY writer of per-skill mastery. Session
--     completion submits OBSERVATIONS (responses, timings, attempt id,
--     content version, evidence hash); mastery_observation_intake records
--     every batch verdict (accepted / rejected + closed reason / duplicate).
--   * Both inboxes are append-only adjudication ledgers.
--
-- Additive and backwards compatible: brain_states.state_seq defaults to 0
-- for every existing row; the new tables have no FK into hot tables so a
-- rollback (down/0252) never touches learner rows.

ALTER TABLE "brain_states" ADD COLUMN IF NOT EXISTS "state_seq" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "brain_state_commands" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  -- brain.scaffold.apply_evidence | brain.mastery_projection.fold |
  -- brain.recommendation_effect.apply (closed vocabulary; the owner rejects others)
  "command_type" varchar(64) NOT NULL,
  "idempotency_key" text NOT NULL,
  "source_service" varchar(64) NOT NULL,
  "source_event_id" text,
  -- When the evidence was observed — the replay ordering key.
  "observed_at" timestamp NOT NULL,
  "expected_state_seq" bigint,
  "payload" jsonb NOT NULL,
  -- applied | duplicate | rejected | superseded
  "status" varchar(16) NOT NULL,
  "reason_code" varchar(64),
  "result" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "applied_brain_state_id" uuid,
  "applied_state_seq" bigint,
  "received_at" timestamp DEFAULT now() NOT NULL,
  "adjudicated_at" timestamp
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "brain_state_commands_idem_uq"
  ON "brain_state_commands" ("idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_state_commands_learner_idx"
  ON "brain_state_commands" ("learner_id", "command_type", "observed_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brain_state_commands_status_idx"
  ON "brain_state_commands" ("status", "received_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mastery_observation_intake" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid,
  "learner_id" uuid NOT NULL,
  -- Batch idempotency key: <session>:<attempt>.
  "observation_id" text NOT NULL,
  "session_id" text,
  "source_service" varchar(64) NOT NULL,
  "source_surface" varchar(64),
  "contract_version" varchar(16) NOT NULL,
  "content_version" text,
  "skill_graph_version" text,
  -- sha256 of the canonical evidence body; a replay under the same
  -- observation_id with a different hash is recorded as a tamper rejection.
  "evidence_hash" text NOT NULL,
  "item_count" integer DEFAULT 0 NOT NULL,
  -- accepted | rejected | duplicate
  "status" varchar(16) NOT NULL,
  "reason_code" varchar(64),
  -- PII-free: item ids, skill ids, correctness, timings — never prose.
  "payload" jsonb NOT NULL,
  "result" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "received_at" timestamp DEFAULT now() NOT NULL,
  "adjudicated_at" timestamp
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "mastery_observation_intake_obs_uq"
  ON "mastery_observation_intake" ("observation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mastery_observation_intake_learner_idx"
  ON "mastery_observation_intake" ("learner_id", "received_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mastery_observation_intake_status_idx"
  ON "mastery_observation_intake" ("status", "received_at");
