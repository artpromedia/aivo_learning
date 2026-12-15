# Gate B Proposal 9 — Canva Integration (Owner Choice 1)

**Status:** Conditional proposal — **build ONLY if Owner Choice 1 requests Canva** (awaiting owner Gate B approval; no product code written).

## Goal
Support teachers who author lesson materials in Canva via two complementary, read-only paths:
1. **Canva link detection in imported assignments:** recognize `canva.com/design/...` links in Google Classroom / Canvas assignments and surface them cleanly as `ADDON` / `LINK` attachments with source links.
2. **"Import from Canva" flow via Canva Connect APIs:** allow a teacher to authorize Canva via OAuth 2.0 + PKCE, pick a design, and import its title/pages/exported PDF text into the D16 syllabus review draft (requiring teacher confirmation before steering lessons).

## Official Canva Developer Registration & Scopes
Per Canva's official Connect API documentation:
- **Developer Portal & App Registration:** [Canva Developer Portal](https://www.canva.com/developers/) and [Canva Connect APIs Overview](https://www.canva.dev/docs/connect/). Register a public integration in the Canva Developer Portal to obtain `CANVA_CLIENT_ID` and `CANVA_CLIENT_SECRET`, and configure the OAuth redirect URI `https://api.aivolearning.com/api/integrations/oauth/callback`.
- **OAuth 2.0 + PKCE Flow:** [Canva Connect API Authentication](https://www.canva.dev/docs/connect/authentication/) (authorization endpoint `https://www.canva.com/api/oauth/authorize`, token endpoint `https://api.canva.com/rest/v1/oauth/token`, token revocation endpoint `https://api.canva.com/rest/v1/oauth/revoke`).
- **Minimum Read-Only Scopes** ([Canva Connect API Scopes](https://www.canva.dev/docs/connect/appendix/scopes/)):
  - `design:meta:read` — list and read design titles/metadata for the teacher's picker;
  - `design:content:read` — export/read design content (PDF export via `POST /v1/exports` to feed the D16 syllabus parser);
  - `profile:read` — display which Canva account is connected.
- **No write scopes** (`design:content:write`, `asset:write`, `folder:write` are NOT requested).

## Tables & Additive Migration
- Additive migration `05xx_canva_import_records.sql`:
  - `external_canva_imports` table:
    - `id` UUID PK
    - `tenant_id` UUID NOT NULL REFERENCES `tenants(id)`
    - `connection_id` UUID NOT NULL REFERENCES `integration_connections(id)`
    - `teacher_user_id` UUID NOT NULL REFERENCES `users(id)`
    - `classroom_id` UUID NOT NULL REFERENCES `classrooms(id)`
    - `canva_design_id` TEXT NOT NULL
    - `design_title` TEXT NOT NULL
    - `export_job_id` TEXT NULL
    - `syllabus_draft_id` UUID NULL
    - `status` TEXT NOT NULL CHECK (`status IN ('IMPORTING', 'READY_FOR_REVIEW', 'FAILED')`)
    - `created_at` / `updated_at` TIMESTAMPTZ NOT NULL DEFAULT now()
  - Index: `(tenant_id, classroom_id)`

## Routes & Roles
- `GET /api/integrations/oauth/canva/authorize?tenantId=<uuid>` — **Roles:** `TEACHER`, `DISTRICT_ADMIN`, `PLATFORM_ADMIN` (tenant-scoped; gated on `AIVO_FEATURE_CANVA_IMPORT` and `CANVA_CLIENT_ID`/`CANVA_CLIENT_SECRET` configured).
- `GET /api/integrations/canva/designs` — **Roles:** `TEACHER`, `DISTRICT_ADMIN` (lists designs accessible to the teacher's Canva grant via `GET https://api.canva.com/rest/v1/designs`).
- `POST /api/integrations/canva/import` — **Roles:** `TEACHER` (of target `classroomId`), `DISTRICT_ADMIN`. Triggers a Canva PDF export (`POST https://api.canva.com/rest/v1/exports`), extracts sanitized text into a D16 syllabus review draft (never auto-publishes).
- Disconnect revokes the Canva token at `POST https://api.canva.com/rest/v1/oauth/revoke` (Proposal 6).

## Audit Events
- `integration.canva.connected` (tenantId, userId, connectionId)
- `integration.canva.design_imported` (tenantId, userId, classroomId, canvaDesignId, syllabusDraftId)
- `integration.canva.disconnected` (tenantId, userId, connectionId, revoked)

## Tests (Real Postgres, Network-Boundary Fake Canva API)
1. Unconfigured `CANVA_CLIENT_ID`/`CANVA_CLIENT_SECRET` reports `configured: false` in N6 posture and refuses authorize with 503.
2. Teacher OAuth + design list + PDF export import creates a D16 syllabus draft in `READY_FOR_REVIEW` state; does not steer lessons until confirmed.
3. Cross-tenant / non-teacher refusal (403).
4. Disconnect calls `POST https://api.canva.com/rest/v1/oauth/revoke` and clears encrypted tokens.

## What Stays Out
- No Canva design editing or write-back.
- No student Canva OAuth sign-in (Canva is teacher content import only).
- No redrawn Canva logos/buttons (official Canva brand guidelines only).
