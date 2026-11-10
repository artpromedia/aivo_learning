# be-ingestion progress (SG01–SG04, contract §2)

Branch: `devin/1794335004-sca-be-ingestion` (base `devin/1794335004-syllabus-classroom-alignment`).

## Done
- **Migration `0392_curriculum_ingestion_fidelity`** (+ down, journal idx 392, destructive exports) and
  drizzle schema (`packages/db/src/schema/curriculum-alignment.ts`): document
  `extractionFidelity/Origin/Coverage/Omitted`, `extractorVersion`; parse-job `leaseOwner`,
  `leaseExpiresAt`, `heartbeatAt` and UNIQUE `idempotency_key`; unit `termLabel`, `sourceStartDate`,
  `sourceEndDate`, `teacherConstraints`; objective `sourceAnchor`, `teacherConstraints`.
  `db:check:down` OK; up → down → up round trip run on local Postgres.
- **Extraction** (`services/family-svc/src/lib/syllabus-alignment.ts`): `extractSyllabusText` keeps the
  legacy `text`/`source` corpus (filename + body, subject matcher only) and adds `bodyText` (never the
  filename), `status`, `origin`, `coverage`, `omitted`, `retryable`. Page-aware PDF text pass, OCR per
  page with page/time/char bounds (legacy default 3 pages; worker passes more), every unread page
  listed. Tests: `test/sca-ingestion-extraction.test.ts` (11, incl. real tesseract/pdftoppm).
- **Term parser** (`services/ai-svc/src/ai_svc/services/term_syllabus_parser.py`, response model in
  `routes/term_syllabus.py`): stated term headings are term boundaries (no re-balancing; even split
  only when the document states no terms, labelled `inferred`), unit `source_span`/`heading`/stated
  dates, per-objective `objective_anchors`, verbatim `teacher_constraints`, `coverage.omitted`
  ledger, per-unit bounds raised from 12 to 60 objectives with an explicit entry when reached; model
  path reconciled against the source per chunk. Tests: `tests/test_term_syllabus_source_fidelity.py`.
- `services/family-svc/src/lib/source-fidelity.ts`: contract §2/§3 shapes for serializers
  (`documentExtractionInfo`, `sourceInfoForVersion`, `objectiveSourceAnchor`, `sourceExcerptFor`).

## In progress
- Parse runner `services/family-svc/src/lib/curriculum-parse.ts`: read `bodyText` only and store
  fidelity; unreadable ⇒ no version/units/objectives (terminal unless the OCR failure is retryable);
  lease + heartbeat + reclaim of expired `running` jobs with bounded attempts; parser call deadline;
  `INSERT … ON CONFLICT DO NOTHING` enqueue; version + units + objectives + standards + job/document
  success in ONE transaction guarded by the lease; anchors/constraints/term label/dates stored.

## Next
- DB-backed tests for the runner (`test/sca-ingestion-parse-jobs.test.ts`), rerun existing
  `curriculum-alignment-lifecycle`, `bx06-*`, `weekly-plan-parse-bridge`, `teacher-syllabus` tests.
- Document list `extraction` field (one line in `routes/curriculum-workspace.ts`, be-authoring's file).
- Final report: evidence levels, shared-file edits, regeneration needs.
