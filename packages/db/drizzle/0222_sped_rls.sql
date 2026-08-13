-- Sprint (IEP-platform wave) — Postgres row-level security rollout for the
-- canonical sped_* IEP legal-record family, following the 0106 backstop
-- precedent EXACTLY (docs are that migration's own header comment):
--
-- ROLLOUT MODEL (unchanged from 0106 — read that migration first):
--   * RLS without FORCE does NOT bind table owners. Every service
--     connecting as the table-owner/migration role (which is how EVERY
--     service in this repo connects today, iep-svc included — see
--     packages/db/src/tenant-context.ts's own doc comment and
--     services/iep-svc's db-setup, which is a plain `createDb(DATABASE_URL)`
--     with no role switch) behaves EXACTLY as before this migration.
--     Enforcement only activates for a connection using the non-bypassing
--     `app_runtime` role (created once, in 0106; NOT recreated here) AND
--     threading `withTenantContext` (packages/db/src/tenant-context.ts) to
--     set `app.tenant_id` per request. iep-svc does NOT do that in this
--     wave — this migration is a BACKSTOP shipped ahead of that adoption,
--     exactly like every other RLS'd table family in this repo before its
--     owning service switched connection roles.
--   * Policies read NULLIF(current_setting('app.tenant_id', true), ''): a
--     never-set context yields NULL, and NULLIF guards the pooled-connection
--     case where a previous SET LOCAL leaves the GUC as an EMPTY STRING
--     after its transaction ends (''::uuid would ERROR instead of failing
--     closed). NULL → comparison false → ZERO rows: fail-closed for
--     app_runtime, invisible (no-op) for owners.
--
-- PER-TABLE POLICY DECISIONS:
--   Every sped_* table carries a NOT-NULL tenant_id column (spedLearnerScope
--   / spedIepScope / a direct tenantId column on tenant-scoped-but-not-
--   learner-scoped tables like sped_compliance_packs, sped_tasks,
--   sped_migration_runs) — so every policy below is the same straight
--   tenant_id match, no derived join needed (unlike core-platform tables
--   `classrooms`/`classroom_enrollments`/`staff_assignments` in 0106, whose
--   tenant scope has to be derived via `schools`).
--
--   sped_event_consumers is INTENTIONALLY NOT RLS'd here: it is a pure
--   infrastructure ledger (consumer, event_id, processed_at) with NO
--   tenant_id column at all (sped-iep-ops.ts) — there is no column a tenant
--   policy could match against. It carries no legal-record content of its
--   own (the events it dedupes are already tenant-scoped at their own
--   source table).
--
-- Grants: app_runtime already holds blanket DML on ALL TABLES IN SCHEMA
-- public (current AND future, via 0106's `ALTER DEFAULT PRIVILEGES`), so
-- every sped_* table (created in 0217+) already has the grants it needs —
-- this migration only adds RLS + policies, no new GRANT statements.
ALTER TABLE sped_idea_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_idea_events_tenant_isolation ON sped_idea_events;
--> statement-breakpoint
CREATE POLICY sped_idea_events_tenant_isolation ON sped_idea_events
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_iep_plans ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_iep_plans_tenant_isolation ON sped_iep_plans;
--> statement-breakpoint
CREATE POLICY sped_iep_plans_tenant_isolation ON sped_iep_plans
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_iep_versions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_iep_versions_tenant_isolation ON sped_iep_versions;
--> statement-breakpoint
CREATE POLICY sped_iep_versions_tenant_isolation ON sped_iep_versions
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_present_levels ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_present_levels_tenant_isolation ON sped_present_levels;
--> statement-breakpoint
CREATE POLICY sped_present_levels_tenant_isolation ON sped_present_levels
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_goals ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_goals_tenant_isolation ON sped_goals;
--> statement-breakpoint
CREATE POLICY sped_goals_tenant_isolation ON sped_goals
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_objectives ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_objectives_tenant_isolation ON sped_objectives;
--> statement-breakpoint
CREATE POLICY sped_objectives_tenant_isolation ON sped_objectives
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_measurement_plans ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_measurement_plans_tenant_isolation ON sped_measurement_plans;
--> statement-breakpoint
CREATE POLICY sped_measurement_plans_tenant_isolation ON sped_measurement_plans
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_goal_observations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_goal_observations_tenant_isolation ON sped_goal_observations;
--> statement-breakpoint
CREATE POLICY sped_goal_observations_tenant_isolation ON sped_goal_observations
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_progress_snapshots ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_progress_snapshots_tenant_isolation ON sped_progress_snapshots;
--> statement-breakpoint
CREATE POLICY sped_progress_snapshots_tenant_isolation ON sped_progress_snapshots
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_progress_reports ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_progress_reports_tenant_isolation ON sped_progress_reports;
--> statement-breakpoint
CREATE POLICY sped_progress_reports_tenant_isolation ON sped_progress_reports
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_lifecycle_transitions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_lifecycle_transitions_tenant_isolation ON sped_lifecycle_transitions;
--> statement-breakpoint
CREATE POLICY sped_lifecycle_transitions_tenant_isolation ON sped_lifecycle_transitions
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_meetings ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_meetings_tenant_isolation ON sped_meetings;
--> statement-breakpoint
CREATE POLICY sped_meetings_tenant_isolation ON sped_meetings
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_meeting_participants ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_meeting_participants_tenant_isolation ON sped_meeting_participants;
--> statement-breakpoint
CREATE POLICY sped_meeting_participants_tenant_isolation ON sped_meeting_participants
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_excusals ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_excusals_tenant_isolation ON sped_excusals;
--> statement-breakpoint
CREATE POLICY sped_excusals_tenant_isolation ON sped_excusals
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_parent_participation_attempts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_parent_participation_attempts_tenant_isolation ON sped_parent_participation_attempts;
--> statement-breakpoint
CREATE POLICY sped_parent_participation_attempts_tenant_isolation ON sped_parent_participation_attempts
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_notices ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_notices_tenant_isolation ON sped_notices;
--> statement-breakpoint
CREATE POLICY sped_notices_tenant_isolation ON sped_notices
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_prior_written_notices ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_prior_written_notices_tenant_isolation ON sped_prior_written_notices;
--> statement-breakpoint
CREATE POLICY sped_prior_written_notices_tenant_isolation ON sped_prior_written_notices
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_consents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_consents_tenant_isolation ON sped_consents;
--> statement-breakpoint
CREATE POLICY sped_consents_tenant_isolation ON sped_consents
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_signatures ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_signatures_tenant_isolation ON sped_signatures;
--> statement-breakpoint
CREATE POLICY sped_signatures_tenant_isolation ON sped_signatures
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_team_memberships ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_team_memberships_tenant_isolation ON sped_team_memberships;
--> statement-breakpoint
CREATE POLICY sped_team_memberships_tenant_isolation ON sped_team_memberships
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_implementation_responsibilities ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_implementation_responsibilities_tenant_isolation ON sped_implementation_responsibilities;
--> statement-breakpoint
CREATE POLICY sped_implementation_responsibilities_tenant_isolation ON sped_implementation_responsibilities
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_recommendations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_recommendations_tenant_isolation ON sped_recommendations;
--> statement-breakpoint
CREATE POLICY sped_recommendations_tenant_isolation ON sped_recommendations
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_recommendation_decisions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_recommendation_decisions_tenant_isolation ON sped_recommendation_decisions;
--> statement-breakpoint
CREATE POLICY sped_recommendation_decisions_tenant_isolation ON sped_recommendation_decisions
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_apply_sagas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_apply_sagas_tenant_isolation ON sped_apply_sagas;
--> statement-breakpoint
CREATE POLICY sped_apply_sagas_tenant_isolation ON sped_apply_sagas
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_compliance_packs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_compliance_packs_tenant_isolation ON sped_compliance_packs;
--> statement-breakpoint
CREATE POLICY sped_compliance_packs_tenant_isolation ON sped_compliance_packs
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_compliance_results ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_compliance_results_tenant_isolation ON sped_compliance_results;
--> statement-breakpoint
CREATE POLICY sped_compliance_results_tenant_isolation ON sped_compliance_results
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_tasks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_tasks_tenant_isolation ON sped_tasks;
--> statement-breakpoint
CREATE POLICY sped_tasks_tenant_isolation ON sped_tasks
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_accommodations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_accommodations_tenant_isolation ON sped_accommodations;
--> statement-breakpoint
CREATE POLICY sped_accommodations_tenant_isolation ON sped_accommodations
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_modifications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_modifications_tenant_isolation ON sped_modifications;
--> statement-breakpoint
CREATE POLICY sped_modifications_tenant_isolation ON sped_modifications
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_supplementary_aids ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_supplementary_aids_tenant_isolation ON sped_supplementary_aids;
--> statement-breakpoint
CREATE POLICY sped_supplementary_aids_tenant_isolation ON sped_supplementary_aids
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_assistive_technology ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_assistive_technology_tenant_isolation ON sped_assistive_technology;
--> statement-breakpoint
CREATE POLICY sped_assistive_technology_tenant_isolation ON sped_assistive_technology
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_service_prescriptions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_service_prescriptions_tenant_isolation ON sped_service_prescriptions;
--> statement-breakpoint
CREATE POLICY sped_service_prescriptions_tenant_isolation ON sped_service_prescriptions
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_service_deliveries ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_service_deliveries_tenant_isolation ON sped_service_deliveries;
--> statement-breakpoint
CREATE POLICY sped_service_deliveries_tenant_isolation ON sped_service_deliveries
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_assessment_participation ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_assessment_participation_tenant_isolation ON sped_assessment_participation;
--> statement-breakpoint
CREATE POLICY sped_assessment_participation_tenant_isolation ON sped_assessment_participation
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_placements ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_placements_tenant_isolation ON sped_placements;
--> statement-breakpoint
CREATE POLICY sped_placements_tenant_isolation ON sped_placements
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_transition_plans ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_transition_plans_tenant_isolation ON sped_transition_plans;
--> statement-breakpoint
CREATE POLICY sped_transition_plans_tenant_isolation ON sped_transition_plans
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_behavior_supports ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_behavior_supports_tenant_isolation ON sped_behavior_supports;
--> statement-breakpoint
CREATE POLICY sped_behavior_supports_tenant_isolation ON sped_behavior_supports
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_esy_decisions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_esy_decisions_tenant_isolation ON sped_esy_decisions;
--> statement-breakpoint
CREATE POLICY sped_esy_decisions_tenant_isolation ON sped_esy_decisions
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_transportation ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_transportation_tenant_isolation ON sped_transportation;
--> statement-breakpoint
CREATE POLICY sped_transportation_tenant_isolation ON sped_transportation
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_special_factors ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_special_factors_tenant_isolation ON sped_special_factors;
--> statement-breakpoint
CREATE POLICY sped_special_factors_tenant_isolation ON sped_special_factors
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_outbox ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_outbox_tenant_isolation ON sped_outbox;
--> statement-breakpoint
CREATE POLICY sped_outbox_tenant_isolation ON sped_outbox
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_id_mappings ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_id_mappings_tenant_isolation ON sped_id_mappings;
--> statement-breakpoint
CREATE POLICY sped_id_mappings_tenant_isolation ON sped_id_mappings
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_migration_runs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_migration_runs_tenant_isolation ON sped_migration_runs;
--> statement-breakpoint
CREATE POLICY sped_migration_runs_tenant_isolation ON sped_migration_runs
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_migration_conflicts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_migration_conflicts_tenant_isolation ON sped_migration_conflicts;
--> statement-breakpoint
CREATE POLICY sped_migration_conflicts_tenant_isolation ON sped_migration_conflicts
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_migration_receipts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_migration_receipts_tenant_isolation ON sped_migration_receipts;
--> statement-breakpoint
CREATE POLICY sped_migration_receipts_tenant_isolation ON sped_migration_receipts
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_agent_sessions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_agent_sessions_tenant_isolation ON sped_agent_sessions;
--> statement-breakpoint
CREATE POLICY sped_agent_sessions_tenant_isolation ON sped_agent_sessions
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE sped_agent_turns ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS sped_agent_turns_tenant_isolation ON sped_agent_turns;
--> statement-breakpoint
CREATE POLICY sped_agent_turns_tenant_isolation ON sped_agent_turns
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);