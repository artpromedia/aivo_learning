# be-ingestion progress (SG01–SG04, contract §2)

Branch: `devin/1794335004-sca-be-ingestion` (base `devin/1794335004-syllabus-classroom-alignment`).

## Done
- Migration `0392_curriculum_ingestion_fidelity` (+ down, journal idx 392, destructive exports) and
  drizzle schema: document extraction fidelity/origin/coverage/omitted, parse-job lease columns and
  UNIQUE idempotency key, unit term label / stated dates / constraints, objective source anchor /
  constraints. `db:check:down` OK; up → down → up round trip run on a local Postgres.

## In progress
- Extraction: body text split from the filename hint, measured coverage (`syllabus-alignment.ts`).

## Next
- Term parser: explicit term boundaries, objective anchors, teacher constraints, coverage ledger.
- Parse runner: fidelity gate, lease/heartbeat/reclaim, bounded call, atomic draft tree.
- Tests (family-svc DB-backed, ai-svc pytest), document-list `extraction` field.
