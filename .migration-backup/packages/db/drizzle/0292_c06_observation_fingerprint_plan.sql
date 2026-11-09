-- C06 (fix round 4) — pin the replay fingerprint to an IMMUTABLE plan id.
--
-- `input_fingerprint` (0283) hashes the normalized ingestion input INCLUDING
-- the plan the write resolved. A replay recomputes that hash against "the
-- plan the family was recorded under" — which fix round 3 derived from the
-- row's `plan_id`. But `plan_id` is NOT immutable: the human assign-goal
-- route (PATCH /api/iep/observations/:id/assign-goal) re-scopes an unlinked
-- row to the linked goal's plan, so an observation recorded under plan P1 and
-- later assigned to a goal of the learner's new plan P2 carried a fingerprint
-- computed with P1 and a `plan_id` of P2 — the identical retry recomputed the
-- hash with P2 and was refused as 409 `source_event_payload_mismatch`.
--
--   input_fingerprint_plan_id  the plan id `input_fingerprint` was computed
--                              with: the plan resolved at the first write, or
--                              at the moment a legacy row's fingerprint was
--                              stamped on a verified replay. Written ONCE by
--                              services/iep-svc/src/lib/evidence-ingestion.ts,
--                              never rewritten by a human assignment, so the
--                              replay comparison is bound to it and not to the
--                              mutable `plan_id`.
--
-- Backfill: every fingerprinted row written before this migration was
-- fingerprinted with the plan it was recorded under, which is its `plan_id`
-- unless a cross-plan assignment already re-scoped it (in which case its
-- fingerprint was already unverifiable and stays so — the same refusal as
-- before, never a silent success). Rows without a fingerprint (pre-0283) get
-- nothing: they are compared column by column and stamped on a verified
-- replay, which also writes this column.
ALTER TABLE "sped_goal_observations" ADD COLUMN IF NOT EXISTS "input_fingerprint_plan_id" uuid;--> statement-breakpoint
UPDATE "sped_goal_observations"
  SET "input_fingerprint_plan_id" = "plan_id"
  WHERE "input_fingerprint" IS NOT NULL AND "input_fingerprint_plan_id" IS NULL AND "plan_id" IS NOT NULL;
