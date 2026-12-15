# Gate B Proposal 4 — Nightly Roster Upkeep, Reconcile/Soft-Delete & Clever `roles` Fix

**Status:** Proposed (awaiting owner Gate B approval; no product code written).
**Addresses:** IN-4, IN-10 (nightly upkeep, departee soft-delete, 429/timeout/paging hardening, and Clever v3.0 `roles` user shape).

## Goal
Run a scheduled nightly roster reconcile per active SIS connection that pages completely, respects `429 Retry-After` and per-request timeouts, soft-deletes departed enrollments/users without destroying historical learning data, and parses Clever v3.0 user payloads under `roles.student` / `roles.teacher` per Clever's API specification.

## Tables & Additive Migration
- Additive migration `05xx_roster_reconcile_state.sql`:
  - Add columns to `integration_connections`:
    - `nightly_roster_sync_enabled` BOOLEAN NOT NULL DEFAULT true
    - `last_roster_reconciled_at` TIMESTAMPTZ NULL
    - `last_roster_reconcile_summary` JSONB NULL
  - Add `removed_by_sync_at` TIMESTAMPTZ NULL to `integration_roster_mappings` (supports reversible soft-delete if a student returns to the roster).

## Routes & Roles
- Scheduled worker job `integration.roster-nightly-reconcile` (runs in `integration-svc` worker role; enqueues one `sync.full` per active SIS connection per night with jitter).
- `PATCH /api/integrations/connections/:connectionId/schedule` — **Roles:** `DISTRICT_ADMIN`, `PLATFORM_ADMIN` (tenant-scoped). Enables/disables nightly roster sync.
- `GET /api/integrations/connections/:connectionId/reconcile-history` — **Roles:** `DISTRICT_ADMIN`, `PLATFORM_ADMIN` (tenant-scoped). Returns recent reconcile summaries (added, updated, soft-deleted, skipped-no-consent, errors).
- Clever v3.0 adapter fix (`services/integration-svc/src/connectors/clever/index.ts`):
  - Read student fields (`sis_id`, `grade`, `school`, `schools`) from `user.roles?.student` (with fallback to top-level only for legacy v2 fixtures).
  - Read teacher fields (`sis_id`, `school`, `schools`, `title`) from `user.roles?.teacher`.
  - Follow Clever `links` (`rel: "next"`) pagination with a bounded page budget (`MAX_PAGES = 1000`), `AbortSignal.timeout(15_000)` per request, and exponential backoff honoring `Retry-After` on HTTP 429 / 503.
  - Surface fetch errors to the sync log and connection error state instead of swallowing them.

## Scopes
- Existing Clever Secure Sync district-app token (no new scopes).

## Audit Events
- `integration.roster.nightly_reconcile.started` (tenantId, connectionId, provider)
- `integration.roster.nightly_reconcile.completed` (tenantId, connectionId, added, updated, softDeleted, skippedNoConsent)
- `integration.roster.nightly_reconcile.failed` (tenantId, connectionId, errorCode, httpStatus)

## Tests (Real Postgres, Network-Boundary Fake Provider)
1. Clever v3.0 `roles.student` / `roles.teacher` payloads map `sis_id`, `grade`, and `school` accurately across multiple pages (`links` `rel="next"`).
2. HTTP 429 with `Retry-After` retries and succeeds; timeout aborts cleanly and records a failed sync log (never swallowed).
3. Student present on night 1 and absent on night 2 has their `classroom_enrollments.removed_at` and `integration_roster_mappings.removed_by_sync_at` set, while historical IEP/lesson rows remain intact.
4. Safety guard: if provider returns 0 users on a previously populated connection (suspected outage), reconcile aborts soft-delete and alerts (`aborted_empty_snapshot`).

## What Stays Out
- No hard deletion of learners or historical learning records on nightly reconcile (hard deletion is Proposal 6).
- No Helm/cron infrastructure changes (lead-owned).
