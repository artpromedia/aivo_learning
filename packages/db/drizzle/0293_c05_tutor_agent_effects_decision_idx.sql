-- C05 (fix round 4) — index the effect ledger by its decision.
--
-- `tutor_agent_effects.decision_id` (0287) is read on every RECOVERED claim
-- (tutor-svc decision-store `listDecisionEffects`: the retry seeds the
-- crashed run's durable rows into the caps and tells the model what the
-- step already filed) and by the `ON DELETE CASCADE` from
-- `tutor_agent_decisions` once per deleted decision during learner
-- erasure. 0287 indexed only `effect_key` (UNIQUE) and
-- `(session_id, created_at)`, so both paths ran a sequential scan of the
-- whole ledger. Additive, no data change, idempotent.
CREATE INDEX IF NOT EXISTS "tutor_agent_effects_decision_idx"
  ON "tutor_agent_effects" ("decision_id");
