DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON school_support_audit;
DROP POLICY IF EXISTS tenant_isolation ON school_support_audit;
DROP TABLE IF EXISTS school_support_audit;

DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON school_support_notes;
DROP POLICY IF EXISTS tenant_isolation ON school_support_notes;
DROP TABLE IF EXISTS school_support_notes;

DROP TRIGGER IF EXISTS aivo_privacy_erasure_fence ON school_support_memberships;
DROP POLICY IF EXISTS tenant_isolation ON school_support_memberships;
DROP INDEX IF EXISTS school_support_assignee;
DROP INDEX IF EXISTS school_support_one_active;
DROP TABLE IF EXISTS school_support_memberships;

DROP TRIGGER IF EXISTS school_support_enrollment_epoch ON classroom_enrollments;
DROP FUNCTION IF EXISTS rotate_school_support_enrollment_epoch();
ALTER TABLE classroom_enrollments DROP COLUMN IF EXISTS school_support_epoch;
