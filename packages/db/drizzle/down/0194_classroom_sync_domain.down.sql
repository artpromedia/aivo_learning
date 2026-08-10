-- ============================================================================
-- DOWN migration for journaled migration 0194_classroom_sync_domain
-- Reverses: drizzle/0194_classroom_sync_domain.sql
-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)
--
-- Drops the Classroom Sync external instructional-content domain. Rollback
-- loses imported provider course/classwork/submission mirrors, alignment
-- review decisions, sync cursors, notification registrations, the event
-- dedup ledger, and materialized learner instructional queues. Provider
-- systems remain the source of truth, so a subsequent roll-forward re-syncs
-- courses/classwork/submissions — but human review state (confirmed course
-- mappings, alignment approvals/edits, pins) is NOT recoverable from the
-- provider; before rolling forward again operators must re-collect it from
-- the audit chain (integration.classroom_sync.* events carry the decisions).
-- ============================================================================

DROP INDEX IF EXISTS "learner_instructional_queue_tenant_idx";
DROP INDEX IF EXISTS "learner_instructional_queue_feed_idx";
DROP INDEX IF EXISTS "learner_instructional_queue_identity_uq";
DROP TABLE IF EXISTS "learner_instructional_queue";

DROP INDEX IF EXISTS "integration_event_dedup_expiry_idx";
DROP INDEX IF EXISTS "integration_event_dedup_identity_uq";
DROP TABLE IF EXISTS "integration_event_dedup";

DROP INDEX IF EXISTS "integration_notification_registrations_expiry_idx";
DROP INDEX IF EXISTS "integration_notification_registrations_identity_uq";
DROP TABLE IF EXISTS "integration_notification_registrations";

DROP INDEX IF EXISTS "integration_sync_cursors_tenant_idx";
DROP INDEX IF EXISTS "integration_sync_cursors_identity_uq";
DROP TABLE IF EXISTS "integration_sync_cursors";

DROP INDEX IF EXISTS "external_content_alignments_version_idx";
DROP INDEX IF EXISTS "external_content_alignments_tenant_idx";
DROP INDEX IF EXISTS "external_content_alignments_item_uq";
DROP TABLE IF EXISTS "external_content_alignments";

DROP INDEX IF EXISTS "external_submissions_learner_idx";
DROP INDEX IF EXISTS "external_submissions_identity_uq";
DROP TABLE IF EXISTS "external_submissions";

DROP INDEX IF EXISTS "external_learner_assignments_item_idx";
DROP INDEX IF EXISTS "external_learner_assignments_learner_idx";
DROP INDEX IF EXISTS "external_learner_assignments_identity_uq";
DROP TABLE IF EXISTS "external_learner_assignments";

DROP INDEX IF EXISTS "external_classwork_attachments_item_idx";
DROP INDEX IF EXISTS "external_classwork_attachments_identity_uq";
DROP TABLE IF EXISTS "external_classwork_attachments";

DROP INDEX IF EXISTS "external_classwork_items_topic_idx";
DROP INDEX IF EXISTS "external_classwork_items_due_idx";
DROP INDEX IF EXISTS "external_classwork_items_course_idx";
DROP INDEX IF EXISTS "external_classwork_items_identity_uq";
DROP TABLE IF EXISTS "external_classwork_items";

DROP INDEX IF EXISTS "external_topics_course_idx";
DROP INDEX IF EXISTS "external_topics_identity_uq";
DROP TABLE IF EXISTS "external_topics";

DROP INDEX IF EXISTS "external_course_mappings_school_idx";
DROP INDEX IF EXISTS "external_course_mappings_class_idx";
DROP INDEX IF EXISTS "external_course_mappings_tenant_idx";
DROP INDEX IF EXISTS "external_course_mappings_pair_uq";
DROP TABLE IF EXISTS "external_course_mappings";

DROP INDEX IF EXISTS "external_courses_connection_idx";
DROP INDEX IF EXISTS "external_courses_tenant_idx";
DROP INDEX IF EXISTS "external_courses_identity_uq";
DROP TABLE IF EXISTS "external_courses";
