-- Down migration for 0274_task_request_completion_evidence.
-- DESTROYS the completion-evidence linkage on completed task requests
-- (exported first via destructive-exports.json); completions themselves
-- and their audit events survive — only the evidence reference columns go.
ALTER TABLE "role_task_requests"
  DROP COLUMN IF EXISTS "completion_evidence_kind",
  DROP COLUMN IF EXISTS "completion_evidence_id";
