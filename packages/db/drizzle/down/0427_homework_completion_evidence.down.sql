-- Export non-null completion evidence before dropping the column (destructive-exports.json).
ALTER TABLE "homework_sessions" DROP COLUMN IF EXISTS "completion_evidence";
