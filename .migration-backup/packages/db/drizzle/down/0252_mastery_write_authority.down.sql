-- ============================================================================
-- DOWN migration for journaled migration 0252_mastery_write_authority
-- Reverses: drizzle/0252_mastery_write_authority.sql
-- Hand-written and reviewed (CC-08): drops the two owner inboxes and the
-- monotonic brain_states.state_seq column. No learner row is touched; the
-- inbox ledgers are adjudication history only and are reproducible from the
-- outbox + the owners' own tables, so this rollback loses no canonical truth.
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
-- ============================================================================

DROP INDEX IF EXISTS "mastery_observation_intake_status_idx";

DROP INDEX IF EXISTS "mastery_observation_intake_learner_idx";

DROP INDEX IF EXISTS "mastery_observation_intake_obs_uq";

DROP TABLE IF EXISTS "mastery_observation_intake";

DROP INDEX IF EXISTS "brain_state_commands_status_idx";

DROP INDEX IF EXISTS "brain_state_commands_learner_idx";

DROP INDEX IF EXISTS "brain_state_commands_idem_uq";

DROP TABLE IF EXISTS "brain_state_commands";

ALTER TABLE "brain_states" DROP COLUMN IF EXISTS "state_seq";
