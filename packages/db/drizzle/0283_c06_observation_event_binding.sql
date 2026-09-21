-- C06 — commit human IEP observations and their recorded event together.
--
-- Two columns on sped_goal_observations make the observation <-> outbox
-- binding explicit, auditable and repairable:
--
--   recorded_event_id  the envelope id of the `iep.goal_observation.recorded`
--                      sped_outbox row written in the SAME transaction as the
--                      observation (services/iep-svc/src/lib/evidence-ingestion.ts).
--                      NULL on a goal-linked row = a historical gap the
--                      reconciliation (services/iep-svc/scripts/
--                      reconcile-observation-events.ts) or a replay repairs.
--                      NULL on an unlinked row is expected: the event is
--                      enqueued when a human assigns the goal.
--   input_fingerprint  sha256 of the normalized ingestion input (learner,
--                      resolved plan, goal/objective, skill refs, value,
--                      channel, observedAt, ...). A replay of the same
--                      (tenant, source_event_id) key with a DIFFERENT
--                      fingerprint is refused (409) instead of silently
--                      returning the original row.
--
-- Existing rows keep NULLs: nothing is backfilled here because a fingerprint
-- cannot be reconstructed from a stored row and an event id must come from a
-- real outbox row — the reconciliation script does that from stored evidence.
ALTER TABLE "sped_goal_observations" ADD COLUMN IF NOT EXISTS "recorded_event_id" uuid;--> statement-breakpoint
ALTER TABLE "sped_goal_observations" ADD COLUMN IF NOT EXISTS "input_fingerprint" varchar(80);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sped_goal_observations_missing_event_idx"
  ON "sped_goal_observations" ("tenant_id", "observed_at")
  WHERE "goal_id" IS NOT NULL AND "recorded_event_id" IS NULL;
