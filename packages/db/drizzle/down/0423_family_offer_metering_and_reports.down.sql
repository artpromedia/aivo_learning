-- DOWN for 0423_family_offer_metering_and_reports. Hand-written and reviewed.
-- Apply via pnpm --filter @aivo/db run db:migrate:down, selecting a rollback
-- range that includes 0423 and all subsequent migrations.
-- Rollback analysis: drops only the five tables 0423 created (their indexes,
-- constraints and privacy-erasure-fence triggers go with them). No existing
-- table, column or row is touched: plan assignments, subscriptions, the weekly
-- usage ledger, homework sessions, school IEP reports and parent notifications
-- all survive.
-- Destructive losses, exported before rollback by destructive-exports.json:
--   - Homework Helper balances. After a rollback a metered (Pro) learner's
--     month restarts at zero when 0423 is reapplied without restoring them.
--   - Issued parent IEP report bundles and their delivery claims. Reapplying
--     without restoring them would regenerate and RE-NOTIFY closed periods.
-- Restore the exported rows before re-enabling the offer version that meters
-- Homework Helper or schedules parent reports.
DROP TABLE IF EXISTS "parent_iep_report_deliveries";
DROP TABLE IF EXISTS "parent_iep_report_bundles";
DROP TABLE IF EXISTS "homework_helper_usage_events";
DROP TABLE IF EXISTS "homework_helper_usage_sessions";
DROP TABLE IF EXISTS "homework_helper_usage_periods";
