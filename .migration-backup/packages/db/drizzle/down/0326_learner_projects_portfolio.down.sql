-- DOWN migration for journaled migration 0326_learner_projects_portfolio
-- Reverses: drizzle/0326_learner_projects_portfolio.sql
-- LOSSY: learner projects, artifact revisions, feedback, suggestions,
-- rubric reviews, portfolio entries and shares are dropped; migrate-down
-- exports them first. Disable learnerProjectsPortfolio and drain
-- learner_media_deletion_tasks (or export it) before rolling back: pending
-- rows hold the only locator for physical objects still awaiting deletion.
-- Rollback never deletes stored media bytes.
DROP TABLE IF EXISTS "learner_media_deletion_tasks";
DROP TABLE IF EXISTS "learner_portfolio_shares";
DROP TABLE IF EXISTS "learner_portfolio_entries";
DROP TABLE IF EXISTS "learner_project_rubric_reviews";
DROP TABLE IF EXISTS "learner_project_suggestions";
DROP TABLE IF EXISTS "learner_project_feedback";
DROP TABLE IF EXISTS "learner_project_media";
DROP TABLE IF EXISTS "learner_project_artifact_revisions";
DROP TABLE IF EXISTS "learner_project_artifacts";
DROP TABLE IF EXISTS "learner_project_milestones";
DROP TABLE IF EXISTS "learner_projects";
