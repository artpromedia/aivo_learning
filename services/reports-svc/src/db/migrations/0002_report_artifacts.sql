-- Report artifact object-storage pointers (follow-up to 0001's result_uri
-- placeholder — 0001 is applied and must not be edited).
--
-- Rendered report bytes now live in S3-compatible object storage under
-- tenant-scoped keys (tenants/{tenant_id}/reports/{run_id}.{ext}), encrypted
-- with SSE-KMS (REPORTS_KMS_KEY_ID). result_uri (from 0001) holds that object
-- key; these columns record the integrity checksum + metadata verified on
-- download, so the database never stores artifact bytes.

BEGIN;

ALTER TABLE report_runs
  ADD COLUMN IF NOT EXISTS artifact_sha256 TEXT,
  ADD COLUMN IF NOT EXISTS artifact_size_bytes BIGINT,
  ADD COLUMN IF NOT EXISTS artifact_content_type TEXT;

COMMENT ON COLUMN report_runs.result_uri IS
  'Object-storage key of the rendered artifact (tenants/{tenant_id}/reports/{run_id}.{ext}); NULL for legacy/dev in-memory runs.';
COMMENT ON COLUMN report_runs.artifact_sha256 IS
  'SHA-256 (hex) of the artifact bytes, recorded at upload (S3 ChecksumSHA256) and re-verified on integrity checks.';
COMMENT ON COLUMN report_runs.artifact_size_bytes IS
  'Artifact size in bytes at upload.';
COMMENT ON COLUMN report_runs.artifact_content_type IS
  'Content type served for the artifact (matches the object''s ContentType).';

COMMIT;
