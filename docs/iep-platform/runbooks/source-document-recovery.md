# Runbook — source-document recovery

Scope: object-storage failure, corrupted upload, or a lost/damaged original
IEP document or extraction.

## Invariants

- Originals are immutable and encrypted; every `sped_source_documents` row
  carries the SHA-256 computed at ingest. Recovery is complete only when the
  restored object re-verifies against that digest.
- Extractions are append-only runs; a corrupted extraction is superseded by
  a new run — the original and every prior run remain.

## Procedure

1. Identify affected rows: storage refs failing signed-URL access or digest
   mismatch on read.
2. Restore from the storage provider's versioning/backup tier. Re-verify
   SHA-256 for every restored object; a digest mismatch means the object is
   NOT the legal original — mark the row `scan_failed`-equivalent state,
   notify the district, and request re-submission through the migration
   channel (which re-hashes and re-scans).
3. If the original is unrecoverable: the document row is annotated (not
   deleted); dependent extractions remain marked with their provenance; the
   district provides a replacement copy which lands as a NEW document with
   its own digest and a link to the unrecoverable predecessor. Never splice
   a replacement under the old digest.
4. Malware scanning re-runs on everything restored (restores are ingress).
5. File the incident with the object list, digests, and outcomes; the
   district audit export must show the recovery trail.
