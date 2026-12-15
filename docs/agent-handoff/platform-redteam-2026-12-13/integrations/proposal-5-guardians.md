# Gate B Proposal 5 — Clever Contacts / Guardians & Family Notice

**Status:** Proposed (awaiting owner Gate B approval; no product code written).
**Addresses:** IN-10 (Clever contacts are currently dropped before import and replaced with placeholder parents with no contact details).

## Goal
Import Clever guardian/contact records (`roles.contact`) and their student links during Clever roster sync so parents/guardians can be linked to their rostered learners, and send a clear family notice identifying which district system (e.g., Clever) feeds Aivo.

## Tables & Additive Migration
- Additive migration `05xx_guardian_roster_links.sql`:
  - `external_guardian_links` table:
    - `id` UUID PK
    - `tenant_id` UUID NOT NULL REFERENCES `tenants(id)`
    - `connection_id` UUID NOT NULL REFERENCES `integration_connections(id)`
    - `external_contact_id` TEXT NOT NULL
    - `external_student_id` TEXT NOT NULL
    - `relationship` TEXT NULL (e.g. `parent`, `guardian`, `other`)
    - `contact_name` TEXT NOT NULL
    - `contact_email` TEXT NULL
    - `aivo_parent_user_id` UUID NULL REFERENCES `users(id)`
    - `aivo_learner_id` UUID NULL REFERENCES `learners(id)`
    - `notice_sent_at` TIMESTAMPTZ NULL
    - `notice_outbox_id` UUID NULL
    - `removed_at` TIMESTAMPTZ NULL
    - `created_at` / `updated_at` TIMESTAMPTZ NOT NULL DEFAULT now()
  - Unique index: `(connection_id, external_contact_id, external_student_id)`

## Routes & Roles
- `GET /api/integrations/connections/:connectionId/guardians` — **Roles:** `DISTRICT_ADMIN`, `SCHOOL_ADMIN`, `PLATFORM_ADMIN` (tenant-scoped). Lists imported guardian links and notice delivery status.
- `POST /api/integrations/connections/:connectionId/guardians/send-notices` — **Roles:** `DISTRICT_ADMIN`, `PLATFORM_ADMIN` (tenant-scoped, idempotent). Enqueues family notice emails via `comms-svc` for linked guardians with `notice_sent_at IS NULL` (only when district consent basis is live and `contact_email` is present).
- Family notice content states explicitly: district name, connected source system ("Clever"), what data is synced, and how to contact the district or Aivo support.

## Scopes
- Existing Clever Secure Sync district-app token (district must share `contacts` in its Clever sharing rules; if not shared, sync logs `contacts_not_shared` without failing roster sync).

## Audit Events
- `integration.guardians.imported` (tenantId, connectionId, contactCount, linkCount, skippedNoConsent)
- `integration.guardians.notice_queued` (tenantId, connectionId, actorUserId, queuedCount, skippedNoEmail)

## Tests (Real Postgres, Network-Boundary Fake Provider)
1. Clever `roles.contact` records with `student_relationships` create `external_guardian_links` rows instead of placeholder parent rows.
2. District without live student-data consent skips guardian links and audits the skip.
3. `send-notices` queues one `comms-svc` notice per eligible guardian naming the source system ("Clever") and is idempotent on repeat calls (`notice_sent_at` prevents duplicate emails).
4. Tenant B admin receives 403/404 on tenant A's guardian routes.

## What Stays Out
- No SMS/phone outreach (email-only via `comms-svc`).
- No automatic parent account creation without invitation acceptance.
