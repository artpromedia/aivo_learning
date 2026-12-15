# Gate B Proposal 6 — Disconnect, Provider Token Revocation & Scheduled Deletion with Receipt

**Status:** Proposed (awaiting owner Gate B approval; no product code written).
**Addresses:** IN-18 (disconnect currently clears local credentials without revoking tokens at Google/Canvas or scheduling deletion of imported roster/coursework with a receipt).

## Goal
Give district admins a truthful disconnect workflow that: (1) stops syncs and clears stored credentials, (2) actively revokes OAuth tokens at Google (`https://oauth2.googleapis.com/revoke`) and Canvas (`DELETE <canvasUrl>/login/oauth2/token`), and (3) schedules and executes deletion of imported roster mappings and coursework on counsel's retention schedule, producing a downloadable/auditable deletion receipt.

## Tables & Additive Migration
- Additive migration `05xx_integration_deletion_receipts.sql`:
  - `integration_deletion_jobs` table:
    - `id` UUID PK
    - `tenant_id` UUID NOT NULL REFERENCES `tenants(id)`
    - `connection_id` UUID NOT NULL REFERENCES `integration_connections(id)`
    - `provider` TEXT NOT NULL
    - `requested_by` UUID NOT NULL REFERENCES `users(id)`
    - `requested_at` TIMESTAMPTZ NOT NULL DEFAULT now()
    - `scheduled_purge_at` TIMESTAMPTZ NOT NULL (counsel-configured delay, default 30 days or immediate when requested)
    - `token_revocation_status` TEXT NOT NULL CHECK (`token_revocation_status IN ('revoked', 'not_supported_by_provider', 'failed_retry_needed')`)
    - `status` TEXT NOT NULL DEFAULT `'scheduled'` CHECK (`status IN ('scheduled', 'running', 'completed', 'failed')`)
    - `deleted_counts` JSONB NOT NULL DEFAULT `'{}'::jsonb` (`courses`, `topics`, `classworkItems`, `learnerAssignments`, `rosterMappings`, `guardianLinks`, `notificationRegistrations`)
    - `completed_at` TIMESTAMPTZ NULL
    - `receipt_hash` TEXT NULL (SHA-256 over canonical receipt payload)
  - Index: `(tenant_id, connection_id)` and `(status, scheduled_purge_at)`

## Routes & Roles
- `POST /api/integrations/connections/:connectionId/disconnect` — **Roles:** `DISTRICT_ADMIN`, `PLATFORM_ADMIN` (tenant-scoped; `TEACHER`/`SCHOOL_ADMIN` 403).
  - Marks connection `disconnected`, cancels active Pub/Sub registrations, calls provider revocation endpoint (Google / Canvas; Clever district-app tokens are revoked by the district in Clever dashboard -> recorded as `not_supported_by_provider`), clears `credentials = {}`, creates an `integration_deletion_jobs` row, and returns `{ status: "disconnected", tokenRevocationStatus, deletionJobId, scheduledPurgeAt }`.
- `GET /api/integrations/connections/:connectionId/deletion-receipt` — **Roles:** `DISTRICT_ADMIN`, `PLATFORM_ADMIN` (tenant-scoped). Returns the deletion job status, `deletedCounts`, `completedAt`, and `receiptHash`.
- Worker job `integration.scheduled-data-purge` (gated by env flag, runs due `scheduled_purge_at <= now()` jobs, deletes external rows in FK order inside a transaction, computes `receiptHash`, marks `completed`).

## Scopes
- No new provider scopes required (Google/Canvas token revocation uses the existing OAuth token).

## Audit Events
- `integration.connection.disconnected` (tenantId, connectionId, provider, actorUserId, tokenRevocationStatus, deletionJobId)
- `integration.data.purge_completed` (tenantId, connectionId, deletionJobId, deletedCounts, receiptHash)

## Tests (Real Postgres, Network-Boundary Fake Provider)
1. Disconnecting a Google Classroom connection calls `POST https://oauth2.googleapis.com/revoke`, clears stored credentials, and creates a scheduled deletion job.
2. Disconnecting a Canvas connection calls `DELETE <canvasUrl>/login/oauth2/token` and clears stored credentials.
3. Running the purge worker deletes imported `external_courses`, `external_classwork_items`, `external_learner_assignments`, and `integration_roster_mappings` for that connection ONLY (leaving tenant B untouched) and writes a non-empty `receiptHash`.
4. `TEACHER` and cross-tenant `DISTRICT_ADMIN` receive 403/404 on disconnect and receipt routes.

## What Stays Out
- No deletion of Aivo-authored IEPs or non-external teacher-created lessons (only imported external integration records).
- Counsel sets the exact default `scheduled_purge_at` grace window before production enablement.
