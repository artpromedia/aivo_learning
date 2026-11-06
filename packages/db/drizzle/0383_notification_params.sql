-- Localizable notification parameters
-- (docs/onboarding/part-b-frontend-requests.md item 1).
-- Owner: comms-svc — /api/comms/internal/in-app-notify stores them,
-- /api/comms/in-app-notifications returns them.
--
-- `title` and `body` are English fallbacks written by the sender; clients
-- that recognize the row's `template` localize from `params` instead
-- (grade_rollover: learnerName, fromGrade, toGrade, schoolYear). Nullable:
-- rows from senders that pass none render exactly as before.
ALTER TABLE "parent_in_app_notifications" ADD COLUMN IF NOT EXISTS "params" jsonb;
