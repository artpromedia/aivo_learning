# PORT-NOTES — IEP Ingestion (S1)

> **WS7 update (2026-08):** the document intake moved to the canonical
> assessment-svc pipeline (`services/assessment-svc/src/routes/iep-documents.ts`
> — real multipart, mandatory malware scan, object storage, deterministic
> extraction + hardened OCR contract, review rows in `packages/db`
> `iep_ingestions`/`iep_ingestion_items` with a real `source_document_id` FK).
> The web-local module below now performs ONLY the finalize-time draft
> persistence (`persistDraftFromAccepted`); the base64/JSON intake, hand-rolled
> PDF extraction, and unauthenticated OCR call described in the historical
> notes are gone. The sections below are kept as the port's provenance record.

Builds `design_handoff_aivo_lms/designs/IepIngestion.dc.html` (upload → extracting → review → done)
on the existing in-app backend, against the Living-IEP tables.

## Source
Ported the **logic** from the legacy Python service
`aivo-platform/services/document-intelligence-svc/app/iep/{extractor,validators}.py`:
- section-detection regexes (annual goals / services / accommodations / present levels),
- domain-classification keywords,
- SMART criteria (specific / measurable / achievable / relevant / time-bound).

## What changed in translation
- **Python/FastAPI → TypeScript** in `apps/web/src/server/services/iep/ingestion.ts` (the IEP domain
  already lives here in TS, so this integrates directly with the draft-IEP tables and the BFF seam).
- **Persistence** is Drizzle on the existing schema: two new tables (`iep_ingestions`,
  `iep_ingestion_items`, migration `0003_iep_ingestion.sql`). Accepted/amended items are promoted
  into a **DRAFT** `iep_profiles` (+ goals/services/accommodations/plaafp) — never `active`.
- Every read/write is **tenant-scoped** (`assertCanReadLearner`) and **audited** (hash-chain
  `appendAudit`); finalize publishes `EVENTS.IEP_INGESTED`.

## OCR / LLM seam (deferred, documented)
`extractText({ text })` is the pluggable text seam. Today it accepts already-extracted text
(deterministic + unit-tested). Production OCR (PyMuPDF + Tesseract) and the optional LLM extraction
pass (via this repo's `ai-svc`/`brain-svc` gateway, **not** legacy model IDs) plug in behind this
function without touching the service/route/UI. The web upload currently accepts `.txt`/paste; wiring
a PDF→text step (client worker or an ai-svc endpoint) is the only change needed to accept PDFs.

## Surface
- Routes: `POST /api/iep/ingestion`, `GET /api/iep/ingestion/:id`,
  `POST /api/iep/ingestion/:id/item/:itemId`, `POST /api/iep/ingestion/:id/finalize`
  (deny-by-default `iep:write` / `iep:read`, zod-validated bodies).
- Contract: `IepIngestion` / `IepIngestionItem` in `lib/contracts/types`; client calls in `lib/api`.
- UI: `components/iep/IepIngestionFlow.tsx` mounted at
  `/(staff)/learners/[learnerId]/iep/ingestion`; strings under `iep.ingestion.*`.

## Tests
`src/server/__tests__/iep-ingestion.test.ts` — extraction (offsets), SMART scoring + flag, audit,
accept/amend/reject loop (+ edited value), finalize → **draft (never active)**, refuses with no
accepted items, and tenant/guardian + cross-tenant isolation. `tsc` clean · `next lint` clean ·
full web suite 132 green.

## Follow-ups
- Highlight the item's `sourceStart/sourceEnd` span in the source panel (offsets already captured).
- Regenerate the drizzle snapshot (`meta/0003_snapshot.json`) with `drizzle-kit generate` when the
  tool is available — runtime migration is unaffected (the migrator reads `_journal.json` + the SQL).
- Optional ai-svc extraction pass for low-confidence items before human review.
