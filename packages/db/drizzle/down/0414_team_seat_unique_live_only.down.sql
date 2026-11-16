-- ============================================================================
-- DOWN migration for journaled migration 0414_team_seat_unique_live_only
-- Reverses: drizzle/0414_team_seat_unique_live_only.sql
-- Hand-written and reviewed. Apply via:
--   pnpm --filter @aivo/db run db:migrate:down   (never psql by hand in prod)
--
-- Rollback analysis (reviewed): the down drops the six indexes 0414 builds
-- and nothing else, so it cannot lose a row. That is the exact state before
-- 0414 of a database built by the migrations, which had none of them.
--
-- It does NOT put back the four unique indexes 0414 removed from staging and
-- production (learner_teachers_pending_email_uq, learner_teachers_compound_idx,
-- learner_caregivers_pending_email_uq, learner_caregivers_compound_idx). No
-- migration created them, so a migration-built database never had them; and
-- on the real databases they cannot be rebuilt once 0414 has done its work:
-- a removed seat beside a new invitation for the same address, which is what
-- 0414 exists to allow, is a duplicate under the old definitions and CREATE
-- UNIQUE INDEX would fail on it. They are also what made remove-then-invite
-- answer 500. After this down the two tables have no uniqueness beyond the
-- primary key, as every migration-built database had before 0414; family-svc
-- still refuses a second live invitation in code. The old definitions are
-- quoted in 0414's header.
--
-- On the real databases this also drops idx_learner_teachers_learner and
-- idx_learner_caregivers_learner, which existed there before 0414. Their
-- twins learner_teachers_learner_id_idx and learner_caregivers_learner_id_idx
-- (same column, never touched by 0414) keep serving the learner_id lookups,
-- and re-applying 0414 builds the pair again.
--
-- DROP INDEX takes ACCESS EXCLUSIVE on the table for an instant (no scan).
-- No rows are dropped, deleted or rewritten here, so there is nothing to
-- export (no destructive-exports.json entry).
-- ============================================================================

DROP INDEX IF EXISTS "idx_learner_caregivers_learner";

DROP INDEX IF EXISTS "idx_learner_teachers_learner";

DROP INDEX IF EXISTS "learner_caregivers_live_account_uq";

DROP INDEX IF EXISTS "learner_caregivers_live_pending_email_uq";

DROP INDEX IF EXISTS "learner_teachers_live_account_uq";

DROP INDEX IF EXISTS "learner_teachers_live_pending_email_uq";
