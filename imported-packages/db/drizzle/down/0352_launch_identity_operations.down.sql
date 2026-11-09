-- The controlled rollback exporter must preserve these before down runs.
DROP TABLE IF EXISTS auth_request_buckets;
DROP TABLE IF EXISTS learner_provision_operations;
ALTER TABLE consent_records DROP COLUMN IF EXISTS expires_at;
ALTER TABLE learners DROP COLUMN IF EXISTS support_preferences;
ALTER TABLE learners DROP COLUMN IF EXISTS reported_iep_status;
