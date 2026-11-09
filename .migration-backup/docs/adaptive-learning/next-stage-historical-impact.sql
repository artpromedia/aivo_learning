-- N1/N5 READ-ONLY impact discovery. psql requires all three variables:
-- tenant_id (authorized UUID), from_utc, to_utc (at most 31 days).
-- No evidence mutation, rescore, object deletion, notifications or completion certification.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';
SELECT 1 / ((:'to_utc'::timestamptz > :'from_utc'::timestamptz
  AND :'to_utc'::timestamptz - :'from_utc'::timestamptz <= interval '31 days')::int) AS valid_scope;
WITH candidates AS (
  SELECT s.id AS lesson_session_id, s.generated_script_id, s.content_hash,
    step->>'id' AS step_id,
    CASE WHEN step->>'kind'='speak' THEN 'unversioned_speech_review'
      ELSE 'legacy_numeric_interpretation_review' END AS review_reason
  FROM lesson_sessions s
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.session_data#>'{lessonShell,lesson,steps}')='array'
    THEN s.session_data#>'{lessonShell,lesson,steps}' ELSE '[]'::jsonb END) step
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.session_data#>'{lessonShell,state,outcomes}')='array'
    THEN s.session_data#>'{lessonShell,state,outcomes}' ELSE '[]'::jsonb END) outcome
  WHERE s.tenant_id=:'tenant_id'::uuid
    AND s.started_at>=:'from_utc'::timestamptz AND s.started_at<:'to_utc'::timestamptz
    AND outcome->>'stepId'=step->>'id' AND outcome->>'scoringVersion' IS NULL
    AND outcome->>'result' IN ('correct','support')
    AND (step->>'kind'='speak' OR step#>>'{scene,answer,kind}' IN ('count','range'))
)
SELECT * FROM candidates ORDER BY lesson_session_id,step_id LIMIT 5001;
-- A 5001st row means partial scope: split the window. Null content/script
-- lineage remains uncertain; do not invent a legacy scorer version.
-- Hand known content/script refs and step IDs to the existing F1 correction
-- incident owner and /api/learning/corrections/incidents/:id/impact-preview.
SELECT id, deleted_at, deletion_status, deletion_attempts
FROM iep_source_documents
WHERE tenant_id=:'tenant_id'::uuid AND deleted_at>=:'from_utc'::timestamptz
  AND deleted_at<:'to_utc'::timestamptz AND deletion_status='review'
ORDER BY deleted_at,id LIMIT 5001;
-- These tombstones are UNVERIFIED. An authorized operator reconciles IDs
-- against the existing private object inventory. No mass deletion is run here.
ROLLBACK;
