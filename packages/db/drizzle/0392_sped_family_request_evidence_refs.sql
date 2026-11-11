-- ============================================================================
-- Family request attachments.
-- Owner: iep-svc (sole writer of sped_family_request_events).
-- ============================================================================
-- sped_family_request_events.evidence_refs — the documents a family member
-- attached with one message (the request itself, an amendment, a reply).
--
-- Each entry is a snapshot taken when the message was recorded:
--   { documentId, fileName, mimeType, sizeBytes, sha256 }
-- of an iep_source_documents row that, at that moment, belonged to the same
-- learner and tenant, was uploaded by the person sending the message for
-- this purpose, and had a clean malware verdict. The bytes stay in
-- assessment-svc's document store and are only ever served by its
-- authorised download route; this column holds references, never content.
-- The snapshot keeps the record of WHAT was attached even if the document
-- is later deleted (the request then shows it as no longer available).
--
-- Additive, default '[]': existing events simply have no attachments.
-- ============================================================================

ALTER TABLE "sped_family_request_events"
  ADD COLUMN IF NOT EXISTS "evidence_refs" jsonb NOT NULL DEFAULT '[]'::jsonb;
