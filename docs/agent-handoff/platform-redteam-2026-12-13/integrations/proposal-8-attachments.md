# Gate B Proposal 8 — Assignment Attachments via Syllabus Parse Pipeline (Owner Choice 5)

**Status:** Conditional proposal — **build ONLY if Owner Choice 5 permits reading assignment attachments** (awaiting owner Gate B approval; no product code written).
**Addresses:** IN-16 (attachments are currently stored as metadata only; Google Drive files attached to assignments are not read).

## Goal
When enabled by Owner Choice 5 and explicitly authorized by the district, fetch readable Google Drive file attachments referenced by Google Classroom assignments (Docs, PDFs, Slides) and pass extracted plain text into the existing D16 syllabus parse pipeline so teacher-uploaded worksheets can inform the teacher's syllabus review draft.

## Tables & Additive Migration
- Additive migration `05xx_external_attachment_extracts.sql`:
  - Add columns to `external_classwork_attachments` (or create `external_attachment_extracts` if attachments are JSONB):
    - `id` UUID PK
    - `tenant_id` UUID NOT NULL REFERENCES `tenants(id)`
    - `connection_id` UUID NOT NULL REFERENCES `integration_connections(id)`
    - `classwork_item_id` UUID NOT NULL REFERENCES `external_classwork_items(id)`
    - `provider_file_id` TEXT NOT NULL
    - `mime_type` TEXT NOT NULL
    - `extract_status` TEXT NOT NULL CHECK (`extract_status IN ('PENDING', 'EXTRACTED', 'SKIPPED_UNSUPPORTED', 'SKIPPED_TOO_LARGE', 'SCOPE_MISSING', 'FAILED')`)
    - `extracted_text` TEXT NULL (capped at 50 KB sanitized plain text; raw binary files are NOT retained)
    - `extracted_at` TIMESTAMPTZ NULL
  - Unique index: `(connection_id, classwork_item_id, provider_file_id)`

## Routes & Roles
- Extraction runs asynchronously inside `integration-svc` worker after `persistCourseDelta` when tenant policy `readAttachments === true` AND the connection holds the Drive scope.
- `PATCH /api/classroom-sync/connections/:connectionId/policy` — **Roles:** `DISTRICT_ADMIN`, `PLATFORM_ADMIN` (tenant-scoped). Adds boolean `readAttachments` (default `false`).
- Extracted text feeds into `instructional/convergence.ts` (Proposal 2) as input to the teacher's D16 syllabus review draft — never directly to learners or the lesson planner without teacher confirmation.

## Scopes & Google Verification Review
- **Required Google OAuth scope:** `https://www.googleapis.com/auth/drive.readonly` (or narrowed `https://www.googleapis.com/auth/drive.file` if teacher-picked only; reading arbitrary Classroom-attached Drive files requires `drive.readonly`).
- **Google OAuth verification impact:** `drive.readonly` is a **Google Restricted Scope**. Enabling it requires:
  1. Google OAuth App Verification for restricted scopes;
  2. Annual **CASA (Cloud Application Security Assessment) Tier 2+** security assessment;
  3. Compliance with the Google API Services User Data Policy (Limited Use) and updated Privacy Policy disclosure (counsel review in N9).
- Scope is requested **only** when the district explicitly enables `readAttachments` (never requested on default read-only connections).

## Audit Events
- `integration.attachment.extracted` (tenantId, connectionId, classworkItemId, providerFileId, mimeType, byteLength)
- `integration.attachment.skipped` (tenantId, connectionId, classworkItemId, providerFileId, reason)

## Tests (Real Postgres, Network-Boundary Fake Drive API)
1. With `readAttachments: false`, zero Drive API calls are made and `drive.readonly` is not in OAuth scopes.
2. With `readAttachments: true`, Google Doc / PDF attachment text is extracted, sanitized, capped at 50 KB, and surfaced in the teacher's D16 convergence draft.
3. Oversized (>10 MB), unsupported MIME, or 403 `SCOPE_MISSING` files fail gracefully without failing course sync.
4. Tenant B cannot read tenant A's `external_attachment_extracts`.

## What Stays Out
- No raw binary file storage in S3/Postgres (sanitized plain text only).
- No Drive write scopes (`drive`, `drive.file` write).
- No third-party AI model training on Drive contents.
