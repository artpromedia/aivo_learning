-- Down migration for 0231_district_overview_scale.sql.
--
-- Rollback analysis: everything in 0231 is additive, so the down path is
-- pure DROPs and cannot lose pre-0231 data. Dropping the three
-- district_compliance_* tables DOES discard any tenant compliance evidence
-- metadata and score history recorded while 0231 was live — export them
-- first if a rollback happens after real tenant onboarding (artifact
-- objects in the evidence bucket are NOT touched by this migration in
-- either direction). Dropping district_overview_snapshots only discards
-- last-known-good dashboard caches, which rebuild on the next successful
-- overview read. Index drops restore the pre-0231 plans (the overview
-- read path degrades to seq scans on learners — slow, not incorrect).
DROP INDEX IF EXISTS "idx_district_compliance_scores_tenant";
--> statement-breakpoint
DROP TABLE IF EXISTS "district_compliance_score_snapshots";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_district_compliance_evidence_control";
--> statement-breakpoint
DROP TABLE IF EXISTS "district_compliance_evidence";
--> statement-breakpoint
DROP TABLE IF EXISTS "district_compliance_controls";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_district_overview_snapshots_saved";
--> statement-breakpoint
DROP TABLE IF EXISTS "district_overview_snapshots";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_caseload_tenant_status_school";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_interventions_learner_status";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_iep_goals_learner_status";
--> statement-breakpoint
-- Restore the 0010 two-column shape rather than dropping: the index predates
-- this migration and the rollback must leave the schema at the 0230 baseline.
DROP INDEX IF EXISTS "idx_iep_profiles_learner_lifecycle";
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_iep_profiles_learner_lifecycle"
  ON "iep_profiles" ("learner_id", "lifecycle_state");
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_district_admin_invites_active";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_ic_tenant_type_status";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_learners_tenant_school_created";
